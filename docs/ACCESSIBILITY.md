# Accessibility

**Target:** WCAG 2.2 level AA, as set in `AGENTS.md` §8. This page records how Empirata is checked, what the rev 7 accessibility pass (plan step 5.2, `agents/rev7-phase5-ooda-plan.md`) changed, and what is known not to meet the target.

## How it is checked

| Check | Where | When |
| --- | --- | --- |
| axe-core, WCAG 2.0–2.2 A and AA rules, at 390 and 1194 px in four states (default, Reports, Help, Game menu) | `smoke/a11y.mjs` | Every PR and `main` (`browser-smoke`) |
| Focus ring is 2 px solid; the map shows a two-tone ring; Game menu controls are at least 44 px | `smoke/a11y.mjs` | Every PR and `main` |
| A keyboard-only Move To order with the map cursor | `smoke/a11y.mjs` | Every PR and `main` |
| Accessible names start with the visible text (Next, Undo) | `smoke/a11y.mjs` | Every PR and `main` |
| Text contrast on solid panels and on floating panels over the brightest terrain; border and focus contrast | `tests/ui-contrast.test.mjs` | `npm test` |
| No overflow or wrap from 320 to 1440 px; controls keep their places | `smoke/layout.mjs` | Every PR (Chromium) and `main` (WebKit) |
| No text under 12 px in the stylesheets, on the map or in the design system | `tests/text-size.test.mjs` | `npm test` |

axe cannot judge text over the map canvas, so contrast over terrain is computed from the design tokens in `tests/ui-contrast.test.mjs`.

## What the pass changed

| Finding | WCAG | Fix | PR |
| --- | --- | --- | --- |
| F1 Next, Undo and Observe had names that did not contain their visible text | 2.5.3 | Names start with the visible text | #340 |
| F2 No main heading; the strip was outside any landmark | 1.3.1 | Wordmark is the `h1`; strip is a labelled `section` | #340 |
| F3 The map had no role and described pointer use only | 4.1.2 | `role="application"`, name "Game map", keyboard description | #340, #343 |
| F4 Opening Help left focus on its button | 2.4.3 | Focus moves to the Help title and back on close | #340 |
| F5 Browser-default focus ring, invisible on parts of the map | 2.4.7, 1.4.11 | 2 px ring on every control; light-and-dark ring on the map | #341 |
| F6 Field borders at 1.9–2.2:1 | 1.4.11 | `--line-strong`, 4.9:1 or better | #341 |
| F7 Red names at 3.5–4.4:1 on floating panels over the map | 1.4.3 | Panels 90% opaque, no blur; solid with Increase Contrast | #341 |
| F8 Game menu controls 32–36 px | `AGENTS.md` §6 | 44 px | #341 |
| F9 Map targets could not be chosen by keyboard | 2.1.1 | Shift+arrows move a map cursor; Enter acts like a tap; a live region reads the square | #343 |
| F10 Sides told apart by colour alone on the map | 1.4.1 | A corner triangle on the opponent's units and cities | #344, #345 |
| — Observer status line covered the foot of the map | usability | Play and +N in the header; progress in the strip | #342 |
| F11 Labels, hints and map numbers at 8–11.5 px | readability | 12 px or larger everywhere (v0.13.5) | #423 |

## Known gaps

- **Undo end turn lasts 3 seconds and cannot be extended** (WCAG 2.2.1). Edward's decision of 2026-12-12: the grace period is a convenience after a deliberate action, and in live matches it is bounded by fairness to the opponent.
- **Dark scheme only.** `color-scheme: dark`; there is no light theme.
- **The map's contents reach screen readers only through the cursor readout.** Units and cities are drawn on a canvas; the Selection and Reports panels name what is selected or reported.
- **Tab on the map means Next** while something awaits orders, so forward Tab leaves the map only when nothing does. Shift+Tab always leaves. Help and the map's description say so.
- **No screen reader was run** by the agent that made these changes. Chromium is checked on every PR and WebKit on `main`; iPad Safari is checked by hand (below).

## Manual check on iPad (for Edward)

Needs: iPad Safari, a hardware keyboard, VoiceOver (Settings › Accessibility › VoiceOver).

1. **Names.** Turn VoiceOver on and open the game. Expect the page title, then "EMPIRATA, heading level 1". Swipe through the header, the panels and the bottom bar; every control should read a name that starts with what it shows (for example "Next 10 awaiting orders…").
2. **Focus.** Open Help: VoiceOver should land on the Help title. Close it: focus returns to Help. Do the same with the Game menu.
3. **Keyboard.** With VoiceOver off and a keyboard attached: Tab to the map (a light-and-dark ring appears). Press Shift+arrows (white brackets move), Enter on your unit, choose Move To, Shift+arrows to empty land, Enter twice. Press End turn, then Undo end turn within 3 seconds.
4. **Settings.** Turn on Reduce Transparency, then Increase Contrast: panels, the status line and the target card should be solid.

Record anything that fails with the steps, what you expected and what happened.
