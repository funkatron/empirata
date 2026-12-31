import { DirectoryObject } from './directory-object';
import { MatchObject } from './match-object';
import { DIRECTORY_NAME, hashToken, json, newToken, readBody, refuse, tokenFrom, type Env } from './shared';

export { DirectoryObject, MatchObject };

/** The routes a seat token opens, as in scripts/multiplayer-match-server.mjs. */
const SEAT_ROUTES: Record<string, string> = {
  '/match/join': 'POST',
  '/match/view': 'GET',
  '/match/commands': 'POST',
  '/match/diagnostics': 'GET',
  '/match/events': 'GET',
};

async function createMatch(request: Request, env: Env): Promise<Response> {
  let body: unknown;
  try {
    body = await readBody(request);
  } catch {
    return refuse(400, 'bad-request');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return refuse(400, 'bad-request');
  const id = crypto.randomUUID();
  const tokens = {
    blue: newToken(),
    red: (body as { opponent?: unknown }).opponent === 'computer' ? null : newToken(),
  };
  const hashes = [await hashToken(tokens.blue)];
  if (tokens.red) hashes.push(await hashToken(tokens.red));
  const directory = env.DIRECTORY.getByName(DIRECTORY_NAME);
  if (!(await directory.reserve(id, hashes))) return refuse(503, 'full');
  let created;
  try {
    created = await env.MATCH.getByName(id).create(id, body, tokens);
  } catch (error) {
    await directory.release(id);
    throw error;
  }
  if (!created) {
    await directory.release(id);
    return refuse(400, 'bad-request');
  }
  return json(201, created);
}

async function seatRequest(request: Request, env: Env): Promise<Response> {
  const token = tokenFrom(request);
  const matchId = token ? await env.DIRECTORY.getByName(DIRECTORY_NAME).find(await hashToken(token)) : null;
  if (!matchId) return refuse(401, 'unauthorized');
  return env.MATCH.getByName(matchId).fetch(request);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      const pathname = decodeURIComponent(new URL(request.url).pathname);
      if (pathname === '/match/health' && request.method === 'GET') return json(200, { ok: true });
      if (pathname === '/match' && request.method === 'POST') return await createMatch(request, env);
      if (SEAT_ROUTES[pathname] === request.method) return await seatRequest(request, env);
      if (pathname === '/match' || pathname.startsWith('/match/')) return refuse(404, 'not-found');
      return await env.ASSETS.fetch(request);
    } catch (error) {
      console.log(`diag ${new Date().toISOString()} request failed method=${request.method} code=${error instanceof Error ? error.name : 'unknown'}`);
      return refuse(500, 'error');
    }
  },
} satisfies ExportedHandler<Env>;
