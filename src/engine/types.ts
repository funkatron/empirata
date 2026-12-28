export type FactionId = 'blue' | 'red' | 'green';
export type Terrain = 'land' | 'sea';
export type UnitType = 'army' | 'fighter' | 'destroyer' | 'transport' | 'submarine' | 'cruiser' | 'carrier' | 'battleship';
export type Coord = { x: number; y: number };
export type UnitOrder =
  | { kind: 'none' | 'sentry' | 'skip' | 'random' | 'load-ship' | 'unload-ship' }
  /** `carrierId`: a fighter sent to a carrier follows it (manual p. 45). `destination` is then the carrier's square. */
  | { kind: 'move-to'; destination: Coord; carrierId?: string }
  | { kind: 'go-direction'; direction: Coord }
  /** `carrierId`: a fighter's patrol from a carrier, kept relative to the carrier (manual p. 46). */
  | { kind: 'patrol'; from: Coord; to: Coord; outbound: boolean; carrierId?: string }
  | { kind: 'go-home'; destination?: Coord }
  | { kind: 'escort'; targetId: string };
export type Player = { id: FactionId; label: string; productionEfficiency: number; combatEfficiency: 50 };
export type City = {
  id: string; position: Coord; owner: FactionId | null;
  production: UnitType | null; progress: number; firstCycle: boolean;
  /** Manual p. 40: fighters landing or built here fly on to this own city. */
  flightPath?: string;
};
export type Unit = {
  id: string; owner: FactionId; kind: UnitType; position: Coord;
  damage: number; spent: number; fuel: number | null; order: UnitOrder;
  aboard: string | null;
  /** The name its player gave a ship (manual p. 25); absent, it has its generated name. */
  name?: string;
  /**
   * Set while a unit follows an order a person gave it. `known`: enemy units and foreign cities beside it that no
   * longer stop it, by id. `stopped`: it halted beside something new and waits for the player (manual pp. 25-26, 45).
   */
  contactWatch?: { known: string[]; stopped?: true };
  /** Unload Ship woke this unit: it asks for an order from the ship until the ship moves or it gets one (manual p. 52). */
  wokenAboard?: true;
  /** DOS unit slot `0..999` (`1E46:077B` lowest free). Overload walks these downward. */
  dosSlot?: number;
  /** Classic DOS AI only: idle wander heading (`ES:24A`, order `0x10`), engine `directions` index 0–7. */
  classicWander?: { direction: number };
  /** Classic AI `0x1F6AA`: an army's square a waiting transport was sent to (DOS target table). */
  classicBoardGoal?: Coord;
  /** Classic AI `0x1F6AA` / `0x3E7C`: the transport this sentry army claimed (DOS `24A` unit index). */
  classicBoardClaim?: string;
  /**
   * DOS order byte while a loaded transport's Move To is in force:
   * 3 wander, 0xB objective, 0xD explore. `0x1E901` clears 3 and 0xD.
   */
  classicSailOrder?: 3 | 0xb | 0xd | 0xe;
  /** City whose tally a standing order `0xB` adds cargo to (`0x3478`). */
  classicSailCityId?: string;
  /**
   * DOS `17F6`: remaining HP of escorts `0x1D6AA` has assigned to this ship.
   * The tally only increases. Absent means zero.
   */
  classicEscortTally?: number;
  /**
   * DOS `180C` on a carrier: the homed-fighter count. Absent is the spawn
   * value `-1`. The first home stores `0`. A fighter does not use this field.
   */
  classicCarrierLink?: number;
  /**
   * DOS `180C` on a fighter: the carrier it is homed to (order 6, `24A`).
   * Absent means the word is still `-1`.
   */
  classicHomeCarrierId?: string;
  /**
   * DOS order 7 from `0x1FA10`: Move To an own city, and the home was cleared.
   */
  classicFighterCityOrder?: true;
  /**
   * DOS order 4 or 5 from `0x1F94E`: Move To a remembered army square.
   * A fighter keeps it while that square is still inside the remaining fuel.
   */
  classicFighterListOrder?: true;
  /**
   * DOS order `0xA`. The Move To becomes Sentry on arrival (`0x4152`).
   * The flag stays on that hold so `0x3D76` does not clear it. Grade 2
   * deletes it while `180C` is negative.
   */
  classicStationOrder?: true;
  /** Station square kept in `24A` after order `0xA` becomes order 9. */
  classicStationAt?: Coord;
  /**
   * DOS order `0xB` from `0x1DC3C`. Move To is the city. Dispatch drops it
   * when the ship is under 2 away, or the city is its own and farther than 10.
   */
  classicCitySail?: true;
  /** Modern AI only — see docs/MODERN_AI_UNIT_FIELDS.md */
  aiMissionProgress?: {round:number; bestDistance:number; metric:'sea'|'city'; cargo:number};
  aiAvoidObjective?: {id:string; until:number};
  aiPickup?: {armies:string[];startedRound:number};
  aiBeachhead?: string;
  aiAssembly?: {objective:string;startedRound:number;staging?:Coord;gathered?:boolean};
  aiObjective?: string;
};
/** Ship classes 2…7. DOS hunt memory `0x5A` holds five locations of each. */
export type ClassicHuntKind = 'destroyer' | 'transport' | 'submarine' | 'cruiser' | 'carrier' | 'battleship';
export type Sight = { id: string; kind: UnitType; owner: FactionId; position: Coord; observedRound: number };
export type CityIntel = { id: string; owner: FactionId | null; production: UnitType | null; productionKnown: boolean };
export type Knowledge = {
  terrain: Array<Terrain | null>;
  visible: number[];
  sightings: Sight[];
  freshEnemies: string[];
  cities: Record<string, CityIntel>;
  /**
   * Hits this faction saw an enemy unit take in fights with its own units, by unit id: the least damage that
   * unit had at `round`. Ships may repair one point a turn in port afterwards; nothing else repairs.
   * Optional so saves from before 0.8.4 load unchanged.
   */
  seenDamage?: Record<string, { damage: number; round: number }>;
  /**
   * DOS `51A`. Absent on a save from before v0.7.16. A missing key is 0.
   * An explicit 0 is a city this player captured.
   */
  classicCityTally?: Record<string, number>;
};
/**
 * How an attack on a side's unit or city went, kept with that side's report so it can be replayed (manual p. 37).
 * `hits` is the exchange in order: `a` where the attacker scored, `d` where the defender did. A city has none.
 */
export type FightRecord = {
  from: Coord; at: Coord;
  attacker: { owner: FactionId; kind: UnitType; damage: number };
  /** Null: a city was attacked. `damage` is what each side had before the fight. */
  defender: { owner: FactionId; kind: UnitType; damage: number } | null;
  hits: string; attackerWon: boolean;
};
export type GameEvent = {
  id: number; round: number; recipient: FactionId | null;
  kind: 'production' | 'movement' | 'system' | 'fuel' | 'repair' | 'combat';
  /** The English text. Reports from before codes existed have only this. */
  message: string;
  /** The message and its arguments, for showing the report in the player's language (reports.ts). */
  code?: ReportCode; args?: ReportArgs;
  /** On the attacked side's report only. */
  fight?: FightRecord;
};
import type { AiPolicy } from './ai/classic-grades.js';
import type { ReportArgs, ReportCode } from './reports.js';
import type { MatchStats, UnitTallies } from './stats.js';
export type Game = {
  schema: 1; ruleset: 'interstel-2.05'; mode: 'rules-lab';
  scenario?: 'classic-lab' | 'close-quarters' | 'ai-invasion' | 'ai-vs-ai' | 'user-vs-computer';
  /** Staged policy selection; omitted saves continue to use the existing modern AI. */
  aiPolicy?: AiPolicy;
  /** Classic ALG-AI-004: resign dialog already offered per computer faction. */
  classicResignOffered?: Partial<Record<FactionId, boolean>>;
  /** Classic ALG-AI-004: awaiting human accept/decline (`human` responds for `computer`). */
  classicResignPending?: { computer: FactionId; human: FactionId; round: number };
  /**
   * DOS `0x1EB32`: five remembered enemy locations per ship type, per player.
   * Slot 0 is the oldest until the list is full; a new location then goes in front.
   */
  classicHuntMemory?: Partial<Record<FactionId, Partial<Record<ClassicHuntKind, Array<Coord | null>>>>>;
  /** Classic AI `0x1EA94`: twenty remembered enemy-army squares. Slot 19 fills first. */
  classicArmyRing?: Partial<Record<FactionId, Array<Coord | null>>>;
  /** Match statistics (stats.ts). Absent in saves from before they existed. */
  stats?: MatchStats;
  campaignMap?: {
    layout: 'continents' | 'islands' | 'archipelago';
    seed: number;
    algorithm?: 'ellipse-v1' | 'organic-v1';
    density?: 'sparse' | 'standard' | 'tiny';
    /** Empirata lab grid size; absent means the standard 100×60. */
    size?: 'tiny' | 'small' | 'medium';
  };
  /** Lab setting: after this many rounds the game ends and the side holding more cities wins. Absent: no limit. */
  roundLimit?: number;
  width: number; height: number; tiles: Terrain[];
  players: Player[]; active: FactionId; round: number;
  cities: City[]; units: Unit[]; knowledge: Record<FactionId, Knowledge>;
  rng: { seed: number; draws: number }; nextId: number; nextEventId: number;
  events: GameEvent[];
};
export type PlayerCell = { terrain: Terrain | null; visible: boolean; city: CityIntel | null };
/**
 * The part of a side's view its chart is drawn from: what it has charted, the enemies it has reported, and
 * its own units. A full `PlayerView` is one; so is `getChartSourceShared`, which makes no copies.
 */
export type ChartSource = {
  cells: readonly PlayerCell[];
  enemies: ReadonlyArray<Pick<Sight, 'position' | 'owner' | 'kind' | 'observedRound'>>;
  ownUnits: ReadonlyArray<Pick<Unit, 'position' | 'kind' | 'aboard'>>;
};
export type PlayerView = {
  width: number; height: number; active: FactionId; round: number;
  cells: PlayerCell[];
  ownCities: City[]; ownUnits: Unit[]; enemies: Array<Sight & { stale: boolean; damageAtLeast?: number }>;
  events: GameEvent[];
  /** Attacks on this side in the other sides' latest turns, oldest first. */
  attacks?: GameEvent[];
  /** For the war report (manual p. 51): cities in the world, and this side's losses and kills by unit type. */
  war?: { cities: number } & UnitTallies & { since: number };
};
