import http from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, readFile, readdir, rename, stat, writeFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  applyCommand,
  createSession,
  rememberEmail,
  sessionFromStored,
  storedFromSession,
  viewSession,
} from '../dist/multiplayer/multiplayer-match-session.js';
import { createForwardCap, createInbound, createSeen } from './match-inbound.mjs';
import { createMailLimiter, createSender, validAddress } from './match-mail.mjs';

const root = resolve('dist');
export const MATCH_MARK = '<meta name="empirata-match-server" content="1"/>';
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg',
};
/** The game's page, which the server marks; the site root is the webpage. */
const GAME_PAGE = resolve(root, 'play/index.html');

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

function statusFor(reason) {
  if (reason === 'forbidden') return 403;
  if (reason === 'stale') return 409;
  if (reason === 'conflict') return 409;
  return 422;
}

function tokenFrom(req) {
  const header = req.headers.authorization;
  if (typeof header !== 'string') return null;
  const prefix = 'Bearer ';
  if (!header.startsWith(prefix)) return null;
  const token = header.slice(prefix.length);
  if (!token || token.includes(' ')) return null;
  return token;
}

function readRaw(req) {
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 1_000_000) {
        reject(new Error('too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => { resolveBody(Buffer.concat(chunks).toString('utf8')); });
    req.on('error', reject);
  });
}

function readBody(req) {
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 1_000_000) {
        reject(new Error('too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolveBody(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (error) {
        reject(error);
      }
    });
    req.on('error', reject);
  });
}

function newToken() {
  return randomBytes(18).toString('base64url');
}

export async function listen(options = {}) {
  const dev = typeof options.dev === 'boolean' ? options.dev : process.env.MATCH_DEV === '1';
  const host = process.env.HOST || '127.0.0.1';
  const wildcardHost = host === '0.0.0.0' || host === '::';
  const browserHost = wildcardHost ? 'localhost' : host;
  const urlHost = browserHost.includes(':') ? `[${browserHost}]` : browserHost;
  let port = 4173;
  if (typeof options.port === 'number') port = options.port;
  else if (process.env.PORT) port = Number(process.env.PORT);
  const directory = options.directory ?? process.env.MATCH_SNAPSHOT_DIR ?? join(process.cwd(), 'data', 'matches');
  let cap = 300;
  if (typeof options.snapshotCap === 'number') cap = options.snapshotCap;
  else if (process.env.MATCH_SNAPSHOT_CAP) cap = Number(process.env.MATCH_SNAPSHOT_CAP);
  const mailUrl = options.mailUrl ?? process.env.MATCH_MAIL_URL ?? '';
  const publicUrl = (options.publicUrl ?? process.env.MATCH_PUBLIC_URL ?? '').replace(/\/+$/, '');
  const mail = options.mail ?? createSender({
    resendKey: process.env.RESEND_API_KEY,
    from: process.env.MAIL_FROM,
    publicUrl,
    mailUrl,
  });
  const allowMail = createMailLimiter(options.mailLimits);
  // Forwarded mail is outgoing mail on the same Resend plan, so it has its own daily cap.
  const forwardCap = createForwardCap(options.forwardLimits?.total ?? 40);
  const inbound = createInbound({
    apiKey: process.env.RESEND_API_KEY,
    secret: process.env.RESEND_WEBHOOK_SECRET,
    to: process.env.MAIL_FORWARD_TO,
    from: process.env.MAIL_FORWARD_FROM ?? process.env.MAIL_FROM,
    ...options.inbound,
  });
  const forwarded = createSeen();
  const log = options.log ?? ((line) => { console.log(line); });
  const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  const histories = new Map();
  let connections = 0;
  const sessions = new Map();
  const byToken = new Map();
  const listeners = new Map();
  const queues = new Map();
  let boundPort = port;

  function seatOf(session, token) {
    return token === session.blue.token ? 'blue' : 'red';
  }

  /** Keeps the first and last three characters, so lines can be grouped without the whole value. */
  function mask(value) {
    return value.length > 6 ? `${value.slice(0, 3)}...${value.slice(-3)}` : '[redacted]';
  }

  /** Whole seat links and emails are shown in dev mode only. */
  function identity(session, token) {
    const email = session[seatOf(session, token)].email;
    return {
      link: dev ? `http://${urlHost}:${boundPort}/play/#seat=${token}` : `#seat=${mask(token)}`,
      email: email ? (dev ? email : mask(email)) : 'none',
    };
  }

  function record(session, token, message) {
    const line = `${new Date().toISOString()} ${message}`;
    let lines = histories.get(token);
    if (!lines) {
      lines = [];
      histories.set(token, lines);
    }
    lines.push(line);
    if (lines.length > 200) lines.shift();
    log(`diag ${line} match=${session.id} seat=${seatOf(session, token)} key=${mask(token)}`);
  }

  function recordIdentity(session, token, message) {
    const { link, email } = identity(session, token);
    record(session, token, `${message} link=${link} email=${email}`);
  }

  function remember(session) {
    sessions.set(session.id, session);
    byToken.set(session.blue.token, session);
    if (session.red) byToken.set(session.red.token, session);
  }

  function forget(session) {
    sessions.delete(session.id);
    byToken.delete(session.blue.token);
    if (session.red) byToken.delete(session.red.token);
  }

  async function writeSnapshot(session) {
    const tmp = join(directory, `${session.id}.json.tmp`);
    const file = join(directory, `${session.id}.json`);
    await writeFile(tmp, JSON.stringify(storedFromSession(session)));
    await rename(tmp, file);
  }

  async function loadSnapshots() {
    let names = [];
    try {
      names = await readdir(directory);
    } catch {
      return;
    }
    for (const name of names) {
      if (!name.endsWith('.json') || name.endsWith('.json.tmp')) continue;
      try {
        const stored = JSON.parse(await readFile(join(directory, name), 'utf8'));
        const id = name.slice(0, -'.json'.length);
        remember(sessionFromStored(id, stored));
      } catch {
        log(`${name} unreadable`);
      }
    }
  }

  function enqueue(id, task) {
    const previous = queues.get(id) ?? Promise.resolve();
    const run = previous.catch(() => undefined).then(task);
    queues.set(id, run.then(() => undefined, () => undefined));
    return run;
  }

  function emit(token, event) {
    const group = listeners.get(token);
    const session = byToken.get(token);
    if (session) {
      const detail = event.type === 'view' ? `revision=${event.seat.revision}` : `who=${event.who}`;
      record(session, token, `sent ${event.type} ${detail} streams=${group ? group.size : 0}`);
    }
    if (!group) return;
    const frame = `data: ${JSON.stringify(event)}\n\n`;
    for (const res of group) res.write(frame);
  }

  function publishActivity(session, activity) {
    emit(session.blue.token, { type: 'activity', who: activity });
    if (session.red) emit(session.red.token, { type: 'activity', who: activity });
  }

  function publishViews(session, actorToken, beforeActive, result) {
    const tokens = new Set();
    for (const faction of result.changed) {
      if (faction === 'blue') tokens.add(session.blue.token);
      if (faction === 'red' && session.red) tokens.add(session.red.token);
    }
    if (session.red && session.game.active !== beforeActive) {
      if (actorToken === session.blue.token) tokens.add(session.red.token);
      else tokens.add(session.blue.token);
    }
    for (const token of tokens) {
      const seat = viewSession(session, token);
      if (seat) emit(token, { type: 'view', seat });
    }
  }

  function tokenForNotice(session, notice) {
    if (notice.faction === 'blue') return session.blue.token;
    if (notice.faction === 'red' && session.red) return session.red.token;
    return null;
  }

  /** Sends a seat link or a turn notice. A failure is logged and never stops the game. */
  async function sendMail(session, token, kind, to, round, origin) {
    const label = kind === 'turn' ? 'turn mail' : 'seat mail';
    try {
      if (!mail) {
        recordIdentity(session, token, `${label} skipped, no mail relay`);
        return;
      }
      if (!validAddress(to)) {
        recordIdentity(session, token, `${label} skipped, address not usable`);
        return;
      }
      if (!allowMail(to, kind)) {
        recordIdentity(session, token, `${label} skipped, daily limit`);
        return;
      }
      await mail({ kind, to, round, link: `${publicUrl || origin}/play/#seat=${token}` });
      recordIdentity(session, token, `${label} handed to relay`);
    } catch (error) {
      log(`match ${session.id} mail failed`);
      recordIdentity(session, token, `${label} failed ${error instanceof Error ? error.message : ''}`.trim());
    }
  }

  async function mailTurn(session, notice, origin) {
    if (!notice) return;
    const token = tokenForNotice(session, notice);
    if (token) await sendMail(session, token, 'turn', notice.email, notice.round, origin);
  }

  function logCreated(session) {
    log(`match ${session.id}`);
    if (!dev) return;
    log(`match ${session.id} http://${urlHost}:${boundPort}/play/#seat=${session.blue.token}`);
    if (session.red) log(`match ${session.id} http://${urlHost}:${boundPort}/play/#seat=${session.red.token}`);
  }

  async function serveFile(res, pathname) {
    try {
      const filePath = resolve(root, `.${pathname.endsWith('/') ? `${pathname}index.html` : pathname}`);
      if (filePath !== root && !filePath.startsWith(root + sep)) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Forbidden');
        return;
      }
      const found = await stat(filePath);
      // A folder (the game at /play) is served at its address with a slash, so the page's relative links resolve there.
      if (found.isDirectory()) {
        res.writeHead(301, { Location: `${pathname}/` });
        res.end();
        return;
      }
      if (!found.isFile()) throw new Error('Not a file');
      const type = mime[extname(filePath)] ?? 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
      const body = await readFile(filePath);
      // The page probes /match/health only when this mark is present, so static hosting logs no 404.
      res.end(filePath === GAME_PAGE
        ? body.toString('utf8').replace('<head>', `<head>${MATCH_MARK}`)
        : body);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
    }
  }

  /** Resend calls this when mail arrives. A refusal makes Resend retry; a success is never repeated. */
  async function receiveMail(req, res) {
    if (!inbound) {
      sendJson(res, 404, { reason: 'not-found' });
      return;
    }
    let raw;
    try {
      raw = await readRaw(req);
    } catch {
      sendJson(res, 400, { reason: 'bad-request' });
      return;
    }
    let event;
    try {
      event = await inbound.verify(raw, req.headers);
    } catch {
      log(`diag ${new Date().toISOString()} inbound refused: bad signature`);
      sendJson(res, 401, { reason: 'unauthorized' });
      return;
    }
    const id = event?.type === 'email.received' ? event.data?.email_id : null;
    if (typeof id !== 'string' || id.length === 0 || forwarded.has(id)) {
      sendJson(res, 200, { ok: true });
      return;
    }
    if (!forwardCap.open()) {
      log(`diag ${new Date().toISOString()} inbound dropped: daily limit`);
      sendJson(res, 200, { ok: true });
      return;
    }
    try {
      await inbound.forward(id);
    } catch {
      log(`diag ${new Date().toISOString()} inbound forward failed`);
      sendJson(res, 502, { reason: 'forward-failed' });
      return;
    }
    forwarded.add(id);
    forwardCap.record();
    log(`diag ${new Date().toISOString()} inbound forwarded`);
    sendJson(res, 200, { ok: true });
  }

  async function createMatch(req, res) {
    let body;
    try {
      body = await readBody(req);
    } catch {
      sendJson(res, 400, { reason: 'bad-request' });
      return;
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      sendJson(res, 400, { reason: 'bad-request' });
      return;
    }
    if (sessions.size >= cap) {
      sendJson(res, 503, { reason: 'full' });
      return;
    }
    const red = body.opponent === 'computer' ? null : newToken();
    let created;
    try {
      created = createSession(randomUUID(), body, { blue: newToken(), red });
    } catch {
      sendJson(res, 400, { reason: 'bad-request' });
      return;
    }
    remember(created.session);
    try {
      await writeSnapshot(created.session);
    } catch (error) {
      forget(created.session);
      throw error;
    }
    logCreated(created.session);
    sendJson(res, 201, created.created);
    const { blue, game } = created.session;
    // Not awaited: the player does not wait for the mail service.
    if (blue.email) void sendMail(created.session, blue.token, 'seat', blue.email, game.round, `http://${req.headers.host}`);
  }

  async function joinMatch(req, res, token) {
    const session = byToken.get(token);
    if (!session) {
      sendJson(res, 401, { reason: 'unauthorized' });
      return;
    }
    let body;
    try {
      body = await readBody(req);
    } catch {
      sendJson(res, 400, { reason: 'bad-request' });
      return;
    }
    if (!body || (body.email !== null && typeof body.email !== 'string')) {
      sendJson(res, 400, { reason: 'bad-request' });
      return;
    }
    const seat = await enqueue(session.id, async () => {
      const updated = {
        ...session,
        blue: { ...session.blue },
        red: session.red ? { ...session.red } : null,
      };
      const before = session[seatOf(session, token)].email;
      const view = rememberEmail(updated, token, body.email);
      if (view) {
        await writeSnapshot(updated);
        Object.assign(session, updated);
        recordIdentity(session, token, 'email preference saved');
        const email = session[seatOf(session, token)].email;
        if (email && email !== before) {
          void sendMail(session, token, 'seat', email, session.game.round, `http://${req.headers.host}`);
        }
      }
      return view;
    });
    if (!seat) {
      sendJson(res, 401, { reason: 'unauthorized' });
      return;
    }
    sendJson(res, 200, seat);
  }

  async function postCommand(req, res, token) {
    const session = byToken.get(token);
    if (!session) {
      sendJson(res, 401, { reason: 'unauthorized' });
      return;
    }
    let body;
    try {
      body = await readBody(req);
    } catch {
      sendJson(res, 400, { reason: 'bad-request' });
      return;
    }
    if (!body || typeof body.commandId !== 'string' || typeof body.revision !== 'number' || !body.command) {
      sendJson(res, 400, { reason: 'bad-request' });
      return;
    }
    const origin = `http://${req.headers.host}`;
    const result = await enqueue(session.id, async () => {
      const beforeActive = session.game.active;
      const updated = { ...session, accepted: new Map(session.accepted) };
      let activitySent = false;
      const applied = applyCommand(updated, token, {
        commandId: body.commandId,
        revision: body.revision,
        command: body.command,
      }, {
        onActivity(activity) {
          activitySent = true;
          publishActivity(session, activity);
        },
      });
      if (applied.ok && updated.revision !== session.revision) {
        try {
          await writeSnapshot(updated);
        } catch (error) {
          log(`match ${session.id} could not save the turn (${error.code ?? 'unknown error'})`);
          if (activitySent) {
            emit(token, { type: 'view', seat: viewSession(session, token) });
          }
          throw error;
        }
        Object.assign(session, updated);
        await mailTurn(session, applied.notice, origin);
        publishViews(session, token, beforeActive, applied);
      }
      return applied;
    });
    record(session, token, result.ok
      ? `command ${body.command.op} accepted revision=${result.seat.revision}`
      : `command refused reason=${result.reason} sentRevision=${body.revision} revision=${session.revision}`.replace(/\s+/g, ' '));
    if (!result.ok) {
      sendJson(res, statusFor(result.reason), { reason: result.reason });
      return;
    }
    sendJson(res, 200, result.seat);
  }

  function openEvents(req, res, token) {
    if (!token || !byToken.has(token)) {
      log(`diag ${new Date().toISOString()} stream refused: unknown seat key=${token ? mask(token) : 'none'}`);
      sendJson(res, 401, { reason: 'unauthorized' });
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    let group = listeners.get(token);
    if (!group) {
      group = new Set();
      listeners.set(token, group);
    }
    group.add(res);
    const seat = viewSession(byToken.get(token), token);
    res.write(`data: ${JSON.stringify({ type: 'view', seat })}\n\n`);
    const session = byToken.get(token);
    const header = req.headers['x-empirata-connection'];
    const client = typeof header === 'string' && /^[a-z0-9]{1,12}$/.test(header) ? header : 'unknown';
    const number = ++connections;
    const opened = Date.now();
    recordIdentity(session, token, `stream open number=${number} client=${client} revision=${seat.revision} streams=${group.size}`);
    let closed = false;
    const remove = (cause) => {
      if (closed) return;
      closed = true;
      group.delete(res);
      record(session, token, `stream close number=${number} client=${client} seconds=${Math.round((Date.now() - opened) / 1000)} cause=${cause} streams=${group.size}`);
      if (group.size === 0) listeners.delete(token);
    };
    req.on('close', () => remove(res.writableEnded ? 'server-closed' : 'client-or-proxy-closed'));
    res.on('error', () => remove('write-error'));
  }

  const server = http.createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
      if (pathname === '/match/health' && req.method === 'GET') {
        sendJson(res, 200, { ok: true });
        return;
      }
      if (pathname === '/mail/inbound' && req.method === 'POST') {
        await receiveMail(req, res);
        return;
      }
      if (pathname === '/match' && req.method === 'POST') {
        await createMatch(req, res);
        return;
      }
      if (pathname === '/match/join' && req.method === 'POST') {
        await joinMatch(req, res, tokenFrom(req));
        return;
      }
      if (pathname === '/match/view' && req.method === 'GET') {
        const token = tokenFrom(req);
        const session = token ? byToken.get(token) : undefined;
        if (!session) {
          sendJson(res, 401, { reason: 'unauthorized' });
          return;
        }
        const seat = viewSession(session, token);
        if (!seat) {
          sendJson(res, 401, { reason: 'unauthorized' });
          return;
        }
        sendJson(res, 200, seat);
        return;
      }
      if (pathname === '/match/commands' && req.method === 'POST') {
        await postCommand(req, res, tokenFrom(req));
        return;
      }
      if (pathname === '/match/diagnostics' && req.method === 'GET') {
        const token = tokenFrom(req);
        const session = token ? byToken.get(token) : undefined;
        if (!session) {
          sendJson(res, 401, { reason: 'unauthorized' });
          return;
        }
        sendJson(res, 200, {
          version,
          dev,
          match: session.id,
          seat: seatOf(session, token),
          ...identity(session, token),
          entries: histories.get(token) ?? [],
        });
        return;
      }
      if (pathname === '/match/events' && req.method === 'GET') {
        openEvents(req, res, tokenFrom(req));
        return;
      }
      if (pathname === '/match' || pathname.startsWith('/match/')) {
        sendJson(res, 404, { reason: 'not-found' });
        return;
      }
      await serveFile(res, pathname);
    } catch (error) {
      log(`diag ${new Date().toISOString()} request failed method=${req.method} code=${error?.code ?? error?.name ?? 'unknown'}`);
      if (!res.headersSent) sendJson(res, 500, { reason: 'error' });
      else res.end();
    }
  });

  const pulse = setInterval(() => {
    for (const group of listeners.values()) {
      for (const response of group) response.write(': keepalive\n\n');
    }
  }, 15000);
  pulse.unref();

  await mkdir(directory, { recursive: true });
  await loadSnapshots();
  await once(server.listen(port, host), 'listening');
  const address = server.address();
  if (address && typeof address === 'object') boundPort = address.port;
  log(`Empirata match server ready at http://${urlHost}:${boundPort}/`);
  log(`diag ${new Date().toISOString()} server start version=${version} dev=${dev}`);
  if (wildcardHost) log(`Listening on all interfaces (${host}). On another device, replace localhost with this machine's LAN address.`);
  if (dev) log('In Game, choose Another player and start a campaign to print both seat links.');

  const close = server.close.bind(server);
  server.close = (callback) => {
    clearInterval(pulse);
    for (const group of listeners.values()) {
      for (const response of group) response.end();
    }
    listeners.clear();
    return close(callback);
  };
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  listen().catch((error) => {
    console.error(`Empirata match server could not start: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
