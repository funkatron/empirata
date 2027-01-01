import type { CommandEnvelope, CreateMatchRequest, MatchCreated, MatchEvent, SeatView } from './multiplayer-match-protocol.js';
import { note } from './multiplayer-diagnostics.js';
import { REMEMBERED_MATCHES_CAP } from './remembered-matches.js';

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

/** The seat last taken on this device. A browser may drop a tab's session storage (iPad Safari does), and nothing else leads back to a match. */
const LAST_SEAT_KEY = 'empirata.lastSeat';

export function storeSeatToken(token: string): void {
  browserStorage()?.setItem(SEAT_KEY, token);
  try {
    deviceStorage()?.setItem(LAST_SEAT_KEY, token);
  } catch {
    // The device will not store it. The tab still has its seat.
  }
}

/** Forgets this tab's seat, and the device's too unless another tab has taken a newer one. */
export function clearSeatToken(): void {
  const token = browserStorage()?.getItem(SEAT_KEY) ?? null;
  browserStorage()?.removeItem(SEAT_KEY);
  try {
    const device = deviceStorage();
    if (token !== null && device?.getItem(LAST_SEAT_KEY) === token) device.removeItem(LAST_SEAT_KEY);
  } catch {
    // Nothing was stored.
  }
}

/** Gives a tab without a seat the one last taken on this device. True when it did. */
export function restoreLastSeat(): boolean {
  if (readSeatToken()) return false;
  let token: string | null = null;
  try {
    token = deviceStorage()?.getItem(LAST_SEAT_KEY) ?? null;
  } catch {
    return false;
  }
  if (!token) return false;
  storeSeatToken(token);
  return true;
}

const INVITE_KEY = 'empirata.inviteLink';

export function deviceStorage(): Storage | null {
  try {
    const candidate = globalThis.localStorage;
    if (!candidate || typeof candidate.getItem !== 'function') return null;
    return candidate;
  } catch {
    return null;
  }
}

type InviteLink = { seat: string; link: string };

function isInviteLink(value: unknown): value is InviteLink {
  if (typeof value !== 'object' || value === null) return false;
  const { seat, link } = value as Record<keyof InviteLink, unknown>;
  return typeof seat === 'string' && typeof link === 'string';
}

/** Every link for Red on this device, newest first. Before 0.13.60 the device kept one, not in a list. */
function readInviteLinks(storage: Storage | null): InviteLink[] {
  try {
    const stored: unknown = JSON.parse(storage?.getItem(INVITE_KEY) ?? '[]');
    return (Array.isArray(stored) ? stored : [stored]).filter(isInviteLink);
  } catch {
    return [];
  }
}

/**
 * Keeps the link for the other player on this device, with the seat it belongs to, so Settings can show it
 * again after a reload or a rejoin. Returns false when the device will not store it.
 */
export function storeInviteLink(seat: string, link: string, storage: Storage | null = deviceStorage()): boolean {
  if (!storage) return false;
  const others = readInviteLinks(storage).filter(known => known.seat !== seat);
  try {
    storage.setItem(INVITE_KEY, JSON.stringify([{ seat, link }, ...others].slice(0, REMEMBERED_MATCHES_CAP)));
    return true;
  } catch {
    return false;
  }
}

/** The stored link for the other player, only when it was made for `seat`. */
export function readInviteLink(seat: string, storage: Storage | null = deviceStorage()): string | null {
  return readInviteLinks(storage).find(known => known.seat === seat)?.link ?? null;
}

/** Erases what the device keeps for one seat beside the list of matches: the last seat and the link for Red. */
export function forgetSeat(token: string): void {
  try {
    const device = deviceStorage();
    if (device?.getItem(LAST_SEAT_KEY) === token) device.removeItem(LAST_SEAT_KEY);
    const links = readInviteLinks(device), others = links.filter(known => known.seat !== token);
    if (others.length < links.length) device?.setItem(INVITE_KEY, JSON.stringify(others));
  } catch {
    // Nothing was stored.
  }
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

export type ServerDiagnostics = {
  version: string;
  dev: boolean;
  match: string;
  seat: string;
  link: string;
  email: string;
  entries: string[];
};

export async function fetchDiagnostics(token: string): Promise<ServerDiagnostics> {
  const response = await fetch(matchUrl('/match/diagnostics'), { headers: authHeaders(token) });
  if (!response.ok) throw await errorFrom(response);
  return response.json() as Promise<ServerDiagnostics>;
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

// The server writes a keepalive every 15 seconds, so a longer silence means a dead connection.
const SILENCE_MS = 40_000;

async function pumpEvents(token: string, signal: AbortSignal, onEvent: (event: MatchEvent) => void): Promise<boolean> {
  const connection = new AbortController();
  const drop = (): void => connection.abort();
  // Sent to the server so that both logs name the same connection.
  const id = Math.floor(Math.random() * 0x1000000).toString(16).padStart(6, '0');
  const started = Date.now();
  let silent = false;
  function ended(cause: string): void {
    note(`stream ${id} closed after ${Math.round((Date.now() - started) / 1000)}s: ${cause}`);
  }
  function failure(error: unknown): string {
    if (silent) return 'no data for 40s';
    if (signal.aborted) return 'closed by this page';
    return error instanceof Error ? `${error.name}: ${error.message}` : 'unknown error';
  }
  signal.addEventListener('abort', drop, { once: true });
  let silence: ReturnType<typeof setTimeout> | undefined;
  function heard(): void {
    clearTimeout(silence);
    silence = setTimeout(() => { silent = true; drop(); }, SILENCE_MS);
    // Under Node, this timer must not keep the process alive.
    (silence as unknown as { unref?: () => void }).unref?.();
  }
  function finished(): void {
    clearTimeout(silence);
    signal.removeEventListener('abort', drop);
  }
  heard();
  note(`stream ${id} connecting`);
  let response: Response;
  try {
    const headers = authHeaders(token);
    headers.set('X-Empirata-Connection', id);
    response = await fetch(matchUrl('/match/events'), { headers, signal: connection.signal });
  } catch (error) {
    ended(failure(error));
    finished();
    return true;
  }
  if (!response.ok || !response.body) {
    ended(`HTTP ${response.status}`);
    finished();
  } else {
    note(`stream ${id} open`);
  }
  if (response.status === 401 || response.status === 403) return false;
  if (!response.ok || !response.body) return true;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let cause = 'closed by this page';
  try {
    while (!signal.aborted) {
      const chunk = await reader.read();
      if (chunk.done || signal.aborted) {
        if (silent) cause = 'no data for 40s';
        else if (!signal.aborted) cause = 'ended by the server or network';
        break;
      }
      heard();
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
  } catch (error) {
    // The caller aborted the stream, or the connection failed.
    cause = failure(error);
  } finally {
    ended(cause);
    reader.releaseLock();
    finished();
  }
  return true;
}

/** Opens the seat's event stream. The returned function closes it. */
export function openEvents(token: string, onEvent: (event: MatchEvent) => void): () => void {
  const page = globalThis.document;
  const lifetime = new AbortController();
  let connection: AbortController | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let delay = 500;

  function restart(reason: string): void {
    note(`restart: ${reason}${page?.hidden ? ' (page hidden, not connecting)' : ''}`);
    clearTimeout(retry);
    connection?.abort();
    if (lifetime.signal.aborted || page?.hidden) return;

    const current = new AbortController();
    connection = current;
    void pumpEvents(token, current.signal, event => {
      delay = 500;
      onEvent(event);
    }).then(shouldRetry => {
      if (current.signal.aborted || lifetime.signal.aborted) return;
      if (!shouldRetry) {
        note('seat refused, not retrying');
        lifetime.abort();
        return;
      }
      note(`retrying in ${delay}ms`);
      retry = setTimeout(() => restart('retry'), delay);
      delay = Math.min(delay * 2, 5000);
    });
  }

  const options = { signal: lifetime.signal };
  page?.addEventListener('visibilitychange', () => restart(page.hidden ? 'page hidden' : 'page visible'), options);
  globalThis.addEventListener?.('online', () => restart('network online'), options);
  globalThis.addEventListener?.('offline', () => note('network offline'), options);
  restart('start');
  return () => {
    lifetime.abort();
    clearTimeout(retry);
    connection?.abort();
  };
}
