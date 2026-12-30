import type { Coord, FactionId, Game, UnitOrder } from '../engine/types.js';
import { makeCampaignMap } from '../engine/scenario.js';
import { getPlayerView } from '../engine/knowledge.js';
import { warFacts } from '../engine/stats.js';
import { unitOrderPath } from '../engine/order-intent.js';
import { gameOutcome } from '../engine/presentation.js';
import { mapRecipeFromCampaign, PLAY_ALGORITHM } from '../engine/map-recipe.js';
import { hasBlockingClassicResign, respondClassicResign } from '../engine/ai/classic-resign.js';
import {
  boardFighter,
  disembarkArmy,
  embarkArmy,
  endTurn,
  launchFighter,
  loadShip,
  moveUnit,
  playAiOpponent,
  selectProduction,
  setFlightPath,
  setOrder,
  orderGroup,
  stayUnit,
  unloadShip,
  nameShip,
} from '../engine/game.js';
import type {
  CommandEnvelope,
  CreateMatchRequest,
  MatchCommand,
  MatchCreated,
  RejectReason,
  SeatView,
  TurnNotice,
} from './multiplayer-match-protocol.js';

export type SeatRecord = { token: string; email: string | null };

export type AcceptedCommand = {
  commandId: string;
  body: string;
  seat: SeatView;
  notice: TurnNotice | null;
  changed: Array<'blue' | 'red'>;
  activity: 'opponent' | 'computer' | null;
};

export type StoredMatch = {
  revision: number;
  game: Game;
  blue: SeatRecord;
  red: SeatRecord | null;
  accepted: AcceptedCommand[];
};

export type MatchSession = {
  id: string;
  revision: number;
  game: Game;
  blue: SeatRecord;
  red: SeatRecord | null;
  accepted: Map<string, AcceptedCommand>;
};

export type ApplyResult =
  | { ok: true; seat: SeatView; notice: TurnNotice | null; changed: Array<'blue' | 'red'>; activity: 'opponent' | 'computer' | null }
  | { ok: false; reason: RejectReason };

export type CommandHooks = {
  onActivity?: (activity: 'computer', game: Game) => void;
};

const COMMAND_OPS = [
  'moveUnit',
  'stayUnit',
  'setOrder',
  'orderGroup',
  'selectProduction',
  'setFlightPath',
  'loadShip',
  'unloadShip',
  'nameShip',
  'embarkArmy',
  'disembarkArmy',
  'boardFighter',
  'launchFighter',
  'respondResign',
  'endTurn',
] as const;

type SeatFaction = 'blue' | 'red';

/**
 * How many accepted commands a match remembers. Each one holds the whole seat view it was answered with,
 * so that a request repeated after a lost response gets the same answer. A page sends one command at a
 * time, so a few are enough; an older repeat is refused as stale and the page fetches the view.
 */
const ACCEPTED_KEPT = 8;

function cleanEmail(email: string | null): string | null {
  if (typeof email !== 'string') return null;
  if (email.length === 0) return null;
  if (email.includes(' ') || email.includes('\n') || email.includes('\r') || email.includes('\t')) return null;
  return email;
}

function requireRequest(request: CreateMatchRequest): void {
  const layouts = ['continents', 'islands', 'archipelago'];
  const densities = ['sparse', 'standard'];
  if (!layouts.includes(request.layout)) throw new Error('Invalid match request.');
  // Ellipse maps were retired from play in 0.13.19; a page loaded before that may still ask for one.
  if (request.algorithm !== PLAY_ALGORITHM) throw new Error('Invalid match request.');
  if (!densities.includes(request.density)) throw new Error('Invalid match request.');
  if (!Number.isInteger(request.seed) || request.seed < 1 || request.seed > 4294967295) {
    throw new Error('Invalid match request.');
  }
  if (request.opponent !== 'human' && request.opponent !== 'computer') throw new Error('Invalid match request.');
  if (request.grade !== 1 && request.grade !== 2) throw new Error('Invalid match request.');
}

function coord(value: Coord): Coord {
  return { x: value.x, y: value.y };
}

function canonicalOrder(order: UnitOrder): UnitOrder {
  if (order.kind === 'move-to') return { kind: 'move-to', destination: coord(order.destination) };
  if (order.kind === 'go-direction') return { kind: 'go-direction', direction: coord(order.direction) };
  if (order.kind === 'patrol') {
    return { kind: 'patrol', from: coord(order.from), to: coord(order.to), outbound: order.outbound };
  }
  if (order.kind === 'go-home') {
    if (order.destination) return { kind: 'go-home', destination: coord(order.destination) };
    return { kind: 'go-home' };
  }
  if (order.kind === 'escort') return { kind: 'escort', targetId: order.targetId };
  return { kind: order.kind };
}

function canonicalCommand(command: MatchCommand): string {
  if (command.op === 'moveUnit') {
    return JSON.stringify({
      op: 'moveUnit',
      unitId: command.unitId,
      to: coord(command.to),
      protectedCargo: [...command.protectedCargo],
    });
  }
  if (command.op === 'stayUnit') return JSON.stringify({ op: 'stayUnit', unitId: command.unitId });
  if (command.op === 'setOrder') {
    return JSON.stringify({ op: 'setOrder', unitId: command.unitId, order: canonicalOrder(command.order) });
  }
  if (command.op === 'orderGroup') {
    return JSON.stringify({ op: 'orderGroup', unitIds: [...command.unitIds], order: canonicalOrder(command.order) });
  }
  if (command.op === 'selectProduction') {
    return JSON.stringify({ op: 'selectProduction', cityId: command.cityId, kind: command.kind });
  }
  if (command.op === 'setFlightPath') {
    return JSON.stringify({ op: 'setFlightPath', cityId: command.cityId, targetId: command.targetId });
  }
  if (command.op === 'loadShip') return JSON.stringify({ op: 'loadShip', shipId: command.shipId });
  if (command.op === 'unloadShip') return JSON.stringify({ op: 'unloadShip', shipId: command.shipId });
  if (command.op === 'nameShip') {
    return JSON.stringify({ op: 'nameShip', shipId: command.shipId, name: command.name });
  }
  if (command.op === 'embarkArmy') {
    return JSON.stringify({ op: 'embarkArmy', armyId: command.armyId, transportId: command.transportId });
  }
  if (command.op === 'disembarkArmy') {
    return JSON.stringify({ op: 'disembarkArmy', armyId: command.armyId, to: coord(command.to) });
  }
  if (command.op === 'boardFighter') {
    return JSON.stringify({ op: 'boardFighter', fighterId: command.fighterId, carrierId: command.carrierId });
  }
  if (command.op === 'launchFighter') {
    return JSON.stringify({ op: 'launchFighter', fighterId: command.fighterId, to: coord(command.to) });
  }
  if (command.op === 'respondResign') return JSON.stringify({ op: 'respondResign', accept: command.accept });
  if (command.op === 'endTurn') return JSON.stringify({ op: 'endTurn' });
  throw new Error('Unknown command.');
}

function isMatchCommand(command: { op: string }): command is MatchCommand {
  return COMMAND_OPS.some(op => op === command.op);
}

function runCommand(game: Game, command: MatchCommand): Game {
  if (command.op === 'moveUnit') return moveUnit(game, command.unitId, command.to, new Set(command.protectedCargo));
  if (command.op === 'stayUnit') return stayUnit(game, command.unitId);
  if (command.op === 'setOrder') return setOrder(game, command.unitId, command.order);
  if (command.op === 'orderGroup') {
    if (!Array.isArray(command.unitIds) || command.unitIds.some(id => typeof id !== 'string')) throw new Error('Invalid group.');
    return orderGroup(game, command.unitIds, command.order).game;
  }
  if (command.op === 'selectProduction') return selectProduction(game, command.cityId, command.kind);
  if (command.op === 'setFlightPath') return setFlightPath(game, command.cityId, command.targetId);
  if (command.op === 'loadShip') return loadShip(game, command.shipId);
  if (command.op === 'unloadShip') return unloadShip(game, command.shipId);
  if (command.op === 'nameShip') {
    if (typeof command.name !== 'string') throw new Error('Invalid ship name.');
    return nameShip(game, command.shipId, command.name);
  }
  if (command.op === 'embarkArmy') return embarkArmy(game, command.armyId, command.transportId);
  if (command.op === 'disembarkArmy') return disembarkArmy(game, command.armyId, command.to);
  if (command.op === 'boardFighter') return boardFighter(game, command.fighterId, command.carrierId);
  if (command.op === 'launchFighter') return launchFighter(game, command.fighterId, command.to);
  if (command.op === 'respondResign') return respondClassicResign(game, command.accept);
  if (command.op === 'endTurn') return endTurn(game);
  throw new Error('Unknown command.');
}

function findSeat(session: MatchSession, token: string): { faction: SeatFaction; record: SeatRecord } | null {
  if (token === session.blue.token) return { faction: 'blue', record: session.blue };
  if (session.red && token === session.red.token) return { faction: 'red', record: session.red };
  return null;
}

function seatView(session: MatchSession, faction: SeatFaction): SeatView {
  const game = session.game;
  const view = getPlayerView(game, faction);
  const orderPaths: Array<{ unitId: string; path: Coord[] }> = [];
  for (const unit of view.ownUnits) {
    if (unit.aboard) continue;
    // A seat is a person, Red included: its orders are stepped by `routeStep`.
    const path = unitOrderPath(game, unit, false);
    if (!path) continue;
    orderPaths.push({ unitId: unit.id, path });
  }
  const outcome = gameOutcome(game);
  let opponent: 'human' | 'computer' = 'human';
  if (session.red === null) opponent = 'computer';
  const pending = game.classicResignPending;
  return {
    revision: session.revision,
    you: faction,
    yourTurn: game.active === faction && outcome.state === 'ongoing',
    opponent,
    resignOffer: pending !== undefined && pending !== null && pending.human === faction,
    view,
    orderPaths,
    // Only Blue, who chose the map, gets its recipe: the seed would show Red the whole starting map.
    map: faction === 'blue' && game.campaignMap ? mapRecipeFromCampaign(game.campaignMap) : null,
    war: warFacts(game, faction),
    ...(outcome.state === 'finished' ? { final: structuredClone(game) } : {}),
  };
}

function changedFactions(session: MatchSession, game: Game, beforeBlue: string, beforeRed: string | null): Array<'blue' | 'red'> {
  const changed: Array<'blue' | 'red'> = [];
  if (JSON.stringify(getPlayerView(game, 'blue')) !== beforeBlue) changed.push('blue');
  if (session.red && beforeRed !== null && JSON.stringify(getPlayerView(game, 'red')) !== beforeRed) changed.push('red');
  return changed;
}

function noticeFor(session: MatchSession, beforeActive: FactionId, game: Game): TurnNotice | null {
  if (game.active === beforeActive) return null;
  let token = '';
  if (game.active === 'blue') token = session.blue.token;
  else if (game.active === 'red' && session.red) token = session.red.token;
  const actor = findSeat(session, token);
  if (!actor || !actor.record.email) return null;
  if (actor.faction !== game.active) return null;
  return { email: actor.record.email, round: game.round, faction: actor.faction };
}

function handoffComputer(game: Game): Game {
  let next = game;
  if (!hasBlockingClassicResign(next) && gameOutcome(next).state !== 'finished') {
    next = playAiOpponent(next, next.active);
  }
  if (!hasBlockingClassicResign(next) && gameOutcome(next).state !== 'finished' && next.active !== 'blue') {
    next = endTurn(next);
  }
  return next;
}

export function createSession(
  id: string,
  request: CreateMatchRequest,
  tokens: { blue: string; red: string | null },
): { session: MatchSession; created: MatchCreated } {
  requireRequest(request);
  if (typeof tokens.blue !== 'string' || tokens.blue.length === 0) throw new Error('Invalid match request.');
  if (request.opponent === 'human') {
    if (typeof tokens.red !== 'string' || tokens.red.length === 0) throw new Error('Invalid match request.');
  } else if (tokens.red !== null) {
    throw new Error('Invalid match request.');
  }
  const game = makeCampaignMap(request.layout, request.seed, 'user-vs-computer', false, {
    algorithm: request.algorithm,
    density: request.density,
    aiPolicy: { kind: 'classic-dos', grade: request.grade },
  });
  game.playId = id;
  const session: MatchSession = {
    id,
    revision: 0,
    game,
    blue: { token: tokens.blue, email: cleanEmail(request.email) },
    red: null,
    accepted: new Map(),
  };
  if (request.opponent === 'human' && tokens.red) {
    session.red = { token: tokens.red, email: null };
  }
  const you = seatView(session, 'blue');
  let joinPath: string | null = null;
  if (session.red) joinPath = `/play/#seat=${session.red.token}`;
  return {
    session,
    created: { matchId: id, token: tokens.blue, you, joinPath },
  };
}

export function sessionFromStored(id: string, stored: StoredMatch): MatchSession {
  const accepted = new Map<string, AcceptedCommand>();
  for (const command of stored.accepted) accepted.set(command.commandId, structuredClone(command));
  return {
    id,
    revision: stored.revision,
    game: structuredClone(stored.game),
    blue: { token: stored.blue.token, email: stored.blue.email },
    red: stored.red ? { token: stored.red.token, email: stored.red.email } : null,
    accepted,
  };
}

export function storedFromSession(session: MatchSession): StoredMatch {
  return {
    revision: session.revision,
    game: structuredClone(session.game),
    blue: { token: session.blue.token, email: session.blue.email },
    red: session.red ? { token: session.red.token, email: session.red.email } : null,
    accepted: [...session.accepted.values()].map(command => structuredClone(command)),
  };
}

export function viewSession(session: MatchSession, token: string): SeatView | null {
  const actor = findSeat(session, token);
  if (!actor) return null;
  return seatView(session, actor.faction);
}

export function rememberEmail(session: MatchSession, token: string, email: string | null): SeatView | null {
  const actor = findSeat(session, token);
  if (!actor) return null;
  actor.record.email = cleanEmail(email);
  return seatView(session, actor.faction);
}

export function applyCommand(session: MatchSession, token: string, envelope: CommandEnvelope, hooks?: CommandHooks): ApplyResult {
  const actor = findSeat(session, token);
  if (!actor) return { ok: false, reason: 'forbidden' };
  const raw = envelope.command as { op: string };
  if (!raw || typeof raw.op !== 'string' || !isMatchCommand(raw)) return { ok: false, reason: 'rejected' };
  let body = '';
  try {
    body = canonicalCommand(raw);
  } catch {
    return { ok: false, reason: 'rejected' };
  }
  const prior = session.accepted.get(envelope.commandId);
  if (prior) {
    if (prior.body !== body) return { ok: false, reason: 'conflict' };
    return { ok: true, seat: prior.seat, notice: null, changed: [], activity: null };
  }
  if (envelope.revision !== session.revision) return { ok: false, reason: 'stale' };
  if (gameOutcome(session.game).state === 'finished') return { ok: false, reason: 'rejected' };
  const pending = session.game.classicResignPending;
  const offeredToActor = pending !== undefined && pending !== null && pending.human === actor.faction;
  if (raw.op === 'respondResign') {
    if (!offeredToActor) return { ok: false, reason: 'rejected' };
  } else if (session.game.active !== actor.faction) {
    return { ok: false, reason: 'rejected' };
  }
  if (hasBlockingClassicResign(session.game) && raw.op !== 'respondResign') {
    return { ok: false, reason: 'rejected' };
  }
  const beforeActive = session.game.active;
  const beforeBlue = JSON.stringify(getPlayerView(session.game, 'blue'));
  let beforeRed: string | null = null;
  if (session.red) beforeRed = JSON.stringify(getPlayerView(session.game, 'red'));
  let next: Game;
  let activity: 'opponent' | 'computer' | null = null;
  try {
    next = runCommand(session.game, raw);
    if (raw.op === 'endTurn' && session.red === null && next.active !== 'blue') {
      activity = 'computer';
      if (hooks && hooks.onActivity) hooks.onActivity('computer', next);
      next = handoffComputer(next);
    }
  } catch {
    return { ok: false, reason: 'rejected' };
  }
  const changed = changedFactions(session, next, beforeBlue, beforeRed);
  const notice = noticeFor(session, beforeActive, next);
  session.game = next;
  session.revision += 1;
  const seat = seatView(session, actor.faction);
  const accepted: AcceptedCommand = { commandId: envelope.commandId, body, seat, notice, changed, activity };
  session.accepted.set(envelope.commandId, accepted);
  // A Map lists its keys oldest first.
  for (const oldest of session.accepted.keys()) {
    if (session.accepted.size <= ACCEPTED_KEPT) break;
    session.accepted.delete(oldest);
  }
  return { ok: true, seat, notice, changed, activity };
}
