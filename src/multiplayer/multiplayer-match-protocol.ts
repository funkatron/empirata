import type { CampaignLayout, CityDensity, MapAlgorithm } from '../engine/mapgen.js';
import type { DosComputerGrade } from '../engine/ai/classic-grades.js';
import type { WarFacts } from '../engine/stats.js';
import type { Coord, FactionId, Game, PlayerView, UnitOrder, UnitType } from '../engine/types.js';
import type { MapRecipe } from '../engine/map-recipe.js';

export type CreateMatchRequest = {
  layout: CampaignLayout;
  algorithm: MapAlgorithm;
  density: CityDensity;
  seed: number;
  opponent: 'human' | 'computer';
  grade: DosComputerGrade;
  email: string | null;
};

export type MatchCommand =
  | { op: 'moveUnit'; unitId: string; to: Coord; protectedCargo: string[] }
  | { op: 'stayUnit'; unitId: string }
  | { op: 'setOrder'; unitId: string; order: UnitOrder }
  | { op: 'orderGroup'; unitIds: string[]; order: UnitOrder }
  | { op: 'selectProduction'; cityId: string; kind: UnitType }
  | { op: 'setFlightPath'; cityId: string; targetId: string | null }
  | { op: 'loadShip'; shipId: string }
  | { op: 'unloadShip'; shipId: string }
  | { op: 'nameShip'; shipId: string; name: string }
  | { op: 'embarkArmy'; armyId: string; transportId: string }
  | { op: 'disembarkArmy'; armyId: string; to: Coord }
  | { op: 'boardFighter'; fighterId: string; carrierId: string }
  | { op: 'launchFighter'; fighterId: string; to: Coord }
  | { op: 'respondResign'; accept: boolean }
  | { op: 'endTurn' };

export type CommandEnvelope = {
  commandId: string;
  revision: number;
  command: MatchCommand;
};

export type SeatView = {
  revision: number;
  you: FactionId;
  yourTurn: boolean;
  opponent: 'human' | 'computer';
  resignOffer: boolean;
  view: PlayerView;
  orderPaths: Array<{ unitId: string; path: Coord[] }>;
  /** The match's map, for Blue only, who chose it: the seed would show Red the whole starting map. Older servers leave it out. */
  map?: MapRecipe | null;
  /** For the war report. Older servers leave it out. */
  war?: WarFacts;
  /** The finished game, once the match is over: no orders are left to give, so nothing in it is secret. */
  final?: Game;
};

export type MatchCreated = {
  matchId: string;
  token: string;
  you: SeatView;
  joinPath: string | null;
};

export type RejectReason = 'forbidden' | 'stale' | 'conflict' | 'rejected';

export type TurnNotice = {
  email: string;
  round: number;
  faction: FactionId;
};

export type MatchEvent =
  | { type: 'view'; seat: SeatView }
  | { type: 'activity'; who: 'opponent' | 'computer' };
