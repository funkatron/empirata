# Project specifics

This file holds what is particular to this project. `AGENTS.md` holds the practices that are the same in every project. Where the two differ, this file wins (Edward, 2026-12-31).

- **Purpose:** A browser-based, classic-rules strategy wargame based on the gameplay of *Empire: Wargame of the Century* (Interstel DOS version 2.05). *(found: `README.md`)*
- **Users:** Edward and a few friends who know the original Empire; they want a faithful game playable on an iPad. *(assumed default, Edward 2026-12-12)*
- **Stack and runtime targets:** TypeScript compiled with `tsc`, no UI framework, Node 24 (`>=24 <25`) for build, tests, and the local servers; runs in the browser. ESLint for linting, Node's built-in test runner for `tests/*.test.mjs`, Playwright for browser smoke checks. *(found: `package.json`, `.nvmrc`)*
- **Test environments:** GitHub Actions CI (`.github/workflows/verify.yml`) *(found)*. Manual targets: iPad Safari (primary) and desktop Chrome. *(assumed default, Edward 2026-12-12)*
- **Commands:** install `npm ci`; run `npm run dev`; multiplayer `MATCH_DEV=1 npm run match`; test `npm test` (builds first; engine coverage must stay at or above 85% lines and 80% branches); lint `npm run lint`; build `npm run build`. *(found: `package.json`, `README.md`)*
- **Supported locales:** English, and German as a preview translation that no fluent speaker has reviewed. Text lives in the catalogs in `src/i18n/`. Follow `docs/LOCALIZATION.md`. *(found: `docs/LOCALIZATION.md`, 2026-12-30)*
- **Branch and merge policy:** Never push to `main`. Feature branch, then a PR made with the GitHub connector, not `gh`: in Claude's cloud sessions `gh` adds a Claude footer to the description, also when it edits one; check GitHub CI and Copilot reviews; merge only when Edward asks. *(found: rules above)*

## Overrides

Empirata's own rules, kept word for word from this repository's `AGENTS.md` (2026-12-31; how to open a PR changed 2027-01-01, Edward), so that `AGENTS.md` can be the copy from `meadestreet/project-template`.

### Empirata rules

- Preserve Interstel 2.05 gameplay rules. Read the relevant rules and manual notes under `docs/` before changing engine behavior.
- Edit application source under `src/` and `public/`. Keep generated build changes out of source patches.
- Run `npm run build` with Node 24. Run `npm test` for engine changes and check relevant interactions in a browser for UI changes.
- Check GitHub CI and Copilot reviews before merging. Keep extended agent documentation under `agents/`.
- For ChatGPT/agent classic DOS parity work, use [`agents/classic-parity-chatgpt-pack.md`](classic-parity-chatgpt-pack.md) with [`docs/DOS_ALGORITHM_RULESET.md`](../docs/DOS_ALGORITHM_RULESET.md); one ALG per PR; prioritize classic DOS AI as the intended default.
- **Local terminal agent (traces):** use [`agents/local-agent-trace-workflow.md`](local-agent-trace-workflow.md) — static disasm + DOSBox log text on the private machine; cloud agents run `npm test` and browser UI checks. Do not expect meaningful in-game GUI testing over SSH.
- **Promote ALG rows to `[D]` only with binary or DOSBox evidence** (not manual + architecture alone). Private unpacked image SHA-256 `0a06eba8…`; never commit game bytes. Use `tools/disasm_alg_ai_002_3adc.py --report` or trace docs under `agents/` for open questions. Preserve modern AI as a selectable experimental difficulty, but freeze its strategic development. Keep shared engine rules and performance optimizations for both policies. Do not switch gameplay to an incomplete classic AI without a clearly marked staged implementation.
- For post-review continuation (architecture, doc drift, recommended sequence, semver iteration), use [`agents/extended-review-chatgpt-handoff.md`](extended-review-chatgpt-handoff.md). Iterate semantic version when coherent milestones ship; do not leave the product stuck on an outdated 0.x label.
- **Semver (0.x):** Bump the **patch** (e.g. 0.5.1 → 0.5.2) when shipped user-visible behavior or UI changes land—even small ones. Reserve **minor** bumps for broader feature themes. Keep `package.json`, `public/play/index.html` banner/title, the version in `public/index.html`, and README “Version” section in sync.
- Do not push commits straight to `main`. Use a feature branch and open a PR (with the GitHub connector, not `gh`; see Branch and merge policy above); merge only when asked.

### UI layout stability (product priority)

Empirata is a **tool**, not a marketing page. Users build muscle memory for control locations.

- **Toggling visibility must not reflow sibling UI.** Showing or hiding panels, rows, or controls must not move other controls vertically or horizontally.
- Prefer keeping layout slots reserved: `visibility: hidden` + `pointer-events: none` (and `inert` where appropriate), fixed-height regions, or opacity — not `display: none` / `[hidden]{display:none}` on blocks in the **persistent shell** (sidebar, topbar, map toolbar) unless the slot is explicitly reserved elsewhere.
- Exceptions: truly non-visual inputs (file pickers), ephemeral overlays (dialogs, toasts), and content that is intentionally collapsible **only** when the user expects layout change (document in PR).
- UI PRs that show/hide chrome require a **before/after screenshot** or short recording demonstrating stable positions of unchanged controls.

### Planning (OODA)

Before **non-simple** work (roadmap items, multi-file engine/UI changes, new tests/fixtures, DOS parity), sketch an **OODA** loop and record it under `agents/` when the task spans more than one PR or touches gameplay rules:

1. **Observe** — Facts only: current code paths, tests, roadmap/docs, CI status; cite files.
2. **Orient** — Constraints: Interstel 2.05 fidelity, fog/legal boundaries, frozen modern AI strategy, PR boundaries, explicit out-of-scope.
3. **Decide** — Scope, PR split, success criteria, risks.
4. **Act** — Ordered next steps (branches, tests to add, docs to update).

Simple tasks (typo, single-line fix, question-only) skip a written plan. Example: [`agents/p2-ooda-plan.md`](p2-ooda-plan.md).

Plans for non-simple work keep the OODA format above, and their **Act** steps meet the detail standard in `AGENTS.md`, Planning.

### Localization

- A message added, changed or removed must also reach the German review sheet: `tests/german-review.test.mjs` fails until it does. Run `node scripts/german-review.mjs`, make the listed changes in the sheet, then run it with `--write` (`docs/LOCALIZATION.md`, Review sheet).
