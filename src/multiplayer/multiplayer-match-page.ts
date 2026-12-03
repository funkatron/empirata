import type { FactionId } from '../engine/types.js';
import {
  createMatch,
  fetchView,
  MatchRequestError,
  openEvents,
  postCommand,
  readSeatToken,
  rememberEmail as rememberSeatEmail,
} from './multiplayer-match-client.js';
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
};

export type LiveMatch = {
  command(command: MatchCommand): Promise<void>;
  begin(request: CreateMatchRequest): Promise<void>;
  remember(email: string | null): Promise<void>;
  status(): LiveStatus | null;
  takeNote(): string | null;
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
  if (seat.yourTurn) return null;
  if (seat.view.active === 'red') return 'Waiting for Red';
  return 'Waiting for Blue';
}

function movingText(who: 'opponent' | 'computer', you: FactionId): string {
  if (who === 'computer') return 'Computer is moving';
  if (you === 'blue') return 'Red is moving';
  return 'Blue is moving';
}

function messageFor(error: unknown): string {
  if (error instanceof MatchRequestError) {
    if (error.status === 401) return 'This seat link is not valid.';
    if (error.status === 403) return 'It is not your turn.';
    if (error.status === 422) return 'The match refused that command.';
    if (error.status === 503) return 'The match server is full.';
    if (error.status === 400) return 'That match could not be started.';
    return 'The match server refused that request.';
  }
  return 'The match server is not answering.';
}

function statusFrom(seat: SeatView, statusText: string | null): LiveStatus {
  return {
    view: seat.view,
    you: seat.you,
    yourTurn: seat.yourTurn,
    resignOffer: seat.resignOffer,
    statusText,
    orderPaths: seat.orderPaths,
  };
}

function createHandle(onChange: () => void): { api: LiveMatch; ready: Promise<void> } {
  let seat: SeatView | null = null;
  let statusText: string | null = null;
  let note: string | null = null;
  let busy = false;
  let stopEvents: (() => void) | null = null;

  function publish(): void {
    onChange();
  }

  async function resync(token: string): Promise<void> {
    try {
      const latest = await fetchView(token);
      if (seat && latest.revision < seat.revision) return;
      seat = latest;
      statusText = waitingText(seat);
      publish();
    } catch {
      // Keep the seat on screen. The next reconnection tries again.
    }
  }

  async function connect(nextToken: string): Promise<void> {
    if (!nextToken) {
      note = 'This seat link is not valid.';
      publish();
      return;
    }
    stopEvents?.();
    stopEvents = null;
    try {
      seat = await fetchView(nextToken);
      statusText = waitingText(seat);
    } catch (error) {
      const problem = messageFor(error);
      if (note) note = `${note} ${problem}`;
      else note = problem;
      seat = null;
      publish();
      return;
    }
    stopEvents = openEvents(nextToken, (event) => {
      if (event.type === 'activity') {
        const you = seat ? seat.you : 'blue';
        statusText = movingText(event.who, you);
        publish();
        return;
      }
      seat = event.seat;
      statusText = waitingText(seat);
      publish();
    }, () => { void resync(nextToken); });
    publish();
  }

  const api: LiveMatch = {
    status() {
      if (!seat) return null;
      return statusFrom(seat, statusText);
    },
    takeNote() {
      const current = note;
      note = null;
      return current;
    },
    async begin(request) {
      let createdToken = '';
      try {
        const created = await createMatch(request);
        createdToken = created.token;
        if (created.joinPath) note = `Send this link to the other player: ${absolute(created.joinPath)}`;
      } catch (error) {
        note = messageFor(error);
        publish();
        return;
      }
      await connect(createdToken);
    },
    async remember(email) {
      const token = readSeatToken();
      if (!token) return;
      try {
        seat = await rememberSeatEmail(token, email);
        statusText = waitingText(seat);
      } catch (error) {
        note = messageFor(error);
      }
      publish();
    },
    async command(command) {
      const token = readSeatToken();
      if (!token || !seat || busy) {
        if (busy) {
          note = 'The last command is still being sent.';
          publish();
        }
        return;
      }
      busy = true;
      const revision = seat.revision;
      try {
        try {
          // getRandomValues also works when players use plain HTTP on the LAN.
          const randomWords = crypto.getRandomValues(new Uint32Array(4));
          const commandId = Array.from(randomWords, word => word.toString(16).padStart(8, '0')).join('');
          seat = await postCommand(token, { revision, commandId, command });
          statusText = waitingText(seat);
        } catch (error) {
          if (error instanceof MatchRequestError && error.status === 409) {
            try {
              seat = await fetchView(token);
              statusText = waitingText(seat);
            } catch {
              // Keep the seat already on screen.
            }
            note = 'That command was out of date. The map has been refreshed.';
          } else {
            note = messageFor(error);
          }
        }
      } finally {
        busy = false;
        publish();
      }
    },
  };

  const token = readSeatToken();
  const ready = token ? connect(token) : Promise.resolve();
  return { api, ready };
}

/**
 * A handle when this page has a seat link or a match server answers.
 * GitHub Pages and a solo lab get null, and the local game boots as before.
 */
export async function attachLiveMatch(onChange: () => void): Promise<LiveMatch | null> {
  const token = readSeatToken();
  let reachable = false;
  try {
    const response = await fetch(matchUrl('/match/health'));
    reachable = response.ok;
  } catch {
    reachable = false;
  }
  if (!token && !reachable) return null;
  const created = createHandle(onChange);
  await created.ready;
  return created.api;
}

function matchUrl(path: string): string {
  const origin = matchUrlOrigin();
  if (!origin || origin === 'null') return path;
  return new URL(path, origin).toString();
}
