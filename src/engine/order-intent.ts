import type { Coord, Game, Unit } from './types.js';
import type { DosComputerGrade } from './ai/classic-grades.js';
import { classicEscortNavigationGoal } from './ai/classic-escort.js';
import { classicRoutePath } from './ai/classic-path.js';
import { isClassicDosPolicy, resolveAiPolicy } from './ai/policy.js';
import { classicComputerMoves, escortSquares, goHomeTarget, knowledgeRoutePath } from './game.js';
import { equal } from './world.js';

function chebyshev(a: Coord, b: Coord): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

function nearestFriendlyCityPosition(game: Game, owner: Unit['owner'], near: Coord): Coord | null {
  const homes = game.cities
    .filter(c => c.owner === owner)
    .sort(
      (a, b) =>
        chebyshev(a.position, near) - chebyshev(b.position, near) || a.id.localeCompare(b.id),
    );
  return homes[0]?.position ?? null;
}

/**
 * Map markers for standing orders (spectator overlay). `byComputer`: the
 * classic executor moves this unit (see `unitOrderPath`).
 */
export function unitOrderGoals(
  game: Game,
  unit: Unit,
  byComputer = classicComputerMoves(game, unit.owner),
): Coord[] {
  const order = unit.order;
  switch (order.kind) {
    case 'move-to':
      return [{ ...order.destination }];
    case 'patrol':
      return [{ ...order.from }, { ...order.to }];
    case 'go-direction':
      return [
        {
          x: unit.position.x + order.direction.x,
          y: unit.position.y + order.direction.y,
        },
      ];
    case 'go-home': {
      if (order.destination) return [{ ...order.destination }];
      const home = byComputer ? nearestFriendlyCityPosition(game, unit.owner, unit.position) : goHomeTarget(game, unit);
      return home ? [{ ...home }] : [];
    }
    case 'escort': {
      const target = game.units.find(t => t.id === order.targetId && t.owner === unit.owner && !t.aboard);
      if (!target) return [];
      const goals: Coord[] = [{ ...target.position }];
      const policy = resolveAiPolicy(game);
      if (byComputer && isClassicDosPolicy(policy)) {
        const nav = classicEscortNavigationGoal(game, unit, target, policy.grade);
        if (nav.goal && !equal(nav.goal, target.position)) goals.push({ ...nav.goal });
      }
      return goals;
    }
    default:
      return [];
  }
}

/**
 * Where a unit's route line goes. An escort's goal is the classic computer's
 * station (`grade`); a person's escort is handled by `unitOrderPath`.
 */
function unitPathDestination(game: Game, unit: Unit, grade: DosComputerGrade | null): Coord | null {
  const order = unit.order;
  switch (order.kind) {
    case 'move-to':
      return { ...order.destination };
    case 'go-home': {
      if (order.destination) return { ...order.destination };
      const home = grade !== null ? nearestFriendlyCityPosition(game, unit.owner, unit.position) : goHomeTarget(game, unit);
      return home ? { ...home } : null;
    }
    case 'patrol':
      return order.outbound ? { ...order.to } : { ...order.from };
    case 'escort': {
      const target = game.units.find(t => t.id === order.targetId && t.owner === unit.owner && !t.aboard);
      if (!target || grade === null) return null;
      return classicEscortNavigationGoal(game, unit, target, grade).goal;
    }
    default:
      return null;
  }
}

/**
 * A unit's route line, drawn by the rules that move it. A side the classic
 * executor moves (`byComputer`) follows `classicRouteStep`; any other side
 * follows `knowledgeRoutePath` on its remembered map, unexplored squares included.
 * A live match passes `false` for its seats: Red there is a person, though the
 * game is set up as against the computer.
 */
export function unitOrderPath(
  game: Game,
  unit: Unit,
  byComputer = classicComputerMoves(game, unit.owner),
): Coord[] | null {
  const policy = resolveAiPolicy(game);
  if (byComputer && isClassicDosPolicy(policy)) {
    const dest = unitPathDestination(game, unit, policy.grade);
    return dest ? classicRoutePath(game, unit, dest, policy.grade) : null;
  }
  const order = unit.order;
  // A seat the caller names as a person's, where the game is set up as against the computer.
  const byPerson = !byComputer && classicComputerMoves(game, unit.owner) ? true : undefined;
  if (order.kind === 'escort') {
    // The unit heads for the first square beside the target it can reach.
    const target = game.units.find(t => t.id === order.targetId && t.owner === unit.owner && !t.aboard);
    if (!target) return null;
    for (const square of escortSquares(game, unit, target)) {
      const path = knowledgeRoutePath(game, unit, square, byPerson);
      if (path) return path;
    }
    return null;
  }
  const dest = unitPathDestination(game, unit, null);
  return dest ? knowledgeRoutePath(game, unit, dest, byPerson) : null;
}