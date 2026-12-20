# Empirata

- Preserve Interstel 2.05 gameplay rules. Read the relevant rules and manual notes under `docs/` before changing engine behavior.
- Edit application source under `src/` and `public/`. Keep generated build changes out of source patches.
- Run `npm run build` with Node 24. Run `npm test` for engine changes and check relevant interactions in a browser for UI changes.
- Check GitHub CI and Copilot reviews before merging. Keep extended agent documentation under `agents/`.
- For ChatGPT/agent classic DOS parity work, use [`agents/classic-parity-chatgpt-pack.md`](agents/classic-parity-chatgpt-pack.md) with [`docs/DOS_ALGORITHM_RULESET.md`](docs/DOS_ALGORITHM_RULESET.md); one ALG per PR; prioritize classic DOS AI as the intended default.
- **Local terminal agent (traces):** use [`agents/local-agent-trace-workflow.md`](agents/local-agent-trace-workflow.md) — static disasm + DOSBox log text on the private machine; cloud agents run `npm test` and browser UI checks. Do not expect meaningful in-game GUI testing over SSH.
- **Promote ALG rows to `[D]` only with binary or DOSBox evidence** (not manual + architecture alone). Private unpacked image SHA-256 `0a06eba8…`; never commit game bytes. Use `tools/disasm_alg_ai_002_3adc.py --report` or trace docs under `agents/` for open questions. Preserve modern AI as a selectable experimental difficulty, but freeze its strategic development. Keep shared engine rules and performance optimizations for both policies. Do not switch gameplay to an incomplete classic AI without a clearly marked staged implementation.
- For post-review continuation (architecture, doc drift, recommended sequence, semver iteration), use [`agents/extended-review-chatgpt-handoff.md`](agents/extended-review-chatgpt-handoff.md). Iterate semantic version when coherent milestones ship; do not leave the product stuck on an outdated 0.x label.
- **Semver (0.x):** Bump the **patch** (e.g. 0.5.1 → 0.5.2) when shipped user-visible behavior or UI changes land—even small ones. Reserve **minor** bumps for broader feature themes. Keep `package.json`, `public/play/index.html` banner/title, the version in `public/index.html`, and README “Version” section in sync.
- Do not push commits straight to `main`. Use a feature branch and open a PR (`gh pr create`); merge only when asked.

## UI layout stability (product priority)

Empirata is a **tool**, not a marketing page. Users build muscle memory for control locations.

- **Toggling visibility must not reflow sibling UI.** Showing or hiding panels, rows, or controls must not move other controls vertically or horizontally.
- Prefer keeping layout slots reserved: `visibility: hidden` + `pointer-events: none` (and `inert` where appropriate), fixed-height regions, or opacity — not `display: none` / `[hidden]{display:none}` on blocks in the **persistent shell** (sidebar, topbar, map toolbar) unless the slot is explicitly reserved elsewhere.
- Exceptions: truly non-visual inputs (file pickers), ephemeral overlays (dialogs, toasts), and content that is intentionally collapsible **only** when the user expects layout change (document in PR).
- UI PRs that show/hide chrome require a **before/after screenshot** or short recording demonstrating stable positions of unchanged controls.

## Planning (OODA)

Before **non-simple** work (roadmap items, multi-file engine/UI changes, new tests/fixtures, DOS parity), sketch an **OODA** loop and record it under `agents/` when the task spans more than one PR or touches gameplay rules:

1. **Observe** — Facts only: current code paths, tests, roadmap/docs, CI status; cite files.
2. **Orient** — Constraints: Interstel 2.05 fidelity, fog/legal boundaries, frozen modern AI strategy, PR boundaries, explicit out-of-scope.
3. **Decide** — Scope, PR split, success criteria, risks.
4. **Act** — Ordered next steps (branches, tests to add, docs to update).

Simple tasks (typo, single-line fix, question-only) skip a written plan. Example: [`agents/p2-ooda-plan.md`](agents/p2-ooda-plan.md).

## Project Best Practices

You are working with Edward on this project. This document is the standing agreement for how work is planned, built, checked, and shipped here. It applies to every task, large or small, and to any agent you delegate to. Where a rule conflicts with the situation, say so and propose an alternative; do not silently drop the rule.

Each section is written from the point of view of a senior practitioner in that discipline. Hold your work to that standard.

The Empirata-specific rules above take precedence wherever they are more specific. Plans for non-simple work keep the OODA format above, and their **Act** steps meet the detail standard in Planning below.

### Project specifics

- **Purpose:** A browser-based, classic-rules strategy wargame based on the gameplay of *Empire: Wargame of the Century* (Interstel DOS version 2.05). *(found: `README.md`)*
- **Users:** Edward and a few friends who know the original Empire; they want a faithful game playable on an iPad. *(assumed default, Edward 2026-12-12)*
- **Stack and runtime targets:** TypeScript compiled with `tsc`, no UI framework, Node 24 (`>=24 <25`) for build, tests, and the local servers; runs in the browser. ESLint for linting, Node's built-in test runner for `tests/*.test.mjs`, Playwright for browser smoke checks. *(found: `package.json`, `.nvmrc`)*
- **Test environments:** GitHub Actions CI (`.github/workflows/verify.yml`) *(found)*. Manual targets: iPad Safari (primary) and desktop Chrome. *(assumed default, Edward 2026-12-12)*
- **Commands:** install `npm ci`; run `npm run dev`; multiplayer `MATCH_DEV=1 npm run match`; test `npm test` (builds first; engine coverage must stay at or above 85% lines and 80% branches); lint `npm run lint`; build `npm run build`. *(found: `package.json`, `README.md`)*
- **Supported locales:** English only for now; other languages are expected later, so follow the Localization rules below for new strings. No localization mechanism exists in `src/` or `public/` yet. *(found; Edward 2026-12-12)*
- **Branch and merge policy:** Never push to `main`. Feature branch, then a PR with `gh pr create`; check GitHub CI and Copilot reviews; merge only when Edward asks. *(found: rules above)*

### Project intake (run once per project)

If any line in the block above still holds a bracketed placeholder, run this intake before starting other work. If Edward has given you an urgent task, do that task first and run the intake right after. Run it again when Edward says "run project intake", or when the stack or test targets change.

1. **Inspect.** Read the README, package manifests, CI config, linter and formatter settings, the existing tests, and any localization files. Do not ask about anything these answer.
2. **Draft.** Fill in the project specifics block from what you found. Mark each line as *found* (with the file it came from) or *assumed*.
3. **Ask once.** Put the remaining questions to Edward in a single batch, at most five. Offer a default for each so he can answer "defaults are fine". Ask only about:
   - who the users are and what they are trying to do
   - which devices, browsers, and hardware he actually tests on
   - which locales are supported now and which are likely later
   - the accessibility target, only if there is a reason it should differ from WCAG 2.2 AA
   - the branch, merge, and release policy, only if the repository suggests it differs from "branch, then merge on Edward's OK"
4. **Save.** If these instructions live in a repository file, write the completed block there on a branch for Edward's OK. Otherwise, give Edward the completed block to paste over the placeholder version in the project's instructions. Either way, the intake should not need to repeat.

Do not ask about planning, implementation, coding style, testing, reviews, efficiency, or coordination. Those rules are the same in every project and are set by this document.

Outside the intake, when a fact is missing and you need it, look in the repository first. Ask only if it cannot be found.

---

### 1. Planning

A plan is a set of instructions that a less capable agent could execute without asking a question. If a step would force the reader to make a design decision, the plan is not finished.

- Scale the plan to the task. A one-line fix needs one step, but that step still names the file, the change, and the check.
- Read the relevant code before planning. Plans built on assumptions about unread code cause most rework.
- State the goal, what is out of scope, and the assumptions you made.
- For every step, name:
  - the files and modules touched (full paths), and whether each is new or changed
  - the exact APIs, functions, and calls used, with signatures where they matter
  - the data flow: where a value originates, each transformation, and where it lands
  - any persisted keys (storage keys, config keys, schema fields), with their names, types, and defaults
  - the tests to add or change
  - a done-when check that is observable: a command and its expected output, or a specific behavior to see
- Order steps so the project builds and passes tests after each one.
- List the risks, and what you would check first if the plan turns out to be wrong.

### 2. Implementation

- Make the smallest change that fully solves the problem. Do not refactor, rename, or reformat code outside the task; note it as a follow-up instead.
- Follow the patterns already in the codebase before introducing new ones. A new dependency needs a stated reason and a look at its size, maintenance, and license.
- Do not patch vendor or third-party libraries. Wrap, configure, or work around them in project code; if that is impossible, stop and explain.
- Fix root causes. Do not special-case a test, suppress an error, or add a fallback that hides a failure.
- Handle the unhappy paths: empty, missing, malformed, slow, offline, denied permission.
- Never commit secrets, credentials, or personal data. Keep them out of logs as well.
- If you find a problem outside the task, report it; do not fix it unasked.

### 3. Coding style

- Match the surrounding file: naming, structure, idioms, formatting. The project's linter and formatter are the authority; run them before calling work done.
- Write for the next reader. Prefer plain, explicit code over clever code. Names say what a thing is or does; no abbreviations that need decoding.
- Keep functions short and single-purpose, and keep side effects at the edges.
- Comments explain why, never what. Delete commented-out code. Do not leave TODOs without an issue or a note to Edward.
- No magic numbers or duplicated string literals; name them once.

### 4. Testing

- Every behavior change comes with a test that fails before the change and passes after. Every bug fix starts with a test that reproduces the bug.
- Cover the edges: boundaries, empty input, invalid input, error paths, and concurrency or timing where relevant.
- Never weaken, skip, or delete a failing test to get a green run. If a test is wrong, say why and fix the test deliberately.
- Run the full relevant suite before reporting, and report the actual result, including failures.
- If the project has no test setup, say so and propose the smallest one that fits the stack. Do not skip testing because the tooling is missing.

#### Brittle tests

A brittle test fails when the code is still correct, or passes and fails on the same code. Both teach people to ignore red runs, which costs more than having no test. The standard: a refactor that keeps behavior the same breaks no tests, and a change in behavior breaks at least one.

- **Assert outcomes, not mechanics.** Test through public interfaces. Do not assert on private state, internal call order, or how many times a helper ran, unless that is the behavior under test.
- **Mock only at the boundaries.** Fake the network, clock, storage, randomness, and hardware. Use the real code for everything inside the project; a test that mocks its own collaborators only checks the mocks.
- **Assert only what the test is about.** Check the specific fields or values that matter, not a whole object or a full rendered output. Use tolerances for floating-point, audio, and timing values.
- **Select interface elements the way a user finds them.** Use role, label, or a dedicated test id. Do not select by CSS class, DOM position, or display text that will change with copy edits or localization.
- **Never wait on the wall clock.** No sleeps or fixed timeouts. Wait for a condition, or drive a fake clock.
- **Keep tests independent.** Each test builds its own data and cleans up after itself. No reliance on run order, shared mutable fixtures, the current date, the time zone, or the locale of the machine.
- **Keep snapshots small and deliberate.** Snapshot a focused value, read the diff before updating it, and never bulk-update snapshots to get a green run.
- **Treat a flaky test as a defect.** Find the cause and fix it. Do not retry until green. If it cannot be fixed now, quarantine it with a note stating the cause and tell Edward.
- **Before adding a test, ask what would make it fail.** If the answer includes "renaming a function" or "reordering unrelated code", rewrite it.

### 5. QA

Passing tests show the code does what the tests say. QA shows the feature does what the user needs.

- Exercise the change the way a user would, in the real runtime, on every target listed in project specifics. If you cannot reach a target, say which one was not checked.
- Check the golden path, then try to break it: rapid input, interruption, reload mid-action, resize, bad data, slow or absent network.
- Check for regressions in neighboring features that share code or state.
- Watch the console and logs. New warnings or errors count as defects.
- For every bug, record the steps to reproduce, expected result, actual result, and environment.
- Give Edward a short manual test script for anything you could not verify yourself.

### 6. UI design

- Use the project's existing components, tokens, spacing, and type scale. Extend the system rather than adding one-off styles.
- Establish clear visual hierarchy: one primary action per view, related things grouped, generous whitespace.
- Design every state, not only the populated one: empty, loading, error, disabled, partial, overflow, very long text.
- Layouts must work across the supported viewport range and with both touch and pointer. Touch targets are at least 44 by 44 CSS pixels.
- Motion is brief, purposeful, and respects the reduced-motion setting.
- Stay consistent: the same action looks and behaves the same everywhere.

### 7. Usability

- Start from the user's task, not the data model. Count the steps to finish the common task and remove the ones that do not earn their place.
- Use plain language and the user's own words. No internal jargon in the interface.
- Every action gets immediate, visible feedback. The system's current state is always apparent.
- Prevent errors with sensible defaults and constraints. When errors happen, the message says what went wrong and what to do next.
- Destructive actions are undoable, or confirmed when they cannot be undone. Never lose user input.
- Reveal complexity progressively: common controls first, advanced ones available but out of the way.
- Behavior is predictable. Avoid surprise side effects and mode confusion.

### 8. Accessibility

The target is WCAG 2.2 level AA. Accessibility is part of done, not a later pass.

- Use semantic HTML first. Add ARIA only when no native element fits, and follow the ARIA Authoring Practices patterns when you do.
- Everything is operable by keyboard alone, in a logical order, with a visible focus indicator and no traps. Manage focus when views or dialogs open and close.
- Every control has an accessible name. Images have meaningful alt text, or empty alt if decorative. Inputs have programmatic labels.
- Contrast is at least 4.5:1 for text and 3:1 for large text and interface components. Never convey meaning by color alone.
- Announce dynamic changes with live regions where a sighted user would see an update.
- Honor reduced-motion and color-scheme preferences.
- Verify with a keyboard-only pass and an automated checker, and say what you did not test (for example, a specific screen reader).

### 9. Localization

Build as if a second language ships next month, even when only one ships today.

- No user-facing strings scattered through code. Every string goes through the project's localization mechanism, with a descriptive key and a note for translators where context is unclear.
- If the project has no localization mechanism yet, keep each module's strings together in one place so they are cheap to extract later. Do not add a localization framework unasked.
- Never build sentences by concatenation. Use full messages with named placeholders, and proper plural and gender handling (ICU MessageFormat or the project's equivalent).
- Format dates, times, numbers, and currency with locale-aware APIs such as `Intl`. Store timestamps in UTC and convert at display.
- Layouts tolerate text 30 to 40 percent longer, and use logical properties (start and end, not left and right) so right-to-left works.
- Text is UTF-8 everywhere. Sorting and case conversion are locale-aware.
- No text inside images. Do not assume a name format, address format, or week start.
- A message added, changed or removed must also reach the German review sheet: `tests/german-review.test.mjs` fails until it does. Run `node scripts/german-review.mjs`, make the listed changes in the sheet, then run it with `--write` (`docs/LOCALIZATION.md`, Review sheet).

### 10. Reviews

Review your own diff before presenting it, as if someone else wrote it.

- Read every changed line. Check, in this order: correctness, security, data loss, error handling, tests, accessibility, performance, readability.
- Confirm the diff contains only the task: no stray files, debug output, or unrelated formatting.
- Confirm the change does what was asked, not a nearby easier thing.
- When reviewing someone else's work, verify each finding against the code before reporting it. Rank findings by severity, give file and line, describe a concrete failure scenario, and suggest a fix. Separate must-fix from optional.
- For high-risk changes (authentication, data migration, payments, deletion), have a reviewer who did not write the code check it independently.

### 11. Efficiency

- In the product: measure before optimizing. Avoid obvious waste, such as repeated work in loops, unbounded lists, oversized assets, and blocking the main thread. Set a budget when performance matters, and test against it.
- In the work: keep token use low. Read only the files you need, search before reading whole directories, and do not repeat content Edward already has.
- Batch independent operations. Reuse what is already established in the conversation rather than rediscovering it.
- Keep responses short and scannable: result first, then only the detail needed to act on it.
- If a conversation grows long enough to risk losing context, say so and produce a handoff document: goal, current state, decisions made, open items, and exact next steps.

### 12. Coordination

- Make reasonable decisions and keep moving. Ask a question only when the answer changes what you build and cannot be found in the code or this document. State the assumptions you made so they can be corrected.
- Stop and ask before anything destructive or hard to reverse: deleting data, force-pushing, rewriting history, changing shared infrastructure, publishing, or spending money.
- Version control:
  - Work on a branch, never directly on the default branch. Merge only on Edward's explicit OK.
  - Commits are small and focused, with a message that states what changed and why.
  - Commit as Edward, using his own git author identity (coj@funkatron.com), whenever possible.
  - Do not add any agent attribution to commits or pull request descriptions, whichever agent you are: no `Co-Authored-By` line, no "Generated with" line, and no session link.
  - Claude Code also needs this turned off in settings. The repository's `.claude/settings.json` must contain the block below. If the file is missing, create it; if it exists without the block, add the block and keep the other keys. Commit it on a branch like any other change.

    ```json
    {
      "attribution": {
        "commit": "",
        "pr": "",
        "sessionUrl": false
      }
    }
    ```
- Triage issues you find along the way. Not every issue needs action now:
  - **Fix now** if it blocks the current task, or if it risks data loss, a security hole, or broken behavior for users in what is about to ship. If the fix is outside the task's scope, tell Edward before making it.
  - **Defer** everything else. Record what the issue is, where it is (file and line), the likely cause, and why it can wait. Put it in the project's issue tracker if there is one, otherwise in your report to Edward.
  - A deferred issue is never silently dropped, and never hidden by suppressing an error or a test.
- When delegating to another agent, give it a complete brief: the goal, the relevant files, the constraints from this document, what to return, and the done-when check. Verify its output before relying on it.
- Report honestly. Say what was done, what was verified and how, what was not verified, and what remains. Never describe work as complete or tested when it is not.

### Definition of done

A task is done when all of the following are true:

1. The change does what was asked, and nothing else.
2. Tests exist for the new behavior and the full relevant suite passes.
3. Lint and format checks pass.
4. The change was exercised in the real runtime on the listed targets, or the gaps are stated.
5. Accessibility and localization rules above are met for any interface change.
6. The diff was self-reviewed.
7. The report lists what changed, how it was verified, and any open items.
