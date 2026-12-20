# Escort: ships only (MF-06): OODA plan (2026-12-20)

Edward chose this from the open manual findings on 2026-12-20.

## Observe

- `src/engine/game.ts` `setOrder`, Escort branch: any active friendly unit may escort any other active friendly unit that is not aboard. Armies and fighters can escort, and can be escorted.
- `src/ui/pick-dim.ts` `escortCandidates`: every other own unit not aboard. The Escort button in Selection (`src/ui/inspector-panel.ts`) is enabled for every unit.
- `src/engine/save.ts`: rejects escort orders whose target is missing, itself, an enemy or aboard. Unit kinds are not checked.
- Evidence:
  - The DOS binary: the player's `E` key (`0x11D8E`) accepts only a target whose glyph class is a ship and whose owner is the current player [D]. Source: `agents/alg-ai-001-human-order-display-trace-2026-11-26.md` §2.
  - The manual (text p. 39): Escort Ship applies to ships, and follows within two squares behind.
- The computer player gives Escort only ship to ship. Its escorts are destroyers, submarines and cruisers (`CLASSIC_ESCORT_CANDIDATES`), and its targets are transports, battleships and carriers. Restricting the order does not change how it plays.
- `docs/manual/findings.md` was written against `731f043` (2026-10-30). Since then, MF-01/12, MF-02, MF-03, MF-04/08, MF-09 and MF-11 were fixed.

## Orient

- The target rule is binary evidence. The escorter rule comes from the manual and fits the key's name ("Escort Ship"); the binary trace does not show which units the key is offered to.
- Following "two squares behind" and speed-mismatch behaviour are out of scope. They need runtime DOS evidence.
- Saves made before this change may hold an army or fighter escort order. Loading them must not fail.

## Decide

1. `src/engine/units.ts`: export `isShip(kind)`, true for every sea unit.
2. `setOrder` Escort: throw `Only a ship can escort.` when the unit is not a ship, and `Escort requires another friendly ship.` when the target is not an active friendly ship.
3. `importSave`: keep rejecting a malformed relationship (missing, self, enemy, aboard). Clear a well-formed escort that involves a non-ship to `none`, so old saves load.
4. `escortCandidates`: return only other own ships that are not aboard, and nothing when the selected unit is not a ship. The engine-agreement test keeps the picker and `setOrder` in step.
5. Selection: the Escort button is disabled for armies and fighters. Its accessible name says why: new key `order.escortShipsOnly` ("Escort (ships only)"), in English and German, and added to the German review sheet.
6. Tests: the escort tests use ships; new cases for an army escorter, a ship escorting an army, and loading an old army escort.
7. Docs: mark the fixed findings closed in `docs/manual/findings.md` and MF-06 partly closed (follow geometry still open). README version 0.13.8.

## Act

Checks: `npm test`, `npm run lint`, `node scripts/german-review.mjs`, all smokes in en and de. Also, in the browser, Escort is disabled with its reason for an army and works for a destroyer next to a transport.
