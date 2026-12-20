# Trace: route lines against how units really move (2026-12-20)

Edward asked: in the observer, the computer's route lines use a person's route rules, not the rules the computer moves by. Should they be drawn with the computer's own rules?

## Observe

`unitOrderPath` (`src/engine/order-intent.ts`) draws every route line: the selected unit, the observer's "Show order destinations and routes", the order preview, and match sessions. Under the classic policy it calls `classicRoutePath` for **every** unit. That search (`chartSearch` with `dos = null`) uses `classicTilePassableChart`: charted squares only, no friendly stack, own cities, the unit's terrain, and a goal that must pass the same test.

The units do not move by that rule:

| Who | Moved by | Its search |
|---|---|---|
| A computer side (classic executor: `classicComputerTurn` in `game.ts`) | `classicRouteStep` | `chartSearch(…, 'unit-mask')`: the DOS mask on the chart glyph (`DS:0618`); uncharted squares pass; the goal is reached whatever it holds |
| A person (standing orders, `executeStandingOrders`) | `routeStep` in `game.ts` | The remembered map: unknown squares pass; avoids fresh enemies, friendly stacks and other cities. `knowledgeRoutePath` is its exact twin for drawing |

`classicRoutePath` matches neither.

## Measure

**Computer.** Small maps, continents and islands, seeds 7, 101 and 2024, classic grade 1, 150 rounds, sampled every 5 rounds. 363 units on Move To.

- The drawn line's first step matched the computer's step 356 times. It never differed.
- No line was drawn while the computer did move 7 times: 4 transports bound for uncharted water, 2 armies whose route crossed uncharted squares, and 1 army whose goal held a friendly unit.
- Where a line was drawn, walking the computer's steps gave the same route 355 of 356 times. The one other differed only in a tie.

**Person.** Campaign, continents seed 7, small map, a Blue army on its city, every land goal within 8 squares:

- Charted goals: 6, and all 6 get a line.
- Goals in the fog: 67, and **none** gets a line. `routeStep` (the person's real mover) reaches all 67.

The same 363 computer units, routed by a person's rules, gave the same route as `classicRoutePath` 355 times. Most person orders on charted ground already look right; any order into the fog does not.

## Orient

- For the computer, the gap is small (about 2%), but the line is missing exactly when a unit explores.
- For a person, the gap is large: every Move To into unexplored ground has no line, in every classic game. That is the default mode.

## Decide (Edward)

- (a) Draw each unit with the rules that move it: the computer's own search for a side the classic executor moves, and `knowledgeRoutePath` for a person (as the modern policy already does). Then `classicRoutePath`'s rule and `classicTilePassableChart` have no caller and go.
- (b) Computer only: fix the observer's lines, and leave a person's lines as they are.
- (c) Record the findings, no change.
