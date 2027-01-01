import type { CampaignLayout } from '../engine/mapgen.js';
import type { FactionId } from '../engine/types.js';
import type { SeatView } from './multiplayer-match-protocol.js';

/**
 * A match this device has played, as last seen here. `token` is the key to the seat: it stays in this
 * module and the match page, and never reaches the page's markup or the diagnostics.
 */
export type RememberedMatch = {
  id: string;
  token: string;
  you: FactionId;
  opponent: 'human' | 'computer';
  /** Null for Red, who is not sent the map. */
  layout: CampaignLayout | null;
  round: number;
  finished: boolean;
  seenAt: number;
};

export const REMEMBERED_MATCHES_KEY = 'empirata.matches';
export const REMEMBERED_MATCHES_CAP = 50;

/** The furthest a date can be from 1970, in milliseconds; formatting one beyond it throws. */
const LAST_DATE_MS = 8.64e15;

const LAYOUTS: readonly unknown[] = ['continents', 'islands', 'archipelago'] satisfies CampaignLayout[];

function isRememberedMatch(value: unknown): value is RememberedMatch {
  if (typeof value !== 'object' || value === null) return false;
  const match = value as Record<keyof RememberedMatch, unknown>;
  return typeof match.id === 'string' && match.id !== ''
    && typeof match.token === 'string' && match.token !== ''
    && (match.you === 'blue' || match.you === 'red')
    && (match.opponent === 'human' || match.opponent === 'computer')
    && (match.layout === null || LAYOUTS.includes(match.layout))
    && Number.isFinite(match.round)
    && typeof match.finished === 'boolean'
    && typeof match.seenAt === 'number' && Math.abs(match.seenAt) <= LAST_DATE_MS;
}

export function readMatches(storage: Storage | null): RememberedMatch[] {
  try {
    const stored: unknown = JSON.parse(storage?.getItem(REMEMBERED_MATCHES_KEY) ?? '[]');
    return Array.isArray(stored) ? stored.filter(isRememberedMatch) : [];
  } catch {
    return [];
  }
}

function writeMatches(storage: Storage | null, matches: readonly RememberedMatch[]): boolean {
  if (!storage) return false;
  try {
    storage.setItem(REMEMBERED_MATCHES_KEY, JSON.stringify(matches));
    return true;
  } catch {
    return false;
  }
}

/** The match to drop when there are too many: the oldest finished one, else the oldest. */
function leastNeeded(matches: readonly RememberedMatch[]): RememberedMatch | undefined {
  const finished = matches.filter(match => match.finished);
  return [...(finished.length ? finished : matches)].sort((a, b) => a.seenAt - b.seenAt)[0];
}

/** Notes what this seat shows now. False when the device will not store it. */
export function rememberMatch(storage: Storage | null, token: string, seat: SeatView, now: number): boolean {
  const known = readMatches(storage);
  const current: RememberedMatch = {
    id: known.find(match => match.token === token)?.id ?? Math.random().toString(36).slice(2),
    token,
    you: seat.you,
    opponent: seat.opponent,
    layout: seat.map?.layout ?? null,
    round: seat.view.round,
    finished: seat.final !== undefined,
    seenAt: now,
  };
  let others = known.filter(match => match.token !== token);
  while (others.length >= REMEMBERED_MATCHES_CAP) {
    const dropped = leastNeeded(others);
    others = others.filter(match => match !== dropped);
  }
  return writeMatches(storage, [current, ...others]);
}

export function forgetMatch(storage: Storage | null, token: string): void {
  writeMatches(storage, readMatches(storage).filter(match => match.token !== token));
}

/** Every remembered match but the one being played, last seen first. */
export function matchesLeft(all: readonly RememberedMatch[], activeToken: string | null): RememberedMatch[] {
  return all.filter(match => match.token !== activeToken).sort((a, b) => b.seenAt - a.seenAt);
}
