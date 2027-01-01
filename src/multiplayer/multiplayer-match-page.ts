import type { WarFacts } from '../engine/stats.js';
import type { FactionId, Game } from '../engine/types.js';
import type { MapRecipe } from '../engine/map-recipe.js';
import {
  clearSeatToken,
  createMatch,
  deviceStorage,
  fetchDiagnostics,
  fetchView,
  forgetSeat,
  MatchRequestError,
  openEvents,
  postCommand,
  readInviteLink,
  readSeatToken,
  restoreLastSeat,
  storeInviteLink,
  storeSeatToken,
  rememberEmail as rememberSeatEmail,
} from './multiplayer-match-client.js';
import { history, note as record } from './multiplayer-diagnostics.js';
import { forgetMatch, matchesLeft, readMatches, rememberMatch, type RememberedMatch } from './remembered-matches.js';
import { t } from '../ui/text.js';
import type { CreateMatchRequest, MatchCommand, SeatView } from './multiplayer-match-protocol.js';

export type { CreateMatchRequest, MatchCommand };

/** What the map paints for the seated player. `statusText` is null on your own turn. */
export type LiveStatus = {
  view: SeatView['view'];
  you: FactionId;
  yourTurn: boolean;
  resignOffer: boolean;
  statusText: string | null;
  orderPaths: SeatView['orderPaths'];
  /** The match's map recipe, or null from a server that does not send it. */
  map: MapRecipe | null;
  /** For the war report; null from a server that does not send it. */
  war: WarFacts | null;
  /** The finished game once the match is over, else null. */
  final: Game | null;
  opponent: SeatView['opponent'];
};

/** A match this device played and is not playing now. The seat token stays behind. */
export type MatchLeft = Omit<RememberedMatch, 'token'>;

export type LiveMatch = {
  command(command: MatchCommand): Promise<void>;
  begin(request: CreateMatchRequest): Promise<void>;
  remember(email: string | null): Promise<void>;
  status(): LiveStatus | null;
  /** True from the moment a seat link is used until leave(), even if the seat did not load. */
  holdsSeat(): boolean;
  /** The link that returns to this seat, or null without one. */
  seatLink(): string | null;
  /** The link for the other player in this match, when this device made the match; else null. */
  inviteLink(): string | null;
  /** The invite link once, right after this device made a match for two players; else null. */
  takeInvite(): string | null;
  /** Drops the seat in this browser only. The match stays on the server. */
  leave(): void;
  /** The matches this device can return to, last seen first. */
  matchesLeft(): MatchLeft[];
  /** Opens one of them, dropping the seat held now. */
  openLeft(id: string): Promise<void>;
  /** Erases one from this device. The match stays on the server. */
  removeLeft(id: string): void;
  /** True when the match being played will be in the list after leaving it. */
  remembered(): boolean;
  commandNotice(): string | null;
  takeNote(): string | null;
  diagnostics(): Promise<string>;
};

function matchUrlOrigin(): string {
  const loc = globalThis.location;
  if (loc && typeof loc.origin === 'string' && loc.origin) return loc.origin;
  return '';
}

function absolute(path: string): string {
  const origin = matchUrlOrigin();
  if (!origin) return path;
  return new URL(path, origin).toString();
}

function waitingText(seat: SeatView): string | null {
  if (seat.yourTurn || seat.final) return null;
  return t('match.waitingFor', { faction: seat.view.active === 'red' ? 'red' : 'blue' });
}

function movingText(who: 'opponent' | 'computer', you: FactionId): string {
  return t('match.moving', { mover: who === 'computer' ? 'computer' : you === 'blue' ? 'red' : 'blue' });
}

function messageFor(error: unknown): string {
  if (error instanceof MatchRequestError) {
    if (error.status === 401) return t('match.error.seatLink');
    if (error.status === 403) return t('match.error.notYourTurn');
    if (error.status === 422) return t('match.error.refused');
    if (error.status === 503) return t('match.error.full');
    if (error.status === 400) return t('match.error.notStarted');
    return t('match.error.other');
  }
  return t('match.error.noAnswer');
}

function statusFrom(seat: SeatView, statusText: string | null): LiveStatus {
  return {
    view: seat.view,
    you: seat.you,
    yourTurn: seat.yourTurn,
    resignOffer: seat.resignOffer,
    statusText,
    orderPaths: seat.orderPaths,
    map: seat.map ?? null,
    war: seat.war ?? null,
    final: seat.final ?? null,
    opponent: seat.opponent,
  };
}

/**
 * Where a seat came from. One from the device's memory (`lastSeat`, or `list` for a match that was left) is
 * forgotten when the server no longer has its match. One from a `link` is kept, so the error stays in view.
 */
type SeatSource = 'link' | 'lastSeat' | 'list';

function createHandle(onChange: () => void, restored: boolean): { api: LiveMatch; ready: Promise<void> } {
  let seat: SeatView | null = null;
  let statusText: string | null = null;
  let note: string | null = null;
  let busy = false;
  let commandBlocked = false;
  let stopEvents: (() => void) | null = null;
  let activeToken: string | null = null;
  // Counts the seats taken and dropped here, so an answer that arrives late for an earlier one is known.
  let seatCount = 0;
  // The invite for the match made here: kept in memory too, for a device that will not store it.
  let invite: { seat: string; link: string } | null = null;
  let freshInvite: string | null = null;

  function publish(): void {
    onChange();
  }

  function updateSeat(token: string, next: SeatView): void {
    if (token !== activeToken || (seat && next.revision < seat.revision)) {
      record(`view revision ${next.revision} ignored (showing ${seat ? seat.revision : 'none'})`);
      return;
    }
    record(`view revision ${next.revision} applied, ${next.yourTurn ? 'your turn' : 'waiting'}`);
    seat = next;
    statusText = waitingText(next);
    rememberMatch(deviceStorage(), token, next, Date.now());
  }

  function dropSeat(): void {
    seatCount += 1;
    freshInvite = null;
    stopEvents?.();
    stopEvents = null;
    activeToken = null;
    seat = null;
    statusText = null;
    note = null;
    busy = false;
    commandBlocked = false;
  }

  /** Before another match takes the page: published without a seat, so the page clears what belongs to this one. */
  function endCurrent(): void {
    if (activeToken === null) return;
    dropSeat();
    publish();
  }

  /** Erases every copy of a seat that this device keeps. */
  function eraseSeat(token: string): void {
    forgetMatch(deviceStorage(), token);
    forgetSeat(token);
  }

  async function connect(nextToken: string, source: SeatSource): Promise<void> {
    if (!nextToken) {
      note = t('match.error.seatLink');
      publish();
      return;
    }
    stopEvents?.();
    stopEvents = null;
    activeToken = nextToken;
    seatCount += 1;
    const mine = seatCount;
    seat = null;
    statusText = null;
    try {
      updateSeat(nextToken, await fetchView(nextToken));
    } catch (error) {
      if (mine !== seatCount) return;
      const gone = error instanceof MatchRequestError && error.status === 401;
      const problem = gone && source === 'list' ? t('match.error.gone') : messageFor(error);
      // eslint-disable-next-line no-restricted-syntax -- the diagnostics log is a developer report, kept in English
      record(`loading the seat failed: ${problem}`);
      if (note) note = `${note} ${problem}`;
      else note = problem;
      if (gone) {
        if (source !== 'link') {
          activeToken = null;
          eraseSeat(nextToken);
          clearSeatToken();
        }
        publish();
        return;
      }
    }
    if (mine !== seatCount) return;
    stopEvents = openEvents(nextToken, (event) => {
      if (mine !== seatCount) return;
      if (event.type === 'activity') {
        const you = seat ? seat.you : 'blue';
        statusText = movingText(event.who, you);
        publish();
        return;
      }
      updateSeat(nextToken, event.seat);
      publish();
    });
    publish();
  }

  const api: LiveMatch = {
    status() {
      if (!seat) return null;
      return statusFrom(seat, statusText);
    },
    holdsSeat() {
      return activeToken !== null;
    },
    seatLink() {
      return activeToken === null ? null : absolute(`/play/#seat=${encodeURIComponent(activeToken)}`);
    },
    inviteLink() {
      if (activeToken === null) return null;
      if (invite?.seat === activeToken) return invite.link;
      return readInviteLink(activeToken);
    },
    takeInvite() {
      const link = freshInvite;
      freshInvite = null;
      return link;
    },
    leave() {
      record('left the match');
      dropSeat();
      clearSeatToken();
      publish();
    },
    matchesLeft() {
      return matchesLeft(readMatches(deviceStorage()), activeToken).map(({ token: _token, ...match }) => match);
    },
    async openLeft(id) {
      const match = readMatches(deviceStorage()).find(known => known.id === id);
      if (!match) return;
      endCurrent();
      storeSeatToken(match.token);
      await connect(match.token, 'list');
    },
    removeLeft(id) {
      const match = readMatches(deviceStorage()).find(known => known.id === id);
      if (match) eraseSeat(match.token);
    },
    remembered() {
      return readMatches(deviceStorage()).some(match => match.token === activeToken);
    },
    commandNotice() {
      return commandBlocked ? t('match.stillSending') : null;
    },
    takeNote() {
      const current = note;
      note = null;
      return current;
    },
    async diagnostics() {
      /* eslint-disable no-restricted-syntax -- the diagnostics report is for developers and stays in English */
      const lines = [
        'Empirata diagnostics',
        `made ${new Date().toISOString()}`,
        `browser ${globalThis.navigator?.userAgent ?? 'unknown'}`,
        `online ${globalThis.navigator?.onLine ?? 'unknown'}`,
        `revision on screen ${seat ? seat.revision : 'none'}`,
      ];
      let server: string[];
      const token = readSeatToken();
      if (!token) {
        server = ['No match joined.'];
      } else try {
        const report = await fetchDiagnostics(token);
        server = [
          `server ${report.version}${report.dev ? ' (dev mode)' : ''}`,
          `match ${report.match} seat ${report.seat}`,
          `link ${report.link}`,
          `email ${report.email}`,
          ...report.entries,
        ];
      } catch {
        server = ['The server log could not be loaded.'];
      }
      return [...lines, '', '== This browser', ...history(), '', '== Server, this seat only', ...server].join('\n');
      /* eslint-enable no-restricted-syntax */
    },
    async begin(request) {
      let createdToken = '';
      try {
        const created = await createMatch(request);
        createdToken = created.token;
        endCurrent();
        if (created.joinPath) {
          const link = absolute(created.joinPath);
          invite = { seat: created.token, link };
          freshInvite = link;
          if (!storeInviteLink(created.token, link)) note = t('match.inviteNotSaved');
        }
      } catch (error) {
        note = messageFor(error);
        publish();
        return;
      }
      await connect(createdToken, 'link');
    },
    async remember(email) {
      const token = readSeatToken();
      if (!token) return;
      try {
        updateSeat(token, await rememberSeatEmail(token, email));
      } catch (error) {
        note = messageFor(error);
      }
      publish();
    },
    async command(command) {
      const token = readSeatToken();
      if (!token || !seat || busy) {
        if (busy) {
          commandBlocked = true;
          publish();
        }
        return;
      }
      busy = true;
      const mine = seatCount;
      const revision = seat.revision;
      try {
        try {
          // getRandomValues also works when players use plain HTTP on the LAN.
          const randomWords = crypto.getRandomValues(new Uint32Array(4));
          const commandId = Array.from(randomWords, word => word.toString(16).padStart(8, '0')).join('');
          updateSeat(token, await postCommand(token, { revision, commandId, command }));
        } catch (error) {
          if (mine !== seatCount) return;
          record(`command ${command.op} failed: ${error instanceof MatchRequestError ? `${error.status} ${error.reason}` : 'no answer'}`);
          if (error instanceof MatchRequestError && error.status === 409) {
            try {
              updateSeat(token, await fetchView(token));
            } catch {
              // Keep the seat already on screen.
            }
            if (mine !== seatCount) return;
            note = t('match.outOfDate');
          } else {
            note = messageFor(error);
          }
        }
      } finally {
        if (mine === seatCount) {
          busy = false;
          commandBlocked = false;
          publish();
        }
      }
    },
  };

  // A seat link pasted into an open page changes only the fragment, so nothing reloads.
  globalThis.addEventListener?.('hashchange', () => {
    if (!globalThis.location?.hash.startsWith('#seat=')) return;
    const linked = readSeatToken();
    if (linked && linked !== activeToken) {
      endCurrent();
      void connect(linked, 'link');
    }
  });

  const token = readSeatToken();
  const ready = token ? connect(token, restored ? 'lastSeat' : 'link') : Promise.resolve();
  return { api, ready };
}

/** True when the match server served this page; it adds this meta tag. */
function servedByMatchServer(): boolean {
  const doc = (globalThis as { document?: { querySelector?: (selector: string) => unknown } }).document;
  return Boolean(doc?.querySelector?.('meta[name="empirata-match-server"]'));
}

/**
 * A handle when this page has a seat link or a match server answers.
 * GitHub Pages and a solo lab get null, and the local game boots as before.
 * Static hosting has no mark, so it skips the health probe and logs no 404.
 */
export async function attachLiveMatch(onChange: () => void): Promise<LiveMatch | null> {
  const restored = restoreLastSeat();
  const token = readSeatToken();
  if (!token && !servedByMatchServer()) return null;
  let reachable = false;
  try {
    const response = await fetch(matchUrl('/match/health'));
    reachable = response.ok;
  } catch {
    reachable = false;
  }
  if (!token && !reachable) return null;
  const created = createHandle(onChange, restored);
  await created.ready;
  return created.api;
}

function matchUrl(path: string): string {
  const origin = matchUrlOrigin();
  if (!origin || origin === 'null') return path;
  return new URL(path, origin).toString();
}
