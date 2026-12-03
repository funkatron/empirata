import type { CommandEnvelope, CreateMatchRequest, MatchCreated, MatchEvent, SeatView } from './multiplayer-match-protocol.js';

const SEAT_KEY = 'empirata.seat';

export class MatchRequestError extends Error {
  readonly status: number;
  readonly reason: string;

  constructor(status: number, reason: string) {
    super(reason);
    this.name = 'MatchRequestError';
    this.status = status;
    this.reason = reason;
  }
}

function browserStorage(): Storage | null {
  const candidate = globalThis.sessionStorage;
  if (!candidate || typeof candidate.getItem !== 'function') return null;
  return candidate;
}

function pageLocation(): Location | { origin?: string; hash?: string; pathname?: string; search?: string } | null {
  const loc = globalThis.location as Location | undefined;
  if (!loc) return null;
  return loc;
}

function matchUrl(path: string): string {
  const loc = pageLocation();
  if (!loc || typeof loc.origin !== 'string' || !loc.origin || loc.origin === 'null') return path;
  return new URL(path, loc.origin).toString();
}

export function storeSeatToken(token: string): void {
  browserStorage()?.setItem(SEAT_KEY, token);
}

export function clearSeatToken(): void {
  browserStorage()?.removeItem(SEAT_KEY);
}

/** The seat token from `#seat=`, which is then stored and removed from the address. */
export function readSeatToken(): string | null {
  const loc = pageLocation();
  if (loc && typeof loc.hash === 'string' && loc.hash.startsWith('#seat=')) {
    const token = decodeURIComponent(loc.hash.slice('#seat='.length));
    if (token) {
      storeSeatToken(token);
      const path = `${loc.pathname ?? '/'}${loc.search ?? ''}`;
      const history = globalThis.history;
      if (history && typeof history.replaceState === 'function') history.replaceState(null, '', path);
      else loc.hash = '';
      return token;
    }
  }
  return browserStorage()?.getItem(SEAT_KEY) ?? null;
}

function authHeaders(token: string): Headers {
  const headers = new Headers();
  headers.set('Authorization', `Bearer ${token}`);
  headers.set('Content-Type', 'application/json');
  return headers;
}

async function errorFrom(response: Response): Promise<MatchRequestError> {
  let reason = 'refused';
  try {
    const body = await response.json() as { reason?: unknown };
    if (body && typeof body.reason === 'string' && body.reason) reason = body.reason;
  } catch {
    reason = 'refused';
  }
  return new MatchRequestError(response.status, reason);
}

export async function createMatch(request: CreateMatchRequest): Promise<MatchCreated> {
  const response = await fetch(matchUrl('/match'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  if (!response.ok) throw await errorFrom(response);
  const created = await response.json() as MatchCreated;
  storeSeatToken(created.token);
  return created;
}

export async function rememberEmail(token: string, email: string | null): Promise<SeatView> {
  const response = await fetch(matchUrl('/match/join'), {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ email }),
  });
  if (!response.ok) throw await errorFrom(response);
  return response.json() as Promise<SeatView>;
}

export async function fetchView(token: string): Promise<SeatView> {
  const response = await fetch(matchUrl('/match/view'), { headers: authHeaders(token) });
  if (!response.ok) throw await errorFrom(response);
  return response.json() as Promise<SeatView>;
}

export async function postCommand(token: string, envelope: CommandEnvelope): Promise<SeatView> {
  const response = await fetch(matchUrl('/match/commands'), {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify(envelope),
  });
  if (!response.ok) throw await errorFrom(response);
  return response.json() as Promise<SeatView>;
}

function eventFromFrame(frame: string): MatchEvent | null {
  const lines = frame.split('\n');
  let data = '';
  let found = false;
  for (const line of lines) {
    if (!line.startsWith('data:')) continue;
    const part = line.slice('data:'.length).trim();
    if (found) data = `${data}\n${part}`;
    else data = part;
    found = true;
  }
  if (!found || !data) return null;
  try {
    return JSON.parse(data) as MatchEvent;
  } catch {
    return null;
  }
}

async function pumpEvents(token: string, signal: AbortSignal, onEvent: (event: MatchEvent) => void): Promise<void> {
  let response: Response;
  try {
    response = await fetch(matchUrl('/match/events'), { headers: authHeaders(token), signal });
  } catch {
    return;
  }
  if (!response.ok || !response.body) return;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (!signal.aborted) {
      const chunk = await reader.read();
      if (chunk.done) return;
      buffer += decoder.decode(chunk.value, { stream: true });
      let split = buffer.indexOf('\n\n');
      while (split >= 0) {
        const frame = buffer.slice(0, split);
        buffer = buffer.slice(split + 2);
        const event = eventFromFrame(frame);
        if (event) onEvent(event);
        split = buffer.indexOf('\n\n');
      }
    }
  } catch {
    // The caller aborted the stream, or the server closed it.
  }
}

/** Opens the seat's event stream. The returned function closes it. */
export function openEvents(token: string, onEvent: (event: MatchEvent) => void): () => void {
  const controller = new AbortController();
  void pumpEvents(token, controller.signal, onEvent);
  return () => controller.abort();
}
