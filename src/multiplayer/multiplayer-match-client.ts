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

const RETRY_MS = 2_000;
// The server writes a keepalive every 15 seconds, so a longer silence means a dead connection.
const SILENCE_MS = 40_000;

function timer(task: () => void, ms: number): ReturnType<typeof setTimeout> {
  const handle = setTimeout(task, ms);
  // Under Node, a pending retry must not keep the process alive.
  (handle as unknown as { unref?: () => void }).unref?.();
  return handle;
}

/** Reads one connection until it ends. False means the server refused the seat. */
async function readEvents(token: string, signal: AbortSignal, onEvent: (event: MatchEvent) => void, onOpen: () => void): Promise<boolean> {
  const connection = new AbortController();
  const drop = (): void => connection.abort();
  signal.addEventListener('abort', drop);
  let silence = timer(drop, SILENCE_MS);
  try {
    const response = await fetch(matchUrl('/match/events'), { headers: authHeaders(token), signal: connection.signal });
    if (response.status === 401) return false;
    if (!response.ok || !response.body) return true;
    onOpen();
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (!signal.aborted) {
      const chunk = await reader.read();
      if (chunk.done) break;
      clearTimeout(silence);
      silence = timer(drop, SILENCE_MS);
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
    // Aborted, or the connection failed. The caller decides whether to retry.
  } finally {
    clearTimeout(silence);
    signal.removeEventListener('abort', drop);
  }
  return true;
}

async function pumpEvents(token: string, signal: AbortSignal, onEvent: (event: MatchEvent) => void, onReconnect: () => void): Promise<void> {
  let attempts = 0;
  const opened = (): void => {
    if (attempts > 0) onReconnect();
  };
  while (!signal.aborted) {
    if (!await readEvents(token, signal, onEvent, opened)) return;
    attempts += 1;
    await new Promise<void>((resolve) => { timer(resolve, RETRY_MS); });
  }
}

/**
 * Opens the seat's event stream and reopens it when it drops. `onReconnect` runs after
 * each reopening, because events sent in the gap are lost. The returned function closes it.
 */
export function openEvents(token: string, onEvent: (event: MatchEvent) => void, onReconnect: () => void = () => undefined): () => void {
  const controller = new AbortController();
  void pumpEvents(token, controller.signal, onEvent, onReconnect);
  return () => controller.abort();
}
