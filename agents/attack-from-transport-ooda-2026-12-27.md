# Armies attack from a transport (2026-12-27)

Decided by Edward, 2026-12-27: armies on both sides may attack enemies and cities directly from a transport.

## Observe

- `disembarkArmyRules` (`src/engine/game.ts`) refuses a landing square that holds an enemy ("Landing square occupied") or a foreign city ("Capture hostile cities manually after landing").
- The classic computer already picks that square. Its army type step runs for an army aboard; the executor calls `disembarkArmy` and swallows the refusal. In 150 rounds it lost 65 such steps on Archipelago seed 17, 34 on Archipelago 3, 21 on Continents 17.
- A city on a one-square island has no land beside it, so nobody can take it. Five of 100 standard Archipelago maps have a neutral one (seeds 3, 14, 31, 47, 78). The manual allows such cities (pp. 58, 63).
- DOS [D], `agents/alg-ai-001-army-reissue-trace-2026-11-26.md` section 4: the army type step `0x1F376` steps into an adjacent foreign city first (`12C2:115F`), then uses attack mask `0xC0` (army, fighter) on a transport glyph and `0xF0` on land. `12C2:099C` refuses a sea square to an army on a transport.
- The trace covers the computer. That a person's army may do the same is Edward's decision, supported by the one-square island rule.

## Orient

- Out of scope: ships attacked from a transport (stay refused), fighters attacking straight from a carrier, the modern computer's strategy.
- Combat, capture odds, fog and the RNG sequence of a single fight stay as they are.

## Decide

One PR, 0.13.31. A won fight puts the army ashore on the square it took. A captured city takes the army as its garrison. A lost army is gone; the transport and its other cargo are untouched. The attack spends the army's move, not the ship's.

## Act

1. `src/engine/game.ts`, `disembarkArmyRules`: when the square is land or a city and holds an enemy or a foreign city, `assaultFromTransport(g, army, city, enemy)` takes the army off the ship on the ship's own square, then calls `resolveCityAssault` or `resolveCombat` with `mutable=true`. Every refusal still comes before the first change.
2. `src/engine/ai/classic-army.ts`, `classicArmyAttackStep`: mask `0xC0` when the army stands on a transport.
3. `src/ui/inspector-panel.ts`, `attackTargets`: an army aboard a transport with a move left lists adjacent armies and fighters over land, and foreign cities. `src/ui/main.ts`: tapping one opens the Attack preview; `stepOrAttack` sends `disembarkArmy` for an army aboard (the live match protocol already has it).
4. Tests: `tests/attack-from-transport.test.mjs`, a panel test in `tests/ui-selection.test.mjs`, new golden values, and the 3-seed campaign comparison.

Done when: the tests pass, Archipelago seed 3's city `generated-33` can be captured from a transport, and the refused-landing count at cities is 0.
