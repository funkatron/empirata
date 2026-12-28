# Manual-to-code findings and verification queue

Comparison baseline: main/deployed `731f043`; strategy PR #19 remains separate.
No engine fixes are included in this research change. Severity describes gameplay
impact, not certainty of DOS implementation. Scan references use printed pages;
see the source record for PDF mapping and hash.

## Detection follow-up

A separate implementation PR addresses MF-01 and MF-12: city observers detect
adjacent submarines, while submarine-only coverage cannot detect armies or
fighters. Terrain visibility is kept separate. Per-update coverage sets serve
both fresh detection and stale-report invalidation without rescanning observers
for each contact. This is not a claim of a measured overall performance gain.

The new regression file `tests/manual-detection.test.mjs` covers all 64 unit-type
observer/target pairs, city range and save/reload, stale reports after detector
loss, and hidden submarine movement equivalence. Three tests failed against
`7922f54` before the implementation. The historical findings table below records
the pre-fix baseline; other findings remain open.

## Findings with direct implementation evidence

| ID / priority | Manual evidence | Code evidence and consequence | Concrete verification task |
| --- | --- | --- | --- |
| MF-01 / High | Scan p. 22 explicitly says cities can detect submarines | `knowledge.ts:detectedBy` accepts only cruiser/destroyer observers; a city alone cannot detect an adjacent submarine | Bare coastal city plus adjacent submarine must create fresh sighting; repeat outside range and with hidden-world variations |
| MF-02 / High | Scan p. 24 gives transport attack/defense 1/2, submarine defense 1/2, carrier attack 1/2; army defense 1/2 under bombardment | `combat.ts:resolveCombat` weights faction efficiencies but omits unit factors; default equal efficiencies make every pair allocate hits equally | Validate factor placement with DOS fixtures, then test probability ratios and fixed hit-sequence consequences; do not claim the manual specifies hit ordering |
| MF-03 / High | Scan pp. 26–27: damage cargo/repair rules; text p. 22: surplus transport cargo is lost on the next attempted move unless unloaded first | `game.ts:moveUnit` rejects overloaded transport movement instead of destroying surplus cargo; `adjudication.ts` handles carrier surplus immediately | Construct damaged overloaded transport, unload-before-moving and move-with-surplus cases; verify survivor selection against DOS rather than guessing |
| MF-04 / High | Scan p. 48: sentry wakes when an enemy moves adjacent | `setOrder` accepts sentry; inspected turn/knowledge paths have no adjacency wake transition | Sentry army and ship must wake on eligible contact, including the opponent's turn; test submarine detectability before deciding what counts as contact |
| MF-05 / High | Scan p. 46: fighter patrol begins at city/carrier, limits 10/6, carrier-relative endpoint | `setOrder` validates endpoints but not fighter basing/range; execution stores fixed world endpoints | Reject airborne-origin/overrange patrols; move a carrier and verify relative geometry plus fuel-safe return |
| MF-06 / Medium | Text p. 39: Escort Ship applies to ships and follows within two spaces behind | `setOrder` allows any friendly active unit types; execution aims for an adjacent station without behind geometry | Reject army/fighter escort orders; compare following distance and speed mismatch using DOS; keep modern AI tactical escorts distinct |
| MF-07 / High | Text p. 41: Go Home applies to fighters/ships, considers friendly carriers and fuel range | `setOrder` requires a friendly city, not a carrier; execution searches cities only, including for armies | Carrier-only reachable home, unreachable city, moving carrier, lost base; verify safe behavior and target choice |
| MF-08 / High | Scan p. 48: airborne fighters cannot be put on sentry | `setOrder` accepts sentry without checking airborne fighter state | Refuse sentry in flight, permit at friendly city/on carrier; verify fuel handling across idle turns |
| MF-09 / Medium | Scan p. 49: all city production stops under unit saturation | `beginTurn` has no population threshold | Recover original global capacity and release behavior before implementing; do not invent upkeep or a strategic reserve ceiling |
| MF-10 / Medium | Text pp. 40–41: city-to-city Flight Paths and Go Random exist | `UnitOrder`/game command paths lack these facilities | Separate city routing metadata from unit orders; prohibit random movement for fighters; replay deterministic paths |
| MF-11 / Medium | Text pp. 45–46: fighter Move To cannot exceed remaining fuel | `setOrder` checks playable destination, not fighter fuel distance | Reject out-of-fuel destinations; distinguish distance check from executable path/obstacle semantics |
| MF-12 / High | Scan p. 26/Table III: submarines cannot detect armies or adjacent fighters | `updateKnowledge` builds one shared visible region and returns all non-submarine targets as detectable; observer restrictions are not represented | Isolate submarine-only observer versus army/fighter; then add valid observer and compare; avoid hiding terrain merely because unit detection is restricted |

## Confirmed rules worth preserving

| Evidence | Rule and strategic consequence | Existing implementation anchor |
| --- | --- | --- |
| Scan pp. 26–27 | Only city/cargo stacks are exceptions; captured-city occupants are destroyed; successful army becomes garrison | `adjudicateCityCapture`; cargo-combat tests |
| Scan p. 26 | City occupants do not increase city defense | Capture odds do not inspect stationed army count; retain this separation |
| Scan p. 27 | Port repair restores one damage point per turn; docking unloads cargo | DOS: +1 remaining HP on movement-phase dock/stay (`dir=-1`) at friendly city, then clears moves (ALG-013). Empirata repairs in `beginTurn` instead — same rate, different schedule |
| Scan p. 26 | Ships at least half damaged move one square per turn | `movementAllowance`; odd-HP boundaries need historical examples |
| Scan p. 49 | Switching production discards incomplete unit; first/repeat production differ | `selectProduction`, `requiredProductionTurns`; factory-history semantics across switches remain a DOS question |
| Scan pp. 22–24, 49 | Eight-unit constants and 50% production table agree with existing transcription | `STATS`, manual-unit-roster test; no blanket verification of all rules |
| Text p. 19 | Stale sightings are last-known information, not current enemy positions | `knowledge.ts`; hidden-world equivalence tests |
| Text pp. 43–44 | Fighter photo-recon retains production snapshot; Load Ship and Unload Ship have distinct activation behavior | `updateKnowledge`, `fillShip`, `unloadShip`; detailed timing still provisional |

## Algorithms the manual does not settle

See also the binary extraction log in [DOS_ALGORITHM_RULESET.md](../DOS_ALGORITHM_RULESET.md).

- Combat HP exchange is `rand()%200` vs `(atk_eff - def_eff + 100)` with per-type
  damage table `[1,1,1,1,3,2,1,3]` and efficiency halves — ALG-002. The `%2` loop is
  animation only (ALG-002b). Empirata’s weighted resolver still differs.
- City conquest: `combat_eff >= rand()%100` (ALG-004); default 50% ≈ half.
- Overload survivors: high→low unit index, first `capacity` live (ALG-011).
- Global unit cap **1000**; embarked units consume slots (ALG-007).
- Production tables + `(50*base)/efficiency` — ALG-006 (cruiser first **36**).
- Detection 8×8 + city type `-1` bypass + Chebyshev-1 wake — ALG-012.
- Turn order prod→move→end; dock repair +1 on stay — ALG-013.
- Computer AI gates on `ES:63C0==0`: direction/order tick `0x3BFC`, end-turn production chooser `0x3490` — ALG-AI-001…002.
- Setup grades: human (`63C0=1`) vs computer `840∈{1,2}`; grade 2 fills `62E8[0…11]` (includes `62F0`) — ALG-AI-003.
- Pathing: order-driven `1A9E:014A` with budget `min(125, 2*dist+25)` over 34-byte terrain/ownership passability masks; Move-To often falls back to Random — ALG-AI-001.
- Computer resign when sole human, two sides left, turn>100, cities < total/4 — ALG-AI-004.
- Captured-factory UI timing remains a separate concern.

## Adversarial testing and wargaming questions

This is a separate analytical lens from source extraction, not a completed
independent expert review. The roadmap's independent review remains open.

1. A city sentry is blind to a submarine under current detection. Fixing wake-up
   alone would retain the strategic defect. Test detection and activation together.
2. Extra troops inside a city do not improve defense and can all perish at once.
   Evaluate nearby interception positions before treating reserved guards as proof
   of safety; keep the owner's defense requirement while measuring placement.
3. A convoy whose escorts are faster can split. A hold/escort policy can also
   clog the only port exit. Verify viable loading, departure and reinforcement.
4. A fighter with a moving carrier target may have enough fuel initially and
   still crash. Patrol geometry, basing and fuel must be tested together.
5. An unopposed neutral landing can consume all its armies through unsuccessful
   assaults or successful garrisons. More discovered cities then require resupply.
6. A port beside an enclosed lake can produce trapped ships. The manual's world
   validator forbids such cities ("Cities cannot be by lakes", World Building).
   **Done (v0.13.17):** neither generator places a city beside an enclosed lake
   (`lakesideTest` in `mapgen.ts`, `tests/lakeside-cities.test.mjs`). Before, over
   100 seeds per setting, 205 cities in 91 of 2,700 maps were beside a lake, mostly
   on Ellipse Islands maps; none was a home city.
   **Split seas, done for Organic maps (v0.13.18):** land that reaches the map
   edge can divide the sea into separate seas, since the outer frame cannot be
   sailed, and a port on a smaller sea has ships that cannot reach the main one.
   Organic maps now turn the row beside the frame into sea where that has
   happened (`joinSeasAtEdge`). Over 60 seeds per setting, cut-off ports went from
   254 to 0 (Islands, Standard) and 111 to 0 (Continents, Standard).
   **Ellipse maps, retired from play (v0.13.19):** they keep split seas (497
   of 3,839 ports on Islands, Standard), so no game is started on one any
   more (`agents/retire-ellipse-ooda-plan.md`). The generator stays in the
   engine for older tests until those move to Organic.
7. Combat factor omissions change fleet economics: judging submarine/carrier
   value from current campaigns can reward strategies against incorrect odds.
   Establish rule behavior before promoting those units based on self-play results.

## Status (2026-12-20)

The table above records the state at `731f043` (2026-10-30). Since then:

| Finding | Status | Where |
| --- | --- | --- |
| MF-01, MF-12 detection | Closed | Detection follow-up above; `tests/manual-detection.test.mjs` |
| MF-02 combat factors | Closed | ALG-002 per-hit thresholds with the integer half-factors, `combatHitThreshold` in `combat.ts` |
| MF-03 cargo overload | Closed | ALG-011: surplus cargo is destroyed, highest unit index first, instead of blocking the move (`cargo-overload.ts`) |
| MF-04, MF-08 sentry | Closed | Sentry follow-up below |
| MF-05 fighter patrol | Done (v0.13.11) | Basing, range and fuel are checked when the order is given. Since v0.13.11 a carrier patrol launches, keeps its route relative to the carrier, lands back aboard, and ends if the carrier is lost. `tests/fighter-order-validation.test.mjs` |
| MF-06 escort | Done | Only a ship can escort, and only another friendly ship (v0.13.8; DOS `E` key [D]). An escort keeps station one or two squares behind the escorted ship's course (v0.13.10, manual text; the DOS order 8 handler `0x4086` is the repair routine and its effect on a player's escort is unconfirmed). Speed mismatch needs no rule: manual p. 39 has each ship keep its own speed, so a leading destroyer leaves a slower follower behind, which Empirata already does. `tests/home-escort.test.mjs` |
| MF-07 Go Home | Done (v0.13.9) | DOS Go Home is the routine at `0x11FBE` (order writer call `0x121E4`); Empirata now follows it: armies refused, fighters to the nearest own city or carrier within full fuel, ships to the nearest reachable own port |
| MF-09 unit cap | Closed | ALG-007: production stops at 1000 units, cargo included (`DOS_UNIT_SLOT_LIMIT`) |
| MF-10 Flight Paths, Go Random | Done | City flight paths exist (`setFlightPath`; idle fighters in the city get Move To at turn start; at most 20 squares; dropped when a city is lost). They are set from the city panel and drawn on the map with an arrowhead (v0.13.13). A player's fighter cannot take Go Random (manual p. 41: "lest it run out of fuel"); the computer's fighter orders are unchanged. Since v0.13.14 armies and ships can Go Random from the Selection panel: they wake beside an enemy unit or a city that is not theirs, never step onto an enemy, and an army may board an own transport with room. `tests/go-random.test.mjs` `tests/flight-paths.test.mjs` |
| MF-11 fighter Move To fuel | Closed | Fighter order-assignment follow-up below |
| MF-17 Cities alone, lands without a port | Done (v0.13.43, v0.13.44) | Manual p. 58 rule 3 (marked REQUIRED) and p. 63: a city needs another city on its land unless it is a one-square island, and each land with cities needs a port. Where a new Organic map breaks this, neutral cities move (`validateCities` in `mapgen.ts`). The original also moved or removed cities (p. 62); how it chose is not described and was not traced. `agents/required-map-rules-ooda-plan.md`, `tests/mapgen.test.mjs`, `tests/map-size.test.mjs` |
| MF-16 Boarding, chasing a carrier, surplus armies, Unload | Done (v0.13.33) | Move To takes an army aboard a transport (pp. 42, 44); a fighter on Move To a carrier follows it (p. 45); an army stepping beside a transport a person set to load boards at once (p. 44); a hit transport keeps surplus armies until it moves (p. 22; the DOS scan `0x18E40` is in the step routine), a carrier loses fighters at once (p. 23), which corrects MF-03; Unload puts the units aboard in the queue for orders (p. 52). `tests/boarding-by-the-manual.test.mjs` |
| MF-15 Waking on Move To and Go Direction | Done (v0.13.32) | Manual pp. 25-26, 40, 45. A person's unit stops beside an enemy unit in sight or a city that is not its own, keeps its order, and carries on when told to or at the end of the turn. A fighter on Go Direction also stops with half its fuel ("ten spaces out", p. 40). Go Home and Escort are not covered: the manual names no wake for them. Patrol and Go Random keep their own wake, which ends the order. `contactWatch`, `tests/contact-stop.test.mjs` |
| MF-14 Attack from a transport | Done (v0.13.31) | An army aboard attacks an adjacent army or fighter on land, or a foreign city. DOS `0x1F376`: adjacent foreign city first, then mask `0xC0` on a transport glyph. The manual (pp. 58, 63) allows cities on one-square islands, which can only be taken this way. `agents/attack-from-transport-ooda-2026-12-27.md`, `tests/attack-from-transport.test.mjs` |
| MF-13 Entering an own port | Done (v0.13.30) | Any number of units may be in a city (scan p. 26; DOS `12C2:099C`: an own city is a legal move). A docked transport or carrier no longer refuses or takes aboard a unit entering the port, and a carrier can launch into an own city that holds units. Found in the 2026-12-27 manual pass. `tests/own-port-entry.test.mjs` |

## Follow-up order

- [x] Implement city/submarine and observer-specific detection with regressions in a separate PR; deployment tracked separately.
- [x] Verify combat factor application against executable evidence (ALG-002).
- [x] Fix sentry activation and fighter standing-order validation (order assignment; carrier-relative patrols remain under MF-05).
- [x] Resolve cargo-overload and home/escort command discrepancies. Cargo overload is done (ALG-011) and escort is limited to ships (v0.13.8); Go Home follows DOS (v0.13.9); escort follows behind (v0.13.10); speed mismatch needs no rule (manual p. 39).
- [ ] Expand campaign evaluation to original-like city density plus unusual maps.
- [ ] Add fuel-safe fighter strategy and coordinated convoy scheduling.
- [ ] Complete remaining visual pages and independent testing/wargaming review.

Tests should fail for the documented behavior before a fix, preserve replay and
private intelligence, and test boundary/interacting rules rather than just copy
constants. No full historical-conformance claim is warranted by the current suite.

## Sentry follow-up

A PR stacked on the detection fix addresses MF-04 and MF-08. After authoritative
knowledge updates, unembarked sentries with a fresh adjacent faction-known enemy
contact clear sentry and emit a private activation event. Repeated updates do not
repeat the event. Activation preserves position, spent movement and RNG state;
it never initiates combat. Embarked troops and Load Ship orders remain separate.

This uses shared faction intelligence: a nearby contact detected by another
capable friendly observer can wake a sentry. Exact DOS scheduling/activation
ordering still needs runtime comparison. Stale reports never trigger activation.

Airborne fighters cannot receive sentry orders; save import enforces the same
friendly-city/carrier requirement. Regression coverage includes opposing-turn
movement, hidden submarines, distant contacts, cargo, loading, replay and based
versus airborne fighters. Full fighter patrol validation and temporary standing
order interruption remain subsequent work.

## Fighter order-assignment follow-up

A subsequent PR adds command-time checks for MF-05 and MF-11: fighter patrols
must begin at an owned city or aboard a friendly carrier, with respective limits
of ten and six squares. Distance uses the eight-direction grid metric. Assignment
requires fuel for both patrol legs; Move To requires fuel for its outbound leg.
Failed assignments preserve the source state through the existing immutable API.

This is partial order validation. Existing save import still validates structural
patrol fields rather than reconstructing assignment-time basing/fuel. An airborne
fighter executing an already assigned route is valid, so import must not simply
require every patrolling fighter to be currently at a base. Carrier-relative
endpoint metadata, automatic launch/return cycles, moving-base fuel reassessment
and loss-of-base behavior remain required before MF-05 can be closed. No AI
fighter production policy is introduced by these assignment checks.
