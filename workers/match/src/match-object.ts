import { DurableObject } from 'cloudflare:workers';
import {
  applyCommand,
  createSession,
  rememberEmail,
  sessionFromStored,
  storedFromSession,
  viewSession,
} from './session';
import { createBindingSender, createSender, validAddress } from '../../../scripts/match-mail.mjs';
import packageFile from '../../../package.json';
import type {
  AcceptedCommand,
  ApplyResult,
  MatchSession,
  SeatRecord,
} from '../../../src/multiplayer/multiplayer-match-session.js';
import type {
  CreateMatchRequest,
  MatchCommand,
  MatchCreated,
  MatchEvent,
  RejectReason,
  TurnNotice,
} from '../../../src/multiplayer/multiplayer-match-protocol.js';
import { DIRECTORY_NAME, json, readBody, refuse, tokenFrom, type Env } from './shared';

type Seat = 'blue' | 'red';
type MailKind = 'seat' | 'turn';
/** One open live-update stream. `close` forgets it and records why. */
type Stream = { controller: ReadableStreamDefaultController<Uint8Array>; close: (cause: string) => void };
type MatchRow = { match_id: string; revision: number; game: string; blue: string; red: string | null };

const DIAG_KEPT = 200;
const KEEPALIVE_MS = 15_000;
const KEEPALIVE_FRAME = ': keepalive\n\n';
const encoder = new TextEncoder();

function statusFor(reason: RejectReason): number {
  if (reason === 'forbidden') return 403;
  if (reason === 'stale') return 409;
  if (reason === 'conflict') return 409;
  return 422;
}

/** Keeps the first and last three characters, so lines can be grouped without the whole value. */
function mask(value: string): string {
  return value.length > 6 ? `${value.slice(0, 3)}...${value.slice(-3)}` : '[redacted]';
}

function seatOf(session: MatchSession, token: string): Seat | null {
  if (token === session.blue.token) return 'blue';
  if (session.red && token === session.red.token) return 'red';
  return null;
}

function frame(event: MatchEvent): Uint8Array {
  return encoder.encode(`data: ${JSON.stringify(event)}\n\n`);
}

/**
 * One match. It answers one request at a time, which is what the per-match queue does in
 * scripts/multiplayer-match-server.mjs, and it returns the same status codes and bodies as that server.
 */
export class MatchObject extends DurableObject<Env> {
  /** `undefined` until storage has been read; `null` when this object holds no match. */
  private session: MatchSession | null | undefined;
  private readonly streams = new Map<string, Set<Stream>>();
  private keepalive: ReturnType<typeof setInterval> | null = null;
  private connections = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS match (
      id INTEGER PRIMARY KEY CHECK (id = 1), match_id TEXT NOT NULL, revision INTEGER NOT NULL,
      game TEXT NOT NULL, blue TEXT NOT NULL, red TEXT)`);
    sql.exec('CREATE TABLE IF NOT EXISTS accepted (command_id TEXT PRIMARY KEY, seq INTEGER NOT NULL, entry TEXT NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS diag (seq INTEGER PRIMARY KEY AUTOINCREMENT, seat TEXT NOT NULL, line TEXT NOT NULL)');
  }

  private load(): MatchSession | null {
    if (this.session !== undefined) return this.session;
    const sql = this.ctx.storage.sql;
    const row = sql.exec<MatchRow>('SELECT match_id, revision, game, blue, red FROM match WHERE id = 1').toArray()[0];
    if (!row) {
      this.session = null;
      return null;
    }
    const accepted = sql.exec<{ entry: string }>('SELECT entry FROM accepted ORDER BY seq').toArray()
      .map((stored) => JSON.parse(stored.entry) as AcceptedCommand);
    this.session = sessionFromStored(row.match_id, {
      revision: row.revision,
      game: JSON.parse(row.game),
      blue: JSON.parse(row.blue) as SeatRecord,
      red: row.red ? JSON.parse(row.red) as SeatRecord : null,
      accepted,
    });
    return this.session;
  }

  /** Writes the match in one transaction, so a failure leaves the last saved turn whole. */
  private save(session: MatchSession): void {
    const stored = storedFromSession(session);
    const sql = this.ctx.storage.sql;
    this.ctx.storage.transactionSync(() => {
      sql.exec(
        `INSERT INTO match (id, match_id, revision, game, blue, red) VALUES (1, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET revision = excluded.revision, game = excluded.game, blue = excluded.blue, red = excluded.red`,
        session.id, stored.revision, JSON.stringify(stored.game), JSON.stringify(stored.blue),
        stored.red ? JSON.stringify(stored.red) : null,
      );
      // Each entry holds a whole seat view, so only the entries that changed are written.
      const kept = new Set(stored.accepted.map((entry) => entry.commandId));
      const saved = new Set<string>();
      for (const { command_id: id } of sql.exec<{ command_id: string }>('SELECT command_id FROM accepted').toArray()) {
        if (kept.has(id)) saved.add(id);
        else sql.exec('DELETE FROM accepted WHERE command_id = ?', id);
      }
      for (const entry of stored.accepted) {
        if (saved.has(entry.commandId)) continue;
        sql.exec('INSERT INTO accepted (command_id, seq, entry) VALUES (?, ?, ?)', entry.commandId, entry.seat.revision, JSON.stringify(entry));
      }
    });
  }

  private record(session: MatchSession, token: string, message: string): void {
    const seat = seatOf(session, token);
    if (!seat) return;
    const line = `${new Date().toISOString()} ${message}`;
    const sql = this.ctx.storage.sql;
    sql.exec('INSERT INTO diag (seat, line) VALUES (?, ?)', seat, line);
    sql.exec(
      'DELETE FROM diag WHERE seat = ? AND seq <= (SELECT seq FROM diag WHERE seat = ? ORDER BY seq DESC LIMIT 1 OFFSET ?)',
      seat, seat, DIAG_KEPT,
    );
    console.log(`diag ${line} match=${session.id} seat=${seat} key=${mask(token)}`);
  }

  /** The seat link and the email are never shown whole: this server has no developer mode. */
  private identity(session: MatchSession, token: string): { link: string; email: string } {
    const seat = seatOf(session, token);
    const email = seat ? session[seat]?.email : null;
    return { link: `#seat=${mask(token)}`, email: email ? mask(email) : 'none' };
  }

  private recordIdentity(session: MatchSession, token: string, message: string): void {
    const { link, email } = this.identity(session, token);
    this.record(session, token, `${message} link=${link} email=${email}`);
  }

  private emit(session: MatchSession, token: string, event: MatchEvent): void {
    const group = this.streams.get(token);
    const detail = event.type === 'view' ? `revision=${event.seat.revision}` : `who=${event.who}`;
    this.record(session, token, `sent ${event.type} ${detail} streams=${group ? group.size : 0}`);
    if (!group) return;
    this.write(group, frame(event));
  }

  /** A stream whose reader has gone is dropped here, so one closed tab never fails another seat's command. */
  private write(group: Set<Stream>, bytes: Uint8Array): void {
    for (const stream of [...group]) {
      try {
        stream.controller.enqueue(bytes);
      } catch {
        stream.close('write-error');
      }
    }
  }

  private publishActivity(session: MatchSession, who: 'opponent' | 'computer'): void {
    this.emit(session, session.blue.token, { type: 'activity', who });
    if (session.red) this.emit(session, session.red.token, { type: 'activity', who });
  }

  private publishViews(session: MatchSession, actorToken: string, beforeActive: string, changed: Seat[]): void {
    const tokens = new Set<string>();
    for (const faction of changed) {
      if (faction === 'blue') tokens.add(session.blue.token);
      if (faction === 'red' && session.red) tokens.add(session.red.token);
    }
    if (session.red && session.game.active !== beforeActive) {
      tokens.add(actorToken === session.blue.token ? session.red.token : session.blue.token);
    }
    for (const token of tokens) {
      const seat = viewSession(session, token);
      if (seat) this.emit(session, token, { type: 'view', seat });
    }
  }

  /** Sends a seat link or a turn notice. A failure is recorded and never stops the game. */
  private async sendMail(session: MatchSession, token: string, kind: MailKind, to: string, round: number): Promise<void> {
    const label = kind === 'turn' ? 'turn mail' : 'seat mail';
    try {
      const publicUrl = (this.env.MATCH_PUBLIC_URL ?? '').replace(/\/+$/, '');
      const send = this.env.MATCH_MAIL_URL
        ? createSender({ resendKey: '', from: '', publicUrl, mailUrl: this.env.MATCH_MAIL_URL })
        : createBindingSender(this.env.EMAIL, this.env.MAIL_FROM);
      if (!send) {
        this.recordIdentity(session, token, `${label} skipped, no mail relay`);
        return;
      }
      if (!validAddress(to)) {
        this.recordIdentity(session, token, `${label} skipped, address not usable`);
        return;
      }
      if (!(await this.env.DIRECTORY.getByName(DIRECTORY_NAME).allowMail(to, kind))) {
        this.recordIdentity(session, token, `${label} skipped, daily limit`);
        return;
      }
      await send({ kind, to, round, link: `${publicUrl}/play/#seat=${token}` });
      this.recordIdentity(session, token, `${label} handed to relay`);
    } catch (error) {
      console.log(`match ${session.id} mail failed`);
      this.recordIdentity(session, token, `${label} failed ${error instanceof Error ? error.message : ''}`.trim());
    }
  }

  /** Not awaited by the request: the player does not wait for the mail service. */
  private mail(session: MatchSession, token: string, kind: MailKind, to: string, round: number): void {
    this.ctx.waitUntil(this.sendMail(session, token, kind, to, round));
  }

  private mailTurn(session: MatchSession, notice: TurnNotice | null): void {
    if (!notice) return;
    const token = notice.faction === 'blue' ? session.blue.token : session.red?.token;
    if (token) this.mail(session, token, 'turn', notice.email, notice.round);
  }

  /** Called once, by the Worker, for a match the directory has just reserved. Null when the request is not valid. */
  create(id: string, request: unknown, tokens: { blue: string; red: string | null }): MatchCreated | null {
    if (this.load()) throw new Error('This match already exists.');
    let made: { session: MatchSession; created: MatchCreated };
    try {
      made = createSession(id, request as CreateMatchRequest, tokens);
    } catch {
      return null;
    }
    this.save(made.session);
    this.session = made.session;
    console.log(`match ${id}`);
    const { blue, game } = made.session;
    if (blue.email) this.mail(made.session, blue.token, 'seat', blue.email, game.round);
    return made.created;
  }

  private async join(request: Request, session: MatchSession, token: string): Promise<Response> {
    let body: { email?: unknown } | null;
    try {
      body = await readBody(request) as { email?: unknown } | null;
    } catch {
      return refuse(400, 'bad-request');
    }
    if (!body || (body.email !== null && typeof body.email !== 'string')) return refuse(400, 'bad-request');
    const seat = seatOf(session, token);
    if (!seat) return refuse(401, 'unauthorized');
    const updated: MatchSession = { ...session, blue: { ...session.blue }, red: session.red ? { ...session.red } : null };
    const before = session[seat]?.email ?? null;
    const view = rememberEmail(updated, token, body.email);
    if (!view) return refuse(401, 'unauthorized');
    this.save(updated);
    Object.assign(session, updated);
    this.recordIdentity(session, token, 'email preference saved');
    const email = session[seat]?.email;
    if (email && email !== before) this.mail(session, token, 'seat', email, session.game.round);
    return json(200, view);
  }

  private async command(request: Request, session: MatchSession, token: string): Promise<Response> {
    let body: { commandId?: unknown; revision?: unknown; command?: { op?: unknown } } | null;
    try {
      body = await readBody(request) as typeof body;
    } catch {
      return refuse(400, 'bad-request');
    }
    if (!body || typeof body.commandId !== 'string' || typeof body.revision !== 'number' || !body.command) {
      return refuse(400, 'bad-request');
    }
    const beforeActive = session.game.active;
    // The command runs on a copy, so a turn that cannot be saved leaves the match as it was.
    const updated: MatchSession = { ...session, accepted: new Map(session.accepted) };
    let activitySent = false;
    const applied: ApplyResult = applyCommand(updated, token, {
      commandId: body.commandId,
      revision: body.revision,
      // applyCommand refuses anything that is not one of the match commands.
      command: body.command as MatchCommand,
    }, {
      onActivity: (activity) => {
        activitySent = true;
        this.publishActivity(session, activity);
      },
    });
    if (applied.ok && updated.revision !== session.revision) {
      try {
        this.save(updated);
      } catch (error) {
        console.log(`match ${session.id} could not save the turn (${error instanceof Error ? error.name : 'unknown error'})`);
        const seat = activitySent ? viewSession(session, token) : null;
        if (seat) this.emit(session, token, { type: 'view', seat });
        throw error;
      }
      Object.assign(session, updated);
      this.publishViews(session, token, beforeActive, applied.changed);
      this.mailTurn(session, applied.notice);
    }
    this.record(session, token, applied.ok
      ? `command ${String(body.command.op)} accepted revision=${applied.seat.revision}`
      : `command refused reason=${applied.reason} sentRevision=${body.revision} revision=${session.revision}`);
    if (!applied.ok) return refuse(statusFor(applied.reason), applied.reason);
    return json(200, applied.seat);
  }

  private pulse(): void {
    if (this.streams.size === 0) {
      if (this.keepalive !== null) clearInterval(this.keepalive);
      this.keepalive = null;
      return;
    }
    if (this.keepalive !== null) return;
    this.keepalive = setInterval(() => {
      const bytes = encoder.encode(KEEPALIVE_FRAME);
      for (const group of [...this.streams.values()]) this.write(group, bytes);
    }, KEEPALIVE_MS);
  }

  private events(request: Request, session: MatchSession, token: string): Response {
    const seat = viewSession(session, token);
    if (!seat) return refuse(401, 'unauthorized');
    let group = this.streams.get(token);
    if (!group) {
      group = new Set();
      this.streams.set(token, group);
    }
    const listeners = group;
    const header = request.headers.get('x-empirata-connection');
    const client = header && /^[a-z0-9]{1,12}$/.test(header) ? header : 'unknown';
    const number = ++this.connections;
    const opened = Date.now();
    let own: Stream | null = null;
    const close = (cause: string): void => {
      if (!own || !listeners.delete(own)) return;
      if (listeners.size === 0 && this.streams.get(token) === listeners) this.streams.delete(token);
      this.pulse();
      this.record(session, token, `stream close number=${number} client=${client} seconds=${Math.round((Date.now() - opened) / 1000)} cause=${cause} streams=${listeners.size}`);
    };
    const body = new ReadableStream<Uint8Array>({
      start: (controller) => {
        own = { controller, close };
        listeners.add(own);
        controller.enqueue(frame({ type: 'view', seat }));
      },
      // The runtime calls this when the reader has gone. It may only notice at the next write, the keepalive at the latest.
      cancel: () => close('client-or-proxy-closed'),
    });
    this.pulse();
    this.recordIdentity(session, token, `stream open number=${number} client=${client} revision=${seat.revision} streams=${listeners.size}`);
    return new Response(body, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' } });
  }

  private diagnostics(session: MatchSession, token: string): Response {
    const seat = seatOf(session, token);
    if (!seat) return refuse(401, 'unauthorized');
    const entries = this.ctx.storage.sql.exec<{ line: string }>('SELECT line FROM diag WHERE seat = ? ORDER BY seq', seat).toArray()
      .map((row) => row.line);
    return json(200, {
      version: packageFile.version,
      dev: false,
      match: session.id,
      seat,
      ...this.identity(session, token),
      entries,
    });
  }

  /** The Worker has already found this match from the seat token; the token is checked again against the match itself. */
  async fetch(request: Request): Promise<Response> {
    const token = tokenFrom(request);
    const session = this.load();
    if (!token || !session || !seatOf(session, token)) return refuse(401, 'unauthorized');
    const pathname = new URL(request.url).pathname;
    if (pathname === '/match/join') return this.join(request, session, token);
    if (pathname === '/match/commands') return this.command(request, session, token);
    if (pathname === '/match/events') return this.events(request, session, token);
    if (pathname === '/match/diagnostics') return this.diagnostics(session, token);
    if (pathname === '/match/view') {
      const seat = viewSession(session, token);
      return seat ? json(200, seat) : refuse(401, 'unauthorized');
    }
    return refuse(404, 'not-found');
  }
}
