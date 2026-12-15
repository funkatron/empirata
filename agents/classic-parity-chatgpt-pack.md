# ChatGPT classic-parity implementation pack

Use this when asking ChatGPT (or another coding agent) to port Interstel DOS 2.05C behavior into Empirata. It is a **work brief**, not a substitute for the evidence docs.

## 1. Source of truth (read in this order)

1. [`docs/DOS_ALGORITHM_RULESET.md`](../docs/DOS_ALGORITHM_RULESET.md) — executable formulas, ALG ids, Empirata parity column  
2. [`docs/manual/findings.md`](../docs/manual/findings.md) — short recovered facts + open gaps  
3. [`docs/Empirata_Classic_Rules_Specification_v0.1.md`](../docs/Empirata_Classic_Rules_Specification_v0.1.md) — product intent; **do not override** ALG-* with stale IMP-092 “unverified” AI notes  
4. [`AGENTS.md`](../AGENTS.md) — no engine change without reading rules; feature branch + PR  

Never invent DOS behavior. If an ALG marks something **[?]**, stop and ask — do not guess.

## 2. Hard constraints

- **One ALG (or one ALG-AI) per PR.** Do not mix combat, production, and AI in one change.  
- **Do not replace** the modern/experimental AI in `src/engine/game.ts` (`playRedOpponent`, recon/landing planners). Classic policy goes behind an explicit mode (e.g. `aiPolicy: 'modern' | 'classic-dos'`) or a new module that modern mode never calls.  
- Classic AI may use **only** `getPlayerView` / faction knowledge — same legal actions as a human (IMP-073 / IMP-091).  
- Prefer **behavior tests** over brittle internal structure asserts.  
- `npm test` (and `npm run build` with Node 24) before commit. Feature branch + PR; no direct `main` push.  
- Do not commit private `EMPIRE.EXE` / unpacked images / manual PDF.

## 3. Copy-paste master prompt

```text
You are implementing Empirata classic Interstel 2.05C parity.

Read first:
- docs/DOS_ALGORITHM_RULESET.md (authoritative algorithms)
- agents/classic-parity-chatgpt-pack.md (this pack)
- the Empirata source files named in the task

Task for THIS session only:
- Implement <ALG-XXX or ALG-AI-XXX> exactly as documented.
- Do not change unrelated ALGs or the modern AI path.
- Add/adjust tests that lock the documented behavior.
- Summarize: files changed, formula implemented, tests run, any remaining [?].

Repo rules: feature branch, no secrets/binaries, Node 24 build, npm test.
If the docs are ambiguous, ask — do not invent DOS rules.
```

Fill `<ALG-XXX>` from the checklist below.

## 4. Recommended work order

Do **engine rules** before **classic AI**. AI that calls wrong combat/production will look “broken” even if policy is right.

| Wave | IDs | Goal |
|---|---|---|
| A — correctness | ALG-006, ALG-002, ALG-011, ALG-007 | Production efficiency + cruiser 36; combat `%200` + half-factors; overload destroy survivors; unit cap 1000 |
| B — timing / knowledge | ALG-013, ALG-012, ALG-009 | Dock repair during move/stay; wake set + sub matrix; capture production clear fixture |
| C — classic AI scaffold | ALG-AI-003 | `aiPolicy` / computer grade (`840`∈{1,2}) fields; wire as a staged classic-default migration without silently activating incomplete behavior |
| D — classic AI behavior | ALG-AI-002, ALG-AI-001, ALG-AI-004 | Production chooser; order/direction tick + passability; resign offer |
| E — polish | ALG-001 seed schedule, ALG-010 edges | Only if claiming bit-identical campaigns |

## 5. Per-ALG checklist (paste under the master prompt)

**Reconciled 2026-12-15** against `main` at v0.12.3 (`8f2c763`). A ticked box names the code and the test that cover it; `docs/DOS_ALGORITHM_RULESET.md` §2 holds the evidence grade of each ALG. Items that still need DOSBox or binary evidence are listed in §5a.

### Wave A

**ALG-006 — production times**
- [x] `requiredProductionTurns` uses first/repeat tables from ALG-006 (cruiser first **36**) — `src/engine/units.ts`; `tests/alg-006-production.test.mjs`
- [x] `turns = (50 * base) / efficiency` with efficiency 0 → 999 (or documented reject) — 0 → 999, non-integers and out-of-range throw `RangeError`
- [x] Default efficiency 50 leaves times unchanged
- [x] Tests: army repeat 5@50 (the binary's army **first** is 6; "first 5" was a typo here), cruiser first 36@50, cruiser 18@100, army 10@25

**ALG-002 — unit combat**
- [x] Hit loop uses `rand15 % 200` vs `atk_eff + def_eff` (and half-factor SARs) — `combatHitThreshold` in `src/engine/combat.ts`; `tests/alg-002-combat.test.mjs`
- [x] Damage from hit table `[1,1,1,1,3,2,1,3]` by type index — `STATS[*].hitDamage`; `tests/manual-unit-roster.test.mjs`
- [x] Ships use remaining HP; army/fighter treated as 1 HP per ALG-002
- [x] Do not change animation-only `%2` path (ALG-002b) — presentation only, not implemented
- [x] Tests: seed-fixed exchanges vs documented outcomes where possible — seeded army duel; no live DOSBox fight is logged (§5a)

**ALG-011 — overload**
- [x] Surplus cargo destroyed; survivors = first `capacity` live units scanning **high→low** index — `src/engine/cargo-overload.ts` (v0.7.37)
- [x] Tests: overload then assert surviving ids — `tests/alg-011-overload.test.mjs`

**ALG-007 — unit cap**
- [x] Global live+embarked slots capped at **1000**; production halt / message path as documented — `DOS_UNIT_SLOT_LIMIT`
- [x] Test: near-cap placement failure — `tests/alg-007-unit-cap.test.mjs` (1000 halts, 999 completes)

### Wave B

**ALG-013 — dock / turn order**
- [x] Ship +1 HP when activated and stay/dock on friendly city (not a separate begin-turn mass repair unless behind compatibility flag) — `stayUnit`, `dockShip`, end-of-phase repair (v0.7.42); `tests/alg-013-docking.test.mjs`
- [x] Document Empirata schedule choice if intentionally keeping begin-turn repair — no begin-turn repair loop remains (ruleset §2, ALG-013)

**ALG-012 — detection / wake**
- [x] Matrix + city observer type `-1` bypass; wake orders sentry **and** patrol/wait if claiming DOS wake parity — `src/engine/knowledge.ts`; `tests/alg-012-detection.test.mjs`, `tests/alg-012-wake-standing.test.mjs` (sentry, patrol, skip)

**ALG-009 — capture reset**
- [x] Captured city production cleared to unset; fixture for post-capture assign — `tests/adjudication.test.mjs` (A-001), `tests/ai-post-capture-production.test.mjs`

### Wave C–D (classic AI)

**Scaffold**
- [x] New module preferred: e.g. `src/engine/classic-ai.ts` (name flexible) — `src/engine/ai/classic-*.ts`, `classic-executor.ts`
- [x] `aiPolicy: 'modern' | 'classic-dos'` (or equivalent); intended default **classic-dos** once implemented and verified; until then explicitly label the incomplete classic implementation — `src/engine/ai/policy.ts`; new campaigns use Classic DOS (ROADMAP); `tests/ai-policy-save.test.mjs`
- [x] Computer grade 1 vs 2 maps to ALG-AI-003 mask / production gates (`62E8`/`62FA` behavior) — `classic-grades.ts`; `tests/alg-ai-003-grades.test.mjs`
- [x] `playRedOpponent` (modern) unchanged when policy is modern — modern executor and its regression suites kept; strategy frozen

**ALG-AI-002 — production**
- [x] End of computer turn (or documented Empirata phase stand-in): assign city production from inventory/coast/threat heuristics — `classic-production.ts` (staged partial, ruleset §2)
- [x] No human production prompt for computer cities — the awaiting list comes from the player's own view (`view.ownCities` in `src/ui/main.ts`)
- [x] Tests: fixed view → expected production kind for 2–3 scenarios (early game army/transport; sea-city ship mix) — `tests/alg-ai-002-*.test.mjs`

**ALG-AI-001 — moves**
- [x] Only legal moves via existing `moveUnit` / `setOrder` — `classic-executor.ts`
- [x] Half-HP ships seek repair; Random `rand%16` rotate; pathing uses passability masks (boolean `mask[glyph]`) — `classic-order-tick.ts` (`0x3D10`), `classic-move.ts`, `classic-passability.ts`; `tests/alg-ai-001-ship-repair.test.mjs`, `tests/alg-ai-001-random.test.mjs`
- [x] Do not require bit-identical path trees in v1; lock **policy gates** with tests first — `tests/alg-ai-001-*.test.mjs` (28 files)

**ALG-AI-004 — resign**
- [x] Offer only when: computer, one human, two sides left, turn > 100, cities < total/4, not already offered — `shouldOfferClassicResign` in `classic-resign.ts`
- [x] Test: threshold matrix true/false cases — `tests/alg-ai-004-resign.test.mjs`; round 100 vs 101, policy, one human and two sides added 2026-12-15

### 5a. Still open (needs evidence, not code)

From `docs/DOS_ALGORITHM_RULESET.md` §2; each needs DOSBox or binary evidence from the local trace workflow (`agents/local-agent-trace-workflow.md`) before any engine change:

- ALG-001: startup seed and draw schedule against a trace.
- ALG-002: a logged live DOSBox fight.
- ALG-003: table-level damage verification.
- ALG-004: the city assault grade factor is not applied.
- ALG-008: production phase timing against a trace.
- ALG-AI-001 and ALG-AI-002: staged partial; later slices follow the Q-series plans in `agents/`.

## 6. Fixture stubs (implement as real tests)

Put under `test/` using existing patterns (`*.test.mjs`). Keep seeds and expected values explicit.

```js
// Pseudocode stubs — adapt to Empirata’s test harness.

test('ALG-006 cruiser first at 50% is 36 turns', () => {
  // assert requiredProductionTurns('cruiser', true, 50) === 36
});

test('ALG-006 scales with efficiency', () => {
  // assert requiredProductionTurns('army', true, 100) === 3  // or ceil/floor per ALG-006 idiv
  // assert requiredProductionTurns('army', true, 25) === 10
});

test('ALG-011 overload keeps highest-index survivors up to capacity', () => {
  // build transport at cap+2 cargo; trigger overload; expect survivor ids
});

test('ALG-AI-004 resign predicates', () => {
  // table-driven: {humans:1, sides:2, turn:101, cityShare:0.2, offered:false} => offers
  // turn 100 => no; cityShare 0.25 => no; already offered => no
});

test('classic-dos AI does not run when aiPolicy is modern', () => {
  // spy/module boundary: modern path still playRedOpponent heuristics
});
```

Optional later: DOSBox seed→action traces as JSON fixtures (no binaries in repo).

## 7. Empirata file map

| Area | Start here |
|---|---|
| RNG | `src/engine/rng.ts` |
| Combat / assault | `src/engine/combat.ts`, callers in `game.ts` |
| Production turns | `src/engine/units.ts` (`requiredProductionTurns`), `selectProduction` / `beginTurn` in `game.ts` |
| Knowledge / detection | `src/engine/knowledge.ts` |
| Movement / cargo / fuel | `moveUnit` and helpers in `game.ts` |
| Modern AI (do not clobber) | `playRedOpponent`, `planAiReconLandingSquare`, related helpers in `game.ts` |
| Classic AI (new) | prefer new `src/engine/classic-ai.ts` + thin hook from turn advance |
| Scenarios | `src/engine/scenario.ts`, `advanceLabRound` |

## 8. Done criteria for a classic-AI PR

- [x] ~~Default gameplay still uses **modern** AI~~ — superseded 2026-11-12: new campaigns default to Classic DOS (ROADMAP, Primary AI direction)  
- [x] ~~Modern mode remains selectable as an experimental difficulty~~ — superseded: the Game menu no longer offers Modern; saves that use it keep it  
- [ ] ALG doc parity row updated if behavior landed  
- [ ] Tests cover the ALG acceptance bullets  
- [ ] PR description cites ALG ids and what was **not** attempted  

## 9. What not to ask ChatGPT in one shot

- “Replace Empirata AI with full DOS AI and fix all combat/production”  
- “Match DOS pathfinding byte-for-byte” without fixtures  
- “Implement Standard/Expert by name” without mapping to `840` grades in ALG-AI-003  

Use waves A→D instead.
