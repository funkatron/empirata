# Localization — OODA plan (2026-12-14)

## Edward's choices (12-14)

- **Scope:** prepare the code, and ship a second language.
- **First language:** German.
- **Translation:** I draft it, with a note for translators on each string. It ships marked as a **preview** until a fluent speaker Edward chooses reviews it.
- **Picker:** the browser language by default when it is supported. A Language setting in the Game menu overrides it, and the choice is remembered.
- **Unit names:** translated. They are built from the unit kind and number when shown.
- **Old saves:** keep their old reports as they are. Those reports stay in English; new reports use message codes.
- Right-to-left support is **not** in scope (not chosen). New CSS should still prefer the logical start/end properties, as AGENTS.md says.

## Observe

**No localization mechanism exists.** AGENTS.md: "Do not add a localization framework unasked". This plan is the ask. `<html lang="en">`. There is one `TEXT` table, in `src/ui/map-cursor.ts`.

**Engine reports are English sentences.** `g.events[].message` is built in these places:
- 35 `log(...)` calls in `game.ts`, `adjudication.ts`, `knowledge.ts`, `scenario.ts` (5 pushes), `ai/modern-executor.ts`, `ai/classic-executor.ts` and `ai/classic-resign.ts`;
- 30 of those 35 join text and values together.

These sentences are:
- saved in games (`save.ts`, schema 1);
- sent in live matches (`multiplayer/`);
- parsed back in `src/engine/presentation.ts`. `reportParts` uses regular expressions to find `id (Name)` unit labels and city ids, and to drop `(ALG-…)` tags.

**Tests read the English.** About 32 test files assert on report text, for example `tests/presentation.test.mjs:86`. These are engine-behaviour tests, and the English wording is part of what they check today.

**Unit names.** `src/engine/unit-names.ts` builds them: `${faction} ${ordinal(n)} Infantry Division`, and squadron names from a list.

**UI text.**
- Mostly inline in `src/ui/main.ts` (about 2,100 lines).
- Also in `target-card.ts`, `inspector-panel.ts`, `help.ts`, `game-menu.ts`, `reports.ts`, `saved-games.ts`, `endgame.ts`, `resign.ts`, `stack-picker.ts` and `multiplayer-match-client.ts`.
- About 80 labels and text nodes in `public/index.html`.

**Problem patterns.** Plurals are hand-coded (`turns===1?'turn':'turns'`, `main.ts:196`, `target-card.ts:80/130`), and sentences are built by joining pieces.

**Layout.** It must allow text 30–40% longer. German is the stress case: the toolbar, the dock tabs and the Attack card.

**No text in images.** The portraits contain no words.

**Smokes.** Smokes select elements by role or label, and some accessible names are English (`/^Undo end turn/`). Those checks must pin the locale to English, or select elements by id.

## Orient

1. **Engine: add codes, don't remove English.** Each event gains `code` and `params`:
   - for example `{code:'combat.defeated', params:{winner:'u3', loser:'u9', advanced:true}}`;
   - unit and city params are **ids**; kinds and numbers are raw values.

   The engine still fills `message` with the English rendering, from the same catalog, so the many engine tests keep passing unchanged and old saves keep working. Both fields are optional on old data, so no save schema bump is needed: `code` is optional, `message` is always present. The UI renders from `code`+`params` when they exist, and otherwise shows `message`, which is how old saves behave.

   The English rendering must stay identical to today's text. A test runs every code through the catalog and compares the result with the old template. That covers the engine tests and also replays.

2. **One message catalog, shared by the engine and the UI.**
   - `src/i18n/` holds `en.ts` and `de.ts`, each a flat key → ICU-style message map, plus a tiny formatter: named `{placeholders}`, and `{n, plural, one {…} other {…}}` through `Intl.PluralRules`.
   - Formatting uses `Intl.NumberFormat` and `Intl.DateTimeFormat`.
   - **No dependency is added.** The subset of ICU we use (plural and select) is about 80 lines. That fits "do not add a framework unasked" while still meeting the AGENTS.md ICU rule.
   - If Edward would rather use a library (`@formatjs/intl-messageformat`, about 10 KB), it would replace `format()` only. This is not decided yet; the default is no dependency.
   - `de.ts` is typed `Record<keyof typeof en, string>`, so a missing German key fails `tsc`. A test checks that the placeholders in each German message match the English ones.

3. **Report rendering.** `reportParts` is rewritten to take `code`+`params`, and resolves unit and city ids to names with no regular expressions. The regex path stays only as a fallback for old messages that have no code.

4. **Unit names.**
   - `unitLabel` and the name functions return structured data (`{kind, faction, n, squadron?}`).
   - The display name is formatted from the catalog with ordinals: English "3rd", German "3.".
   - Squadron nicknames ("Raiden" and the like) are proper names and are not translated.
   - The engine's English `message` keeps today's names.

5. **UI text.**
   - Modules move their text into the catalog with descriptive keys, for example `endTurn.undo.label`.
   - `public/index.html` text is set from the catalog at start-up through a `data-i18n` attribute. The English text stays in the HTML as the no-JS fallback.
   - Copy edits are free; English wording does not change in this work.

6. **Locale choice.**
   - `navigator.languages` is checked against the supported list `['en','de']`. A Game-menu setting is stored in `localStorage` as `empirata.locale`.
   - Changing the language re-renders the page without a reload and sets `<html lang>`.
   - German shows a "Preview translation" note in the menu until it has been reviewed.

7. **Multiplayer.** Each client renders in its own language from `code`+`params`. The server sends events as it does now, so no protocol change is needed beyond carrying the two new fields.

8. **Tests and smokes.**
   - The `en` catalog keeps the current text, so existing smokes pass with the locale pinned to `en`. Smokes force `en` through `localStorage`.
   - New smoke: switch to German, then check that `<html lang="de">` is set, a report is shown in German, a plural is correct, the menu shows the preview note, and the layout has no overflow on the toolbar, dock, Attack card and narrow layout. The layout smoke runs in both languages.
   - Unit tests: the formatter (placeholders, plurals for en/de, a missing key), catalog parity, English rendering identical to the old templates for every engine code, and `reportParts` from codes.

## Decide — PRs

| PR | Content | Version |
|----|---------|---------|
| **L1** | `src/i18n/` formatter and `en` catalog (engine codes only). Engine events gain `code`+`params`, and `message` is rendered from the catalog. Test: English rendering is identical for every code; all existing tests unchanged. | 0.8.11 |
| **L2** | Report rendering from codes (`reportParts` without regex for coded events; fallback kept); structured unit names and ordinals. | 0.8.12 |
| **L3** | UI text extraction, part 1: `index.html` (`data-i18n`), the Game menu, Help, Reports, Selection/inspector, the Attack and target cards; plurals through the formatter. | 0.8.13 |
| **L4** | UI text extraction, part 2: `main.ts` notices and toasts, saved games, endgame, resign, stack picker, live-match client; a lint-style test that no new inline text appears in moved modules. | 0.8.14 |
| **L5** | German catalog (a draft with translator notes), the locale picker plus browser default, the preview note, German smokes, and layout fixes for long German text. `docs/LOCALIZATION.md` covers how to add a language and the review status. | 0.9.0 |

Each PR keeps the game fully English and green on its own. Only L5 makes a visible change for players.

## Act — checks per PR

- `npm test`, lint, Chromium smokes locally; CI including WebKit.
- **Mutations:**
  - L1: change one catalog string, and the "English identical" test must fail.
  - L2: drop a param, and the report test must fail.
  - L5: remove a German key, and `tsc` plus the parity test must fail; break a plural, and the formatter test must fail.
- **Visual:** German screenshots of the toolbar, dock, Attack card and narrow layout, shown to Edward before L5 merges.
- **Not tested:** a native-speaker review of German (Edward's reviewer).

## Decided

- Formatter: **FormatJS** (`intl-messageformat`), Edward 12-14. The project has no bundler, so `scripts/vendor-bundles.cjs` bundles it with esbuild: `dist/vendor/intl-messageformat.js` plus an import map in `index.html`, and an embedded module in the single-file build.
- Pace: one PR at a time, merge on green.

## Done

- **L1** (0.8.11): `src/i18n/format.ts`, `src/i18n/en/reports.ts` (47 messages), `src/engine/reports.ts` (`report`, `renderReport`, unit/city/type refs). All 35 engine log sites, 5 scenario messages, the AI executors and resign now pass a code and args.
  - `tests/report-codes.test.mjs` pins the English of every code.
  - Golden hashes moved only because events carry the new fields. With `code`/`args` removed, all four hashes match the old ones exactly, with the same draw counts.
  - The faction-neutral test's `flip` helper now swaps owners inside report args too.

- **L2** (0.8.12): `eventParts`/`readableEvent` render coded reports with unit and city slots (no regex); old reports fall back to `reportParts`. Unit, faction and type names come from `src/i18n/en/names.ts` (`localUnitName(unit, locale)`; `unitName(unit)` stays English and one-argument, so `map(unitName)` keeps working: a default locale parameter broke that and the existing unit-names test caught it). Lab notes are recognised by code.
  - `tests/report-render.test.mjs`: coded parts equal the old parsed parts for every report in four played games and for every code's sample; names equal the old naming code for 1..1200.
  - Mutations caught: no ALG-tag strip, a lab code dropped (needed the per-code samples: played games never produce `ai.assembling`), grouped hull numbers.

- **L3** (0.8.13): `public/index.html` marks 159 texts with `data-i18n` and its labels and titles with `data-i18n-attr`; `src/i18n/en/page.ts` holds them. `src/ui/text.ts` has `t()` and `translatePage()`. The Game menu, Help, Reports, the Selection panel and the target and Attack cards take their text from `src/i18n/en/ui.ts`. Hand-built plurals (`turn`/`turns`, `hit`/`hits`, cargo counts) and sentence switches (Overview, cargo hints, attack notes) are now single ICU messages. Unit type and faction names in these panels come from the names catalog. The formatter ignores tags (`ignoreTag`), so markup stays out of messages and arrives in values.
  - `tests/page-text.test.mjs` (allowed to read the page: data against data): every marked text and attribute equals its catalog entry, no page key is unused, every page and UI message parses.
  - Mutation caught: one catalog string changed (`End turn`).
  - Old and new English compared for Help (all topics, both modes), every target and Attack card variant, and the Selection panels (5 unit kinds × 9 orders × 3 damage levels, player and observer; every city with and without a discarded build). Identical apart from one plural the plan asked for: a discarded build of exactly one turn now reads "1 of 1 turn" (no unit builds that fast today).
  - `smoke/bundle.mjs` matched raw `<option value="…">` markup; it now allows the `data-i18n` attribute between the value and `>`.

- **L4** (0.8.14): `main.ts` notices, turn header and strip, playback, results, imports and exports, the campaign start and restore notices; `saved-games.ts`, `resign.ts`, `undo-state.ts`, `stack-picker.ts`, `map-cursor.ts` and the player-facing text of `multiplayer-match-page.ts`. `src/i18n/en/ui.ts` now holds 346 messages. Undo labels are catalog phrases ("move of {unit}"), so "Undid {action}." reads in one language. Saved-game titles are stored in the language they were saved in (Edward 12-14: keep old text as-is).
  - ICU select keys cannot contain hyphens: `selectKey()` turns ids such as `ai-vs-ai` into `aiVsAi`. The parse test in `tests/page-text.test.mjs` caught two such messages before any browser run.
  - The stack picker's mid-line order phrases have their own `order.inline.*` keys instead of lower-casing the first letter, which would be wrong for German nouns.
  - Lint guard: `eslint.config.mjs` forbids capitalised sentence literals and multi-word template prose in `src/ui/` and `multiplayer-match-page.ts`. Caught a re-inlined resign title and a new sentence constant. The diagnostics report and its log stay English, each marked with an eslint-disable comment and a reason.
  - Old and new English compared for saved-game titles and lists (all scenarios, layouts, rename and delete states), every Undo label, every map-cursor square of the Close Quarters lab, and the stack picker (9 orders × 3 productions × port/inland × player/observer): identical.
  - Deliberate English changes: "1 cities" / "1 units" in the observer scorecard now read "1 city" / "1 unit"; the one save warning that said "export JSON" now says "use Export JSON" like the other four.
  - `smoke/observer-batching.mjs` and `smoke/cvc-autoplay-classic.mjs` run a slice of `dist/ui/main.js` in a VM with stubbed globals; both now pass in the real `t()` from `dist/ui/text.js`.
  - Left in English on purpose: the diagnostics report, internal errors (`Canvas 2D is unavailable.`), engine map-seed lines (`formatMapSeedLine`) and AI policy labels (`formatAiPolicyLabel`), which are lab notation. L5 decides whether the policy label needs a catalog entry.

## Decided at L5 (Edward 12-14)

- German reviewer: someone Edward names later. The German ships marked "Preview translation"; `docs/LOCALIZATION.md` lists it as awaiting review.
- The preview note has no feedback link: just the note beside the language setting.

## Done at L5 (0.9.0)

- German catalogs in `src/i18n/de/` (reports, names, page, ui), each `as const satisfies Record<…Key,string>`, so a missing or extra key fails `tsc`. Translator notes head each file. `PREVIEW_LOCALES` in `catalog.ts` marks German as a preview.
- `src/ui/locale.ts`: stored choice (`empirata.locale`), else the browser's first supported language, else English. Outside a page (no `document`) always English, so a German developer machine cannot change test text. The Game menu's Language select stores the choice and reloads; storage failure shows a notice.
- English that still leaked, now in the catalog: the AI policy label (`policy.label`), the banner's upper-cased layout id (`scenario.campaign` selects on the id), the banner tooltip, the strip's CSS `Round` (`data-label` via `data-i18n-attr`), the header's "CLASSIC RULES LAB", the Play label, and four Overview check boxes. English text unchanged.
- `tests/i18n-parity.test.mjs`: same keys, every message parses, no argument English lacks, no English argument dropped (except `{n}`, English's ordinal ending), select cases kept (a translation may add cases), plurals have `other`, no long sentence left in English. `tests/locale.test.mjs` covers the choice.
- Mutations caught: a German key removed (`tsc`, and the parity test when the build is forced), a plural's `other` removed, an argument renamed.
- `smoke/layout.mjs` runs in German at 320, 820, 834 and 1440 px (`EMPIRATA_LAYOUT_LOCALES`), its English pins now read from the catalog. It found, and these fix: Next clipped at 320 (count is a corner badge on phones), the bar 2 px too wide at 820 (decorative Zoom word only from 1024), the header shifting when observing (Play label translated in the page; German uses *Start*, the width of *Pause*), clipped production tiles (soft hyphens in German compounds; tiles wrap), and the brand squeezed on phones (Game and Help icon-only up to 440 px, in both languages).
