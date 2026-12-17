import type { Coord, FactionId, Game, PlayerView, Unit, UnitType } from '../types.js';
import type { AiPolicy } from './classic-grades.js';
import type { ReportArgs, ReportCode } from '../reports.js';
import {
  chooseClassicCityProduction,
  classicInventoryBlock0x30EB,
  legalizeClassicProductionForCity,
} from './classic-production.js';
import {
  classicAssignShipEscorts,
  classicEscortStep,
  classicShipReissues,
  classicWarshipComputerEscort,
} from './classic-escort.js';
import {
  classicCarrierReissue,
  classicGrade2CarrierClearsOrder,
  classicOrder9Holds,
  classicStationChartKeepsGoing,
} from './classic-carrier.js';
import { classicCityOrderKeeps, classicCitySailStep } from './classic-city-order.js';
import { classicAccountStandingTallies } from './classic-tally.js';
import {
  classicFighterEnteringOrder,
  classicFighterHandledThisActivation,
  classicFighterListOrderHolds,
  classicFighterOrder6Holds,
  classicFighterOrder7Holds,
  classicFighterTask,
} from './classic-fighter.js';
import {
  classicHomeRepairStep,
  classicNearestRepairCity,
  classicIdleNoneStep,
  classicMoveToStep,
  classicPatrolStep,
  embarkedCargoCount,
} from './classic-move.js';
import {
  classicEmptyTransportReissue,
  classicLoadedTransportReissue,
} from './classic-amphibious.js';
import { classicTacticalReissueOrder } from './classic-reissue.js';
import { classicArmyActivation, classicArmyBoardingClaim, classicBoardGoalHolds } from './classic-army.js';
import { classicForgetArmyRingSquare } from './classic-army-ring.js';
import { classicResolveLegalDirection, classicRouteStep } from './classic-path.js';
import { classicShipContactStep, classicShipHasContactStep } from './classic-contact.js';
import {
  classicAdvanceBearingWhenBlocked,
  classicDamagedShipSeeksPort,
  classicFighterMoveToExhausted,
  classicRandomOrderTick,
  classicSanitizeTransportOrder,
  classicSentryEngageTarget,
} from './classic-order-tick.js';
import { directions } from '../world.js';
import { dosUnitHighWater, ensureDosSlots } from '../cargo-overload.js';
import { nextRandom15 } from '../rng.js';
import { movementAllowance } from '../units.js';
import { getPlayerViewShared } from '../knowledge.js';
import { humanRecipients, shouldOfferClassicResign } from './classic-resign.js';
import { resolveAiPolicy } from './policy.js';

export type ClassicAiGameOps = {
  moveUnit: (game: Game, id: string, to: Coord, protectedCargo: ReadonlySet<string>, mutable: boolean) => Game;
  stayUnit: (game: Game, id: string, mutable: boolean) => Game;
  disembarkArmy: (game: Game, armyId: string, to: Coord, mutable?: boolean) => Game;
  setOrder: (game: Game, unitId: string, order: import('../types.js').UnitOrder, mutable?: boolean) => Game;
  selectProduction: (game: Game, cityId: string, kind: UnitType, mutable?: boolean) => Game;
  routeStep: (game: Game, unit: Unit, destination: Coord) => Coord | null;
  applyFighterLoiterFuel: (game: Game, unitId: string, keepMovement?: boolean) => void;
  log: (g: Game, recipient: FactionId | null, kind: Game['events'][number]['kind'], code: ReportCode, args?: ReportArgs) => void;
};

function clone(g: Game): Game {
  return structuredClone(g);
}

export function createClassicAiExecutor(ops: ClassicAiGameOps) {
  /**
   * The turn as resumable steps: it yields before each unit activation and
   * returns the finished game. The input game is never changed, so a caller
   * may drop the steps part-way and start again from the same game.
   */
  function* playAiOpponentSteps(game: Game, faction: FactionId): Generator<void, Game> {
    if (game.active !== faction) throw new Error('AI must act during its faction turn.');
    const policy = resolveAiPolicy(game);
    if (policy.kind !== 'classic-dos') throw new Error('Classic executor invoked for a non-classic policy.');
    // One private copy per AI turn; both passes below mutate it in place.
    let g = clone(game);
    g = runAlgAi002Production(g, faction, policy);
    g = yield* runAlgAi001Tranche(g, faction, policy);
    g = maybeOfferClassicResign(g, faction);
    return g;
  }

  function playAiOpponent(game: Game, faction: FactionId): Game {
    const steps = playAiOpponentSteps(game, faction);
    for (;;) {
      const step = steps.next();
      if (step.done) return step.value;
    }
  }

  /** Mutates `turnGame` (the turn's private copy from `playAiOpponent`). */
  function runAlgAi002Production(
    turnGame: Game,
    faction: FactionId,
    policy: Extract<AiPolicy, { kind: 'classic-dos' }>,
  ): Game {
    let g = turnGame;
    classicAccountStandingTallies(g, faction);
    const owned = g.cities.filter(c => c.owner === faction).sort((a, b) => b.id.localeCompare(a.id));
    for (const city of owned) {
      const inventory = classicInventoryBlock0x30EB(g, faction);
      const pick = legalizeClassicProductionForCity(
        g,
        city,
        chooseClassicCityProduction(g, faction, city, policy.grade, inventory),
      );
      if (city.production !== pick) g = ops.selectProduction(g, city.id, pick, true);
    }
    return g;
  }

  /** Mutates `turnGame` (the turn's private copy from `playAiOpponent`). */
  function* runAlgAi001Tranche(turnGame: Game, faction: FactionId, policy: Extract<AiPolicy, { kind: 'classic-dos' }>): Generator<void, Game> {
    let g = turnGame;
    const protectedCargo = new Set<string>();
    ensureDosSlots(g.units);
    const owned = (unit: Unit) => {
      if (unit.owner !== faction) return false;
      if (!unit.aboard) return true;
      return unit.kind === 'army';
    };
    // `0xF78C` draws `rand() % 6D9E` at the start of every scan, including the
    // restore scan. The walk steps forward and wraps to that slot.
    const scanOrder = () => {
      const high = dosUnitHighWater(g.units);
      let origin = 0;
      if (high > 0) {
        const draw = nextRandom15(g.rng);
        g = { ...g, rng: draw.next };
        let slot = draw.value % high;
        if (slot < 0) slot += high;
        origin = slot;
      }
      const rank = (slot: number) => {
        let delta = slot - origin;
        if (delta < 0) delta += high;
        return delta;
      };
      return g.units.filter(owned).sort((a, b) => {
        const left = a.dosSlot ?? 0;
        const right = b.dosSlot ?? 0;
        if (left !== right) return rank(left) - rank(right);
        return a.id.localeCompare(b.id);
      });
    };
    // `0xF880` defers a computer unit only when the activator stays while its
    // own move points are still positive. Pass count 1 restores that set once.
    const deferredIds: string[] = [];
    let restrictTo: ReadonlySet<string> | null = null;
    let collectDefer = true;
    for (let wave = 0; wave < 2; wave += 1) {
      if (wave === 1) {
        if (deferredIds.length === 0) break;
        restrictTo = new Set(deferredIds);
        collectDefer = false;
      }
      for (const unit of scanOrder()) {
      yield;
      if (restrictTo && !restrictTo.has(unit.id)) continue;
      const fresh = g.units.find(u => u.id === unit.id);
      if (!fresh) continue;
      classicForgetArmyRingSquare(g, faction, fresh.position);
      let hadRandom = fresh.order.kind === 'random';
      const hadGoHome = fresh.order.kind === 'go-home';
      let restoreGoHome = hadGoHome;
      let moveToDestination = fresh.order.kind === 'move-to' ? fresh.order.destination : null;
      let hadMoveTo = moveToDestination !== null;
      let huntDestination: Coord | null = null;
      let stationDestination: Coord | null = null;
      let citySailDestination: Coord | null = null;
      let carrierHeld = false;
      let fighterHandled = false;
      let homeCarrierId: string | null = null;
      let fighterCityDestination: Coord | null = null;
      let restoreEscortTarget: string | null = null;
      const cargo = embarkedCargoCount(g, unit.id);
      const grade = policy.grade;
      const sanitized = classicSanitizeTransportOrder(fresh, cargo);
      if (sanitized) g = ops.setOrder(g, unit.id, sanitized, true);
      let current = g.units.find(u => u.id === unit.id);
      if (!current) continue;
      // Build the view only if reissue needs it (idle armies). Ops mutate `g` in place,
      // so the view is reused below only when reissue changed nothing.
      let cachedView: PlayerView | null = null;
      const reissue = classicTacticalReissueOrder(
        g,
        () => (cachedView ??= getPlayerViewShared(g, faction)),
        faction,
        current,
      );
      if (reissue) {
        g = ops.setOrder(g, unit.id, reissue, true);
        current = g.units.find(u => u.id === unit.id);
      }
      if (!current || current.order.kind === 'load-ship') continue;
      const activationUnitId = unit.id;
      let endedOnStay = true;
      try {
      // `0x18681` returns to `0x185CB` after a nonzero step while move points remain,
      // and that path calls `0x3BFC` again. Eight is above every allowance.
      for (let square = 0; square < 8; square += 1) {
      if (square > 0) {
        yield;
        const again = g.units.find(u => u.id === unit.id);
        if (!again || again.aboard || again.spent >= movementAllowance(again)) break;
        current = again;
        hadRandom = again.order.kind === 'random';
        restoreGoHome = again.order.kind === 'go-home';
        moveToDestination = again.order.kind === 'move-to' ? { x: again.order.destination.x, y: again.order.destination.y } : null;
        hadMoveTo = moveToDestination !== null;
        huntDestination = null;
        stationDestination = null;
        citySailDestination = null;
        carrierHeld = false;
        fighterHandled = false;
        homeCarrierId = null;
        fighterCityDestination = null;
        restoreEscortTarget = null;
        cachedView = null;
        const againReissue = classicTacticalReissueOrder(
          g,
          () => (cachedView ??= getPlayerViewShared(g, faction)),
          faction,
          current,
        );
        if (againReissue) {
          g = ops.setOrder(g, unit.id, againReissue, true);
          current = g.units.find(u => u.id === unit.id);
        }
        if (!current || current.order.kind === 'load-ship') break;
      }
      // `0x3DD1`: grade 2, `62EA` set, `180C < 0`, order byte other than 5.
      // The clear makes this activation order 0, so the heading must not keep it idle.
      if (classicGrade2CarrierClearsOrder(current, grade)) {
        if (current.order.kind !== 'none' || current.classicWander || current.classicStationOrder || current.classicCitySail) {
          g = ops.setOrder(g, unit.id, { kind: 'none' }, true);
          const cleared = g.units.find(u => u.id === unit.id);
          if (cleared) {
            delete cleared.classicWander;
            delete cleared.classicStationOrder;
            delete cleared.classicStationAt;
            delete cleared.classicCitySail;
            current = cleared;
          }
          moveToDestination = null;
          hadMoveTo = false;
        }
      }
      if (!current) break;
      // The view is a snapshot of this moment. Only a transport (landing choice, reissue) and a unit on
      // Sentry (engage target) read it below, and no order becomes Sentry in between, so it is built
      // for those alone.
      const viewAtStart = current.kind === 'transport' || current.order.kind === 'sentry'
        ? (!reissue && cachedView ? cachedView : getPlayerViewShared(g, faction))
        : null;
      const view = (): PlayerView => viewAtStart ?? getPlayerViewShared(g, faction);
      let step: Coord | null = null;
      let wandered = false;
      let armyHandled = false;
      let repairDestination: Coord | null = null;
      if (current.order.kind === 'go-home' && current.order.destination) {
        repairDestination = { ...current.order.destination };
      }
      const repairingShip = current.kind !== 'army' && current.kind !== 'fighter';
      if (repairDestination && repairingShip && current.damage === 0) {
        // `0x4086`: status 1 once HP is full, so this activation reissues.
        g = ops.setOrder(g, unit.id, { kind: 'none' }, true);
        repairDestination = null;
        restoreGoHome = false;
        const healed = g.units.find(u => u.id === unit.id);
        if (healed) current = healed;
      }
      if (classicFighterMoveToExhausted(current)) {
        g = ops.setOrder(g, unit.id, { kind: 'go-home' }, true);
      }
      if (classicDamagedShipSeeksPort(current, cargo)) {
        const pinned = classicNearestRepairCity(g, current);
        if (pinned) {
          repairDestination = pinned;
          restoreGoHome = true;
          g = ops.setOrder(g, unit.id, { kind: 'go-home', destination: pinned }, true);
          const pinnedShip = g.units.find(u => u.id === unit.id);
          if (pinnedShip) current = pinnedShip;
        }
      }
      if (repairDestination) {
        const ship = g.units.find(u => u.id === unit.id);
        const onCity = ship
          && ship.position.x === repairDestination.x
          && ship.position.y === repairDestination.y;
        if (ship && onCity && ship.damage > 0) {
          try {
            g = ops.stayUnit(g, unit.id, true);
          } catch {
            /* No movement left this activation. */
          }
        } else if (ship && !onCity) {
          step = classicRouteStep(g, ship, repairDestination, grade);
        }
      } else {
        step = current.order.kind === 'sentry' ? classicSentryEngageTarget(view(), current) : null;
        if (step) g = ops.setOrder(g, unit.id, { kind: 'none' }, true);
        if (!step) {
          const ship = g.units.find(u => u.id === unit.id);
          const escorting = ship ? classicWarshipComputerEscort(g, ship, grade) : { kind: 'skip' as const };
          let escortSettled = false;
          if ('game' in escorting && escorting.game) g = escorting.game;
          if (escorting.kind === 'city') {
            hadMoveTo = false;
            citySailDestination = { ...escorting.destination };
            g = ops.setOrder(g, unit.id, { kind: 'move-to', destination: citySailDestination }, true);
            const sailing = g.units.find(u => u.id === unit.id);
            if (sailing) {
              sailing.classicCitySail = true;
              step = classicCitySailStep(g, sailing, citySailDestination, grade);
            }
            escortSettled = true;
          } else if (escorting.kind === 'hunt') {
            // Order 5: path to the remembered square. Contact may still replace the step.
            // moveUnit clears standing orders, so the destination is restored after the step.
            huntDestination = { ...escorting.destination };
            g = ops.setOrder(g, unit.id, { kind: 'move-to', destination: huntDestination }, true);
            const live = g.units.find(u => u.id === unit.id);
            if (live) step = classicMoveToStep(g, live, ops.routeStep, grade);
            escortSettled = true;
          } else if (escorting.kind === 'attached') {
            // Grade 1 reissues `0xC` every activation, then paths with `0x4600`.
            g = ops.setOrder(g, unit.id, { kind: 'escort', targetId: escorting.targetId }, true);
            restoreEscortTarget = escorting.targetId;
            const live = g.units.find(u => u.id === unit.id);
            if (live) {
              const escort = classicEscortStep(g, live, grade);
              g = escort.game;
              step = escort.step;
            }
            escortSettled = true;
          } else if (escorting.kind === 'release' || escorting.kind === 'missed') {
            g = ops.setOrder(g, unit.id, { kind: 'none' }, true);
          }
          const moving = g.units.find(u => u.id === unit.id);
          if (!escortSettled && moving?.order.kind === 'go-home') step = classicHomeRepairStep(g, moving, ops.routeStep, grade);
          else if (!escortSettled && moving?.order.kind === 'escort') {
            restoreEscortTarget = moving.order.targetId;
            const escort = classicEscortStep(g, moving, grade);
            g = escort.game;
            step = escort.step;
          }
          else if (!escortSettled && moving?.order.kind === 'patrol') step = classicPatrolStep(g, moving, grade);
          else if (!escortSettled && classicFighterHandledThisActivation(g, current)) {
            // `0x3F9A` / `0x1F7B8`: keep order 6 while the carrier is in fuel range,
            // else task. Order 7 holds while the city is still inside the fuel.
            fighterHandled = true;
            hadMoveTo = false;
            moveToDestination = null;
            const standingList = Boolean(
              current.classicFighterListOrder
              && current.order.kind === 'move-to'
              && classicFighterListOrderHolds(current),
            );
            const standingHome = Boolean(
              current.classicHomeCarrierId
              && current.order.kind === 'move-to'
              && !current.classicFighterCityOrder
              && !current.classicFighterListOrder
              && classicFighterOrder6Holds(g, current),
            );
            const standingCity = Boolean(
              current.classicFighterCityOrder
              && current.order.kind === 'move-to'
              && classicFighterOrder7Holds(current),
            );
            if (standingList && current.order.kind === 'move-to') {
              const destination = { x: current.order.destination.x, y: current.order.destination.y };
              const live = g.units.find(u => u.id === unit.id);
              if (live) step = classicRouteStep(g, live, destination, grade);
            } else if (standingHome && current.classicHomeCarrierId) {
              const carrierId = current.classicHomeCarrierId;
              const carrier = g.units.find(u => u.id === carrierId);
              if (carrier) {
                const destination = { x: carrier.position.x, y: carrier.position.y };
                g = ops.setOrder(g, unit.id, { kind: 'move-to', destination }, true);
                const live = g.units.find(u => u.id === unit.id);
                if (live) step = classicRouteStep(g, live, destination, grade, true);
                homeCarrierId = carrierId;
              }
            } else if (standingCity && current.order.kind === 'move-to') {
              const destination = { x: current.order.destination.x, y: current.order.destination.y };
              const live = g.units.find(u => u.id === unit.id);
              if (live) step = classicRouteStep(g, live, destination, grade);
              fighterCityDestination = destination;
            } else {
              const task = classicFighterTask(g, current, grade, classicFighterEnteringOrder(current));
              g = task.game;
              const live = g.units.find(u => u.id === unit.id);
              if (live) delete live.classicWander;
              if (task.kind === 'home') {
                if (live) {
                  delete live.classicFighterCityOrder;
                  live.classicHomeCarrierId = task.carrierId;
                }
                g = ops.setOrder(g, unit.id, { kind: 'move-to', destination: task.destination }, true);
                const sailing = g.units.find(u => u.id === unit.id);
                if (sailing) step = classicRouteStep(g, sailing, task.destination, grade, true);
                homeCarrierId = task.carrierId;
              } else if (task.kind === 'city') {
                if (live) live.classicFighterCityOrder = true;
                g = ops.setOrder(g, unit.id, { kind: 'move-to', destination: task.destination }, true);
                const sailing = g.units.find(u => u.id === unit.id);
                if (sailing) step = classicRouteStep(g, sailing, task.destination, grade);
                fighterCityDestination = { x: task.destination.x, y: task.destination.y };
              } else if (task.kind === 'list') {
                if (live) {
                  delete live.classicFighterCityOrder;
                  live.classicFighterListOrder = true;
                }
                const alreadyThere = Boolean(
                  live
                  && live.position.x === task.destination.x
                  && live.position.y === task.destination.y,
                );
                if (alreadyThere) {
                  if (live) delete live.classicFighterListOrder;
                } else {
                  g = ops.setOrder(g, unit.id, { kind: 'move-to', destination: task.destination }, true);
                  const sailing = g.units.find(u => u.id === unit.id);
                  if (sailing) step = classicRouteStep(g, sailing, task.destination, grade);
                }
              } else {
                const idle = classicIdleNoneStep(g, current, grade);
                g = idle.game;
                step = idle.step;
                wandered = idle.wandered;
              }
            }
          }
          else if (!escortSettled && current.kind === 'army') {
            // ALG-AI-001 army activation: dispatch, reissue `0x1F238`, picker, type step `0x1F376`.
            const army = classicArmyActivation(
              g,
              faction,
              unit.id,
              grade,
              (game, order) => ops.setOrder(game, unit.id, order, true),
              (game, army) =>
                classicArmyBoardingClaim(game, faction, army, (gg, id, order) => ops.setOrder(gg, id, order, true)),
            );
            g = army.game;
            step = army.step;
            wandered = army.wandered;
            armyHandled = true;
          } else if (!escortSettled && current.kind === 'transport') {
            const cargo = embarkedCargoCount(g, current.id);
            let claimDest = cargo === 0 ? current.classicBoardGoal ?? null : null;
            if (cargo > 0 && current.classicBoardGoal) delete current.classicBoardGoal;
            if (claimDest && !classicBoardGoalHolds(g, view(), current, claimDest)) {
              // `0x4418` returns status 1: the reissue below overwrites `24A`.
              delete current.classicBoardGoal;
              claimDest = null;
            }
            if (claimDest) {
              // `0x46FC` / `0x4714`: sail toward the square. The army boards by moving
              // onto the ship; `0x1DF56` is skipped on order `0xE` (`0x1D5A7`).
              step = classicRouteStep(g, current, claimDest, grade);
            } else if (cargo > 0) {
              // `0x1D114`: sailing orders (0xB/0xD) persist as Move To until reached or blocked.
              // `0x1D0E4` assigns escorts only when this reissue runs, grade 2, cargo != 0, limit 2.
              if (current.order.kind !== 'move-to') {
                if (grade === 2) classicAssignShipEscorts(g, current, 2);
                const re = classicLoadedTransportReissue(g, view(), current, grade);
                g = re.game;
                if (re.destination) {
                  g = ops.setOrder(g, activationUnitId, { kind: 'move-to', destination: re.destination }, true);
                  const tagged = g.units.find(u => u.id === activationUnitId);
                  if (tagged && tagged.order.kind === 'move-to' && re.sailOrder !== null) {
                    tagged.classicSailOrder = re.sailOrder;
                    if (re.sailOrder === 0xb && re.cityId) tagged.classicSailCityId = re.cityId;
                    else delete tagged.classicSailCityId;
                  }
                } else if (re.sailOrder === 3) {
                  // `0x1D16C`: order 3 keeps the unit idle. The heading is `24A`.
                  // A later miss leaves it. The order-3 tick below legalizes the step.
                  const tagged = g.units.find(u => u.id === activationUnitId);
                  if (tagged) {
                    tagged.classicSailOrder = 3;
                    delete tagged.classicSailCityId;
                    if (re.wanderHeading !== null) {
                      tagged.classicWander = { direction: re.wanderHeading };
                    }
                  }
                }
              }
              const sailing = g.units.find(u => u.id === activationUnitId);
              if (sailing?.order.kind === 'move-to') {
                step = classicMoveToStep(g, sailing, ops.routeStep, grade);
                if (!step) {
                  g = ops.setOrder(g, activationUnitId, { kind: 'none' }, true);
                  const stopped = g.units.find(u => u.id === activationUnitId);
                  if (stopped) {
                    delete stopped.classicSailOrder;
                    delete stopped.classicSailCityId;
                  }
                }
              }
            } else if (cargo === 0 && current.order.kind !== 'move-to') {
              // `0x1D92C`: an inland army city, else sail order 0xE and a new heading.
              const re = classicEmptyTransportReissue(g, view(), current, grade);
              g = re.game;
              if (re.destination) {
                g = ops.setOrder(g, activationUnitId, { kind: 'move-to', destination: re.destination }, true);
                const tagged = g.units.find(u => u.id === activationUnitId);
                if (tagged) {
                  tagged.classicSailOrder = 0xe;
                  delete tagged.classicSailCityId;
                  delete tagged.classicWander;
                }
              } else {
                const tagged = g.units.find(u => u.id === activationUnitId);
                if (tagged) {
                  tagged.classicSailOrder = 0xe;
                  delete tagged.classicSailCityId;
                  if (re.wanderHeading !== null) tagged.classicWander = { direction: re.wanderHeading };
                }
              }
              const sailing = g.units.find(u => u.id === activationUnitId);
              if (sailing?.order.kind === 'move-to') {
                step = classicMoveToStep(g, sailing, ops.routeStep, grade);
                if (!step) {
                  g = ops.setOrder(g, activationUnitId, { kind: 'none' }, true);
                  const stopped = g.units.find(u => u.id === activationUnitId);
                  if (stopped) {
                    delete stopped.classicSailOrder;
                    delete stopped.classicSailCityId;
                  }
                }
              }
            }
          } else if (
            !escortSettled &&
            current.kind === 'carrier' &&
            current.classicStationOrder &&
            current.order.kind === 'move-to'
          ) {
            // `0x4152`: at the goal the order becomes 9. A chart byte other than
            // 0 or 2 returns status 1 and this activation reissues.
            const dest = current.order.destination;
            const atGoal = current.position.x === dest.x && current.position.y === dest.y;
            if (atGoal) {
              g = ops.setOrder(g, unit.id, { kind: 'sentry' }, true);
              const holding = g.units.find(u => u.id === unit.id);
              if (holding) {
                holding.classicStationOrder = true;
                holding.classicStationAt = { x: dest.x, y: dest.y };
              }
              carrierHeld = true;
            } else if (!classicStationChartKeepsGoing(g, current.owner, dest)) {
              g = ops.setOrder(g, unit.id, { kind: 'none' }, true);
              delete current.classicWander;
              delete current.classicStationOrder;
              delete current.classicStationAt;
              moveToDestination = null;
              hadMoveTo = false;
            } else {
              stationDestination = { x: dest.x, y: dest.y };
              step = classicMoveToStep(g, current, ops.routeStep, grade);
            }
          } else if (
            !escortSettled &&
            current.kind === 'carrier' &&
            current.classicStationOrder &&
            current.order.kind === 'sentry'
          ) {
            // `0x40E4`: stay on order 9 while a tallied city is within 6 of 24A.
            const station = current.classicStationAt ?? { x: current.position.x, y: current.position.y };
            if (classicOrder9Holds(g, current, station)) {
              carrierHeld = true;
            } else {
              g = ops.setOrder(g, unit.id, { kind: 'none' }, true);
              delete current.classicStationOrder;
              delete current.classicStationAt;
              moveToDestination = null;
              hadMoveTo = false;
            }
          } else if (
            !escortSettled &&
            current.classicCitySail &&
            current.order.kind === 'move-to'
          ) {
            hadMoveTo = false;
            const dest = current.order.destination;
            const city = g.cities.find(c => c.position.x === dest.x && c.position.y === dest.y);
            const keeps = Boolean(city) && classicCityOrderKeeps(current, dest, city ? city.owner : null);
            if (!keeps) {
              g = ops.setOrder(g, unit.id, { kind: 'none' }, true);
              const cleared = g.units.find(u => u.id === unit.id);
              if (cleared) delete cleared.classicCitySail;
              moveToDestination = null;
              hadMoveTo = false;
            } else {
              citySailDestination = { x: dest.x, y: dest.y };
              step = classicCitySailStep(g, current, citySailDestination, grade);
            }
          } else if (!escortSettled && moving) step = classicMoveToStep(g, moving, ops.routeStep, grade);
        }
        if (!step && !armyHandled && !carrierHeld && !fighterHandled) {
          if (current.order.kind === 'random') {
            const rotated = classicRandomOrderTick(g, current);
            g = rotated.game;
            g = ops.setOrder(g, unit.id, { kind: 'go-direction', direction: { ...directions[rotated.directionIndex]! } }, true);
            let positioned = g.units.find(u => u.id === unit.id);
            if (positioned) {
              const resolved = classicResolveLegalDirection(g, positioned, rotated.directionIndex, grade);
              if (resolved.directionIndex !== null) {
                g = ops.setOrder(
                  g,
                  unit.id,
                  { kind: 'go-direction', direction: { ...directions[resolved.directionIndex]! } },
                  true,
                );
              }
              positioned = g.units.find(u => u.id === unit.id);
              if (positioned) step = resolved.step;
              if (!step && positioned) {
                const nextIdx = classicAdvanceBearingWhenBlocked(positioned, rotated.directionIndex);
                g = ops.setOrder(
                  g,
                  unit.id,
                  { kind: 'go-direction', direction: { ...directions[nextIdx]! } },
                  true,
                );
              }
            }
          } else if (current.order.kind === 'none') {
            // DOS order 0 (None) returns status 1 → type reissue `0x4462`; there is no
            // default bearing. See agents/alg-ai-001-none-order-trace-2026-11-24.md.
            // `0x1D29E`: a reissuing carrier assigns grade-2 escorts, then looks for a
            // fighter city (`E06 == 1`) farther than 10 and probes `n=10`. A miss hunts.
            // Both missing, `0x1DC3C` writes order `0xB` when a known city qualifies.
            let carrierIssued = false;
            if (current.kind === 'carrier' && !current.aboard && classicShipReissues(g, current)) {
              if (grade === 2) classicAssignShipEscorts(g, current, 5);
              const issued = classicCarrierReissue(g, current, grade);
              g = issued.game;
              const live = g.units.find(u => u.id === unit.id);
              if (issued.order === 'city' && issued.destination && live) {
                carrierIssued = true;
                hadMoveTo = false;
                citySailDestination = { ...issued.destination };
                g = ops.setOrder(g, unit.id, { kind: 'move-to', destination: citySailDestination }, true);
                const sailing = g.units.find(u => u.id === unit.id);
                if (sailing) {
                  sailing.classicCitySail = true;
                  step = classicCitySailStep(g, sailing, citySailDestination, grade);
                }
              } else if (issued.destination && live) {
                carrierIssued = true;
                const arrived =
                  live.position.x === issued.destination.x && live.position.y === issued.destination.y;
                if (arrived) {
                  g = ops.setOrder(g, unit.id, { kind: 'sentry' }, true);
                  const holding = g.units.find(u => u.id === unit.id);
                  if (holding) {
                    holding.classicStationOrder = true;
                    holding.classicStationAt = { ...issued.destination };
                  }
                  carrierHeld = true;
                } else if (classicStationChartKeepsGoing(g, live.owner, issued.destination)) {
                  stationDestination = { ...issued.destination };
                  g = ops.setOrder(g, unit.id, { kind: 'move-to', destination: stationDestination }, true);
                  const sailing = g.units.find(u => u.id === unit.id);
                  if (sailing) {
                    sailing.classicStationOrder = true;
                    step = classicMoveToStep(g, sailing, ops.routeStep, grade);
                  }
                } else {
                  carrierIssued = false;
                }
              }
            }
            if (!carrierIssued) {
              const idle = classicIdleNoneStep(g, current, grade);
              g = idle.game;
              step = idle.step;
              wandered = idle.wandered;
            }
          }
        }
      }
      if (!wandered) {
        const live = g.units.find(u => u.id === unit.id);
        if (live?.classicWander) delete live.classicWander;
      }
      if (step) {
        const live = g.units.find(u => u.id === unit.id);
        if (live && classicShipHasContactStep(live.kind)) {
          // `0x1D50E` grade-1 contact: attack replaces the step; turn-away veers off that neighbor.
          const contact = classicShipContactStep(g, getPlayerViewShared(g, faction), live, grade, step);
          g = contact.game;
          step = contact.step;
        }
      }
      if (!step) break;
      const moving = g.units.find(u => u.id === unit.id);
      if (moving && moving.kind === 'army' && moving.aboard) {
        try {
          g = ops.disembarkArmy(g, unit.id, step, true);
          endedOnStay = false;
        } catch {
          /* The class-3 step is not a legal landing. */
        }
        break;
      }
      const restoreAfterStep = (): void => {
        if (hadRandom) g = ops.setOrder(g, unit.id, { kind: 'random' }, true);
        else if (hadMoveTo && moveToDestination && !armyHandled)
          g = ops.setOrder(g, unit.id, { kind: 'move-to', destination: moveToDestination }, true);
        if (homeCarrierId) {
          const sailor = g.units.find(u => u.id === unit.id);
          const carrier = sailor ? g.units.find(u => u.id === homeCarrierId && !u.aboard) : undefined;
          if (sailor && !sailor.aboard && carrier) {
            const destination = { x: carrier.position.x, y: carrier.position.y };
            const away = Math.max(
              Math.abs(destination.x - sailor.position.x),
              Math.abs(destination.y - sailor.position.y),
            );
            if (away >= 1 && away <= (sailor.fuel ?? 0)) {
              g = ops.setOrder(g, unit.id, { kind: 'move-to', destination }, true);
              const homed = g.units.find(u => u.id === unit.id);
              if (homed) homed.classicHomeCarrierId = homeCarrierId;
            }
          }
        }
        if (fighterCityDestination) {
          const sailor = g.units.find(u => u.id === unit.id);
          if (sailor && !sailor.aboard) {
            const away = Math.max(
              Math.abs(fighterCityDestination.x - sailor.position.x),
              Math.abs(fighterCityDestination.y - sailor.position.y),
            );
            if (away >= 1 && away <= (sailor.fuel ?? 0)) {
              g = ops.setOrder(g, unit.id, { kind: 'move-to', destination: fighterCityDestination }, true);
              const heading = g.units.find(u => u.id === unit.id);
              if (heading) heading.classicFighterCityOrder = true;
            }
          }
        }
        if (citySailDestination) {
          const heading = citySailDestination;
          const sailor = g.units.find(u => u.id === unit.id);
          const city = g.cities.find(c => c.position.x === heading.x && c.position.y === heading.y);
          const owner = city ? city.owner : null;
          const keeps = Boolean(sailor && city) && classicCityOrderKeeps(sailor!, heading, owner);
          if (sailor && keeps) {
            g = ops.setOrder(g, unit.id, { kind: 'move-to', destination: citySailDestination }, true);
            const sailing = g.units.find(u => u.id === unit.id);
            if (sailing) sailing.classicCitySail = true;
          }
        }
        if (stationDestination) {
          const sailor = g.units.find(u => u.id === unit.id);
          const arrived = sailor
            && sailor.position.x === stationDestination.x
            && sailor.position.y === stationDestination.y;
          if (sailor && arrived) {
            g = ops.setOrder(g, unit.id, { kind: 'sentry' }, true);
            const holding = g.units.find(u => u.id === unit.id);
            if (holding) {
              holding.classicStationOrder = true;
              holding.classicStationAt = { x: stationDestination.x, y: stationDestination.y };
            }
          } else if (sailor) {
            g = ops.setOrder(g, unit.id, { kind: 'move-to', destination: stationDestination }, true);
            const sailing = g.units.find(u => u.id === unit.id);
            if (sailing) sailing.classicStationOrder = true;
          }
        }
        if (huntDestination) {
          const hunter = g.units.find(u => u.id === unit.id);
          const arrived = hunter
            && hunter.position.x === huntDestination.x
            && hunter.position.y === huntDestination.y;
          if (hunter && !arrived) {
            g = ops.setOrder(g, unit.id, { kind: 'move-to', destination: huntDestination }, true);
          }
        }
        if (restoreGoHome) {
          const sailor = g.units.find(u => u.id === unit.id);
          if (sailor) {
            const order = repairDestination
              ? { kind: 'go-home' as const, destination: repairDestination }
              : { kind: 'go-home' as const };
            g = ops.setOrder(g, unit.id, order, true);
          }
        } else if (restoreEscortTarget && !huntDestination) {
          // moveUnit clears the escort. Grade 2 keeps it, and a same-turn step
          // would otherwise drop the order 0x1D6AA just wrote.
          const sailor = g.units.find(u => u.id === unit.id);
          const targetId = restoreEscortTarget;
          const targetStillThere = sailor && g.units.some(u => u.id === targetId && !u.aboard);
          if (sailor && targetStillThere) {
            g = ops.setOrder(g, unit.id, { kind: 'escort', targetId }, true);
          }
        }
      };
      let movedOne = false;
      // `0x45E4`: a boarding sentry walks toward its ship and keeps order 1.
      const walker = g.units.find(u => u.id === unit.id);
      const boardClaim = walker?.kind === 'army' && walker.order.kind === 'sentry' ? walker.classicBoardClaim : undefined;
      if (boardClaim) g = ops.setOrder(g, unit.id, { kind: 'none' }, true);
      try {
        g = ops.moveUnit(g, unit.id, step, protectedCargo, true);
        movedOne = true;
        restoreAfterStep();
      } catch {
        /* Illegal classic step — leave bearing for standing-order phase. */
      }
      // Once aboard (or gone) the claim is spent; `0x3E7C` would reissue it next time.
      if (boardClaim && g.units.some(u => u.id === unit.id && !u.aboard)) {
        g = ops.setOrder(g, unit.id, { kind: 'sentry' }, true);
        const sentry = g.units.find(u => u.id === unit.id);
        if (sentry) sentry.classicBoardClaim = boardClaim;
      }
      if (movedOne) {
        endedOnStay = false;
        const paced = g.units.find(u => u.id === unit.id);
        if (!paced || paced.aboard || paced.spent >= movementAllowance(paced)) break;
      } else {
        endedOnStay = true;
        break;
      }
      }
      } finally {
        const live = g.units.find(u => u.id === activationUnitId);
        if (live) {
          const blockedStay = collectDefer && endedOnStay && live.spent < movementAllowance(live);
          ops.applyFighterLoiterFuel(g, live.id, blockedStay);
          if (blockedStay && g.units.some(u => u.id === live.id)) deferredIds.push(live.id);
        }
      }
      }
    }
    ops.log(g, faction, 'system', 'lab.classicPass', {grade: policy.grade});
    return g;
  }

  function maybeOfferClassicResign(game: Game, computer: FactionId): Game {
    if (!shouldOfferClassicResign(game, computer)) return game;
    if (game.classicResignPending) return game;
    const g = clone(game);
    g.classicResignOffered = { ...g.classicResignOffered, [computer]: true };
    const humans = humanRecipients(g, computer);
    const human = humans[0];
    if (!human) return g;
    g.classicResignPending = { computer, human, round: g.round };
    for (const recipient of humans) {
      ops.log(g, recipient, 'system', 'resign.offered');
    }
    return g;
  }

  return { playAiOpponent, playAiOpponentSteps };
}