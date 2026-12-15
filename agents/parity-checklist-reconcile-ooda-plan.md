# Classic DOS parity checklist reconcile (2026-12-15)

## Observe

- `agents/classic-parity-chatgpt-pack.md` §5 had 30 open boxes, written before the Q3–Q70 work.
- `docs/DOS_ALGORITHM_RULESET.md` §2 and §3 record ALG-002, 006, 007, 009, 011, 012, 013 and ALG-AI-001…004 as implemented, several with [D] evidence, and Q-01…Q-11 as resolved.
- Each box was checked against `src/engine/` and `tests/alg-*.test.mjs` on `main` at v0.12.3 (`8f2c763`).

## Orient

- No engine change: ticking a box needs a named function and a test, not the ruleset's word alone.
- Items that need DOSBox or binary evidence stay open; cloud agents cannot produce it (`agents/local-agent-trace-workflow.md`).
- The checklist's "army first 5@50" contradicts the recovered table (first 6, repeat 5); the code follows the binary.
- §8 "default gameplay still uses modern" was superseded by the 2026-11-12 direction.

## Decide

- One docs-and-tests PR, no version bump (no user-visible change).
- Tick each covered box with its code and test; record the typo and the superseded criteria.
- The one real gap: `shouldOfferClassicResign` had no test for round 100 (only 50 and 101), for a non-classic policy, for two humans, or for three living sides. Add those four tests.
- List the evidence-only items in a new §5a.

## Act

1. `tests/alg-ai-004-resign.test.mjs`: four tests. Done when: they pass, and disabling the round, one-human or two-sides guard in `dist/engine/ai/classic-resign.js` makes the matching test fail. The policy guard is also enforced by `humanFactionCount` (a non-classic game counts every player as human), so removing it alone changes no outcome.
2. `agents/classic-parity-chatgpt-pack.md`: tick with evidence, add §5a, mark §8 superseded.
3. After the roadmap refresh (#384) merges, update ROADMAP open item 1 to point at §5a.
4. `npm run lint`, `npm test`.
