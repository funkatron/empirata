# Source-text tests that came back (test only, no version bump)

Follows [`brittle-ui-tests-ooda-plan.md`](brittle-ui-tests-ooda-plan.md) and [`test-follow-ups-ooda-plan.md`](test-follow-ups-ooda-plan.md).

**Observe.** A search on 12-23 found tests that still read TypeScript source as text:

- `tests/text-size.test.mjs` (added in #423, v0.13.5) matched font sizes in `src/ui/map-frame.ts` and `src/ui/render.ts`. It built its paths as `read('src/…')`, which the guard's `new URL('…src/….ts')` pattern did not match.
- `smoke/bundle.mjs` matched four snippets of `src/ui/main.ts` (the both-sides observer view, and pinch). The guard only looked in `tests/`.
- The pinch test in `smoke/bundle.mjs` also matched three snippets of the built scripts.

**Decide.** Edward chose "Fix source-text tests" (12-24).

| Old check | Fate |
| --- | --- |
| Map font sizes in `map-frame.ts` / `render.ts` text | `smoke/map-art.mjs`: record the font of every text draw on the canvas, from Fit to fully zoomed in, on a named map with a stacked square |
| `mergeSpectatorPlayerViews`, `spectatorMode==='both'` in `main.ts` text | `smoke/ui-behavior.mjs`: at a clean computer-vs-computer start, Both shows each side's home city; Blue or Red alone shows only its own |
| `pinchFrame(`, `from './gestures.js'`, `function beginPinch(`, `shouldEmitTap`, `if(pinch\|\|suppressTap)` | `smoke/ui-behavior.mjs`: two real touches spread and pinch; the squares grow and shrink; lifting selects nothing. Chromium only, as the one-finger test. The arithmetic stays in `tests/ui-gestures.test.mjs` |
| Guard | Any quoted path to a `.ts` file under `src/`, in `tests/` or `smoke/`. `ci-scope` is allowed (paths as data). A second test checks the pattern against four ways of writing such a path |

**Mutation checks** (built files, one at a time, then restored; each fails its test):

- Map text: stack-count floor 8; coordinate numbers 11 px; title 10 px; map name 9 px.
- Observer: never merge the two views; always merge them.
- Pinch: no zoom while two fingers move; a tap let through after a pinch.

**Left as they are.** `smoke/bundle.mjs` still matches the built page (`dist/play/index.html`) and built scripts with regexes in other tests. They check what is published, not TypeScript source; they are a candidate for a later pass.

## Round 2: reports matched by code, not wording (12-24)

**Observe.** 36 assertions in 27 test files found a report by a piece of its English text, such as `e.message.includes('landed from red-transport')`. Reports have carried a code and arguments since 0.8.11, and all of them are written through `report()`.

**Decide.** Edward chose "Report-text assertions".

**Act.**
- `tests/report-match.mjs`: `reportOf(codes, ...ids)`, `names(event, id)` and `completed(type)` match the report code and the unit or city ids in its arguments.
- Each assertion keeps its meaning or gets stricter: a code replaces the phrase, and an id in the arguments replaces a name inside the text.
- Left alone: checks whose subject is the rendered text (`presentation`, `report-codes`, `report-render`, `unit-names`, golden parity). `presentation` now finds its report by code and still checks its full text.
- Guard in `tests/ui-module-boundary.test.mjs`: no test matches a report's `message` text, except `unit-names`.

**Check.** With 14 reports reworded in the built English catalog, the 27 files went from 19 failing tests of 166 (old assertions) to none (new ones). The catalog was then restored.

## Round 3: bundle smoke regexes (12-24)

**Observe.** `smoke/bundle.mjs` had 25 regex matches on the built page, stylesheet and scripts. They pass when an id or a line of code exists, whether or not it works.

**Decide.** Edward chose "Bundle smoke regexes".

**Act.** Each match is replaced by a browser check, or dropped where one already existed.

| Was matched in text | Now checked in a browser |
| --- | --- |
| Result dialog's `aria-labelledby`/`aria-describedby`, button ids, and two `click()` lines in `main.js` | `page-structure`: the dialog is found by its name, has a description, Export downloads the finished game, Inspect closes it, View result reopens it. New game was already covered. |
| `.portrait-*` rules and class names in headings | `page-structure`: every unit type (Blue and Red) and every city or port by owner renders with a sheet that loads and its own place on it. |
| `id="siteLink" href="../"`, no `<canvas>` on the webpage | `page-structure`: the Settings link opens the webpage, which has Play now and no map. |
| `role="status" aria-live="polite"` on the status line | `page-structure`: the status line is a status region. |
| Observe ids and option label | `ui-behavior`: the three choices, both scorecards, and the view line changing with the choice. |
| Map canvas, stylesheet and script addresses, Load/Unload ids, atlas address in a script | Dropped: `published-site`, `layout` and `map-art` already load and use them. |

Kept: the forward script (run in a VM), fonts and sounds published, the relative-address check, the licence text, and files published unchanged.

Not carried over: that `#mapBusy` has `hidden` in the page before scripts run. The scripts set it on the first refresh.

**Check.** Nine mutations of built files, each failing its new check and then restored: Export does nothing; View result does nothing; dialog has no name; site link points at the game; status line is no status region; a unit type loses its position; the Red sheet is missing; ports look like cities; Observe loses a choice.
