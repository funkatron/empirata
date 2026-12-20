# Empirata

Map first. Controls stay put. Undo instead of “Are you sure?”

> **Frozen version: rev 7, December 8, 2026.** This is the reference for implementing the rev 7 canvas ("Empirata rev 7 — frozen design"). Changes after this date are rev 8 and are recorded as such.

Empirata is a browser-based, turn-based strategy game played mostly on an iPad. This system holds the colours, type, spacing and components used by the game's interface and its design canvas ("Empirata rev 7 — Raskin review fixes"). It follows Jef Raskin's *The Humane Interface*: players build habits, so the interface must reward them rather than punish them.

## Principles

1. **Fixed places.** Every control has a slot that never moves and is never emptied. A control that does not apply is disabled, or the slot shows the current state (Red's turn, Observing). A slot never changes to a different action in another mode.
2. **Modes live where the eye is.** A mode, such as order targeting, shows its state and its exits next to the thing the player is looking at. Anything that waits or explains goes in the status line, not in a blocking dialog.
3. **Undo, not confirmation.** Do not add "Are you sure?" dialogs, because players learn to click through them. Instead:
   - **Undo within a turn** reverses moves that revealed nothing new, order assignments and production changes. A move that revealed map or enemies cannot be undone.
   - **Undo end turn** stays available until the opponent's first action (the server holds the turn; against the computer, a short grace delay).
   - **Attack previews, then is final.** The preview shows the target and odds; Confirm resolves the combat, which cannot be undone, so nobody can re-roll.
   - **Starting a new campaign** keeps the current game in Saved games.
4. **One way to do each thing.** One Help control (in the header). One "on" style for toggles. No preference for how buttons look: every button shows an icon and text.
5. **Pick an object, then an action.** Lists of things to inspect never contain actions.

## Values look different from controls

A player must be able to tell at a glance what can be tapped.

- **Controls** (buttons, toggles, links you act on, coordinate chips) always have a border or a fill, or an underline for text links, and a hit area of at least 44 px.
- **Values** (odds, strengths, counts, turns left, readouts) never have a border, a fill or a box. Show them as a **Readout**: a bold label with a colon, then the value on the same line ("**Odds:** Even"), value in Iosevka, `ink`. Rows of label-value pairs (`.kv`) separate with hairlines, not boxes.
- Don't explain a value that explains itself (Even, Likely, 3 of 5 turns). Spend the space on size instead: a key readout is 26 px. Add an explanation only when the value alone would mislead; it then sits flush beneath the value, never beside it.
- A scale or segmented strip of options is a control pattern; do not use one to display a value.


All spacing uses a 4 px base. Use only these tokens; never type a raw value for padding, margin or gap.

| Token | Value | Use |
| --- | --- | --- |
| `space-1` | 4 px | Inside chips and links; gap between header buttons on phones |
| `space-2` | 8 px | Gap between controls in a group; bar padding; phone header padding |
| `space-3` | 12 px | Header padding; button side padding; gap between items in a panel; status-line inset from the map edge |
| `space-4` | 16 px | Panel, sheet and dialog padding; panel header left inset; sheet inset from the screen edge |
| `space-5` | 24 px | Break between groups with no divider |
| `space-6` | 32 px | Status strip height; map marker size |
| `tap` | 44 px | Minimum hit area for every control, at every width |

**Consistent padding by container**

| Container | Padding | Gap between children |
| --- | --- | --- |
| App header | `space-3` (phone `space-2`) | `space-2` (phone `space-1`) |
| Bottom bar | `space-2` | `space-2` |
| Panel header | left `space-4`; Close is flush right | `space-2` |
| Panel note | `space-2` `space-4` | — |
| Panel body | `space-4` | `space-3` |
| Sheet / dialog | `space-4`, inset `space-4` from the screen | `space-3` |
| Status line | left `space-3`, right `space-1`; inset `space-3` from the map | `space-3` |
| Map chips | `space-1` `space-2`; inset `space-3` | — |

Margins: components never set outer margins. The parent's gap sets the space between siblings, so the same component spaces the same everywhere. Headings and paragraphs inside panels have `margin: 0`.

## Wrapping: no orphans, no wrapped controls

- **Controls never wrap.** Rows of buttons use `flex-wrap: nowrap`, and buttons do not shrink. Labels stay on one line. If a row does not fit, change the layout on purpose: a stacked label (icon over 12 px text), a shorter label, or two designed rows (the phone bottom bar). Never let a control fall to a line of its own. One exception: an attack button in Selection names its target, which can be long ("Attack City Oakridge (Neutral) · 10, 25"), so its label may wrap to two balanced lines inside the 44 px button. A label is never cut off with an ellipsis. A bar that has two designed rows (the phone bottom bar) stacks its rows with `flex-direction: column`; `flex-wrap: nowrap` applies inside each row.
- **Buttons are never narrower than they are tall.** Minimum width equals the 44 px minimum height (`min-width: var(--tap)`), so icon-only and short-label buttons are at least square.
- **Flowing text fills the panel.** Sentences, notes, hints, report text, status lines and dialog copy fill every line to the edge of their container: plain wrapping (`text-wrap: wrap`), no narrower measure, no balanced or "pretty" re-flow (both end the first line early on short text). To avoid an orphan, join the last two words of each sentence block with a non-breaking space (U+00A0). Only headings use `text-wrap: balance`. Rewrite a sentence rather than leave one word alone.
- **Numbers stay with their words.** Join a count or coordinate to its label with a non-breaking space or keep it inside the button (End turn · 3, Next 3).

## Scrolling inside panels

Whenever a panel's content is taller than the panel, show that more is hidden.

- A **fade** (`.fade`, 32 px, from transparent to the panel colour) sits on the edge where content is hidden: bottom while more is below, top once the player has scrolled down, both in the middle.
- The fade carries no text: words laid over scrolling content collide with it. It never covers a control the player must reach without scrolling.
- Remove the fade at the end of the content. Content that fits shows no fade.
- The panel never grows past its container; its body scrolls instead.

## Waiting and progress

Every wait shows that something is happening.

- **Amount known → progress bar.** For example, resolving rounds 42–51, or a city's build: a bar (`.meter` in a status line, a 6 px bar in a panel) plus the count in words ("Round 47 of 51", "3 of 5 turns"), with `role="progressbar"` and its values.
- **Amount unknown → spinner.** Waiting for an opponent, the server or the network: a 16 px spinner (`.spin`, `highlight` colour) at the start of the status line, with words that say what it waits for.
- The wait never blocks looking around; it disables only what cannot happen yet.
- With reduced motion, the spinner stops and shows as a still partial ring; the words still carry the state.

## Transparency

Panels and the status line that sit over the map are 80% opaque (`panel` at 0.8) with a 12 px background blur, so the map stays visible without competing with text. On that ground `ink` and `muted` stay well above 4.5:1, even over the brightest tiles. Sheets and dialogs over a scrim, and docked panels, stay solid. When the device asks for reduced transparency, overlays become solid `panel`.

## Colour

Dark theme only. **Colour means a player, a neutral city or danger, nothing else.**

| Meaning | Token | Notes |
| --- | --- | --- |
| Players | `player-blue` #68c4f1, `player-red` #f47c73, `player-green` #a4dc8b | The game's own map colours. No other element uses these hues: no blue, red or green panels, links or highlights. |
| Neutral cities | `neutral` #e2c37c | The game's sand, on the map and city icons only. |
| Danger | `warn` #f0a868 | Consequential actions only (Attack). |
| Main action | `action` #ebcb82 on `action-tint` #2c2717 | End turn and Confirm: gold outline and gold text on a dark gold tint, the same shape as the Attack button in orange. Neutral cities' sand sits only on the map, never on a button. |
| Highlight | `highlight` #e6eef3 | Active outlines, order paths, destination markers, spinner and progress. |
| Panels | `panel-accent` #ebcb82 | Brand gold for panel titles, header bars and the toolbar panel icons. The open-panel underline stays `ink`, so gold never marks state. |
| Links | `link` #a9c3d6, underlined | Grey-blue, kept well apart from `player-blue` by the underline and lower saturation. |
| Brand | `brand` #ebcb82 | Wordmark and diamond. Gold is the brand thread through panels and primary buttons. |

Text is `ink` or `muted`, both above 8:1 on `panel`. Player colours are at least 5.9:1 on `panel`; use them bold when they colour text.

## Type

Three faces, each with one job:

| Face | Used for | Sizes |
| --- | --- | --- |
| **Iosevka Etoile** | Prose: report sentences (with the names inside them), hints, callouts, dialog copy, status-line sentences, Help text | 13.5 px reports, 12.5 px everything else |
| **Iosevka** | Everything you act on or compare: buttons, labels, group headings, readouts, numbers, coordinates | 12–13 px; 26 px key readouts |
| **Georgia** | Wordmark, portrait names, dialog titles | 19–22 px |

**No text is smaller than 12 px**, anywhere: labels, hints, badges, report times, and text drawn on the map. `tests/text-size.test.mjs` checks the game's stylesheets, the map drawing code and this design system. Bars use 12 px button text; panels and headers use 13 px. One label style per bar, with one documented exception: the phone bottom bar stacks icon over label on its first row and uses inline labels on its second (panel toggles).

## Iconography

Lucide-style line icons, 16 px, 2 px stroke, `currentColor`. Game art (unit and city portraits) only where the identity of a unit or city matters. Icons are decoration for a visible label and carry `aria-hidden="true"`; an icon-only control (Close, Zoom in/out) has an `aria-label`.

## Reports and other messages

- **Name every unit and city, and make each name a link.** A name link selects that unit or city and centers the map on it, so there is no separate "Inspect" or "Center on" link. *Harbor Point completed Blue 5th Army*, with both names linked.
- **Each name carries its icon, inline:** the game's own sprite for that unit type, inland city or port (see GameIcons and the "Unit and city icons" assets), filled with the owner's colour. The icon sits inside the link and never wraps away from its name.
- **One coordinate chip per report** (`.xy`, for example `42, 27`) centers the map on where it happened. Every coordinate, in reports or panels, shows the Center icon (the same crosshair as the Center button) before the numbers.
- **Plain text for what cannot be selected:** a destroyed unit, or an enemy you can no longer see.
- **Player names that are not links are bold, in the player's colour:** `<b class="pl pl-blue">Blue</b>`, `<b class="pl pl-red">Red</b>` (`player-blue`, `player-red`). This holds everywhere: reports, the status strip, status lines, Selection, the header slot. Colour the player word only, not the rest of a unit's name or the sentence. Both colours stay above 4.5:1 on `panel` and over the map; bold and the word itself carry the meaning, so colour is never the only cue. A linked name keeps link styling.

## Components

Button, ToggleButton, Panel, StatusLine, AppHeader, BottomBar, OrderPreview. Each page lists its padding in tokens. The stylesheet is `bundle.css`; wrap UI in `.e-app`.



## Files in this folder

| Path | What |
| --- | --- |
| `tokens.json` | Colours, type scale, spacing and radius tokens |
| `bundle.css` | The component stylesheet (wrap UI in `.e-app`); `@font-face` rules point at `fonts/` |
| `components/<Name>/README.md`, `preview.html` | Guidelines and a live preview fragment for each component |
| `icons/*.svg` | The game's unit and city sprites (8 units, inland city, port), exported from `src/ui/unit-sprites.ts` and `src/ui/map-art.ts` |
| `fonts/` | Iosevka and Iosevka Etoile, Latin subset (woff2), with the SIL Open Font License |

The live, editable version is the Claude design system artifact "Empirata" (frozen at rev 7, version `1796749725-db60`): https://claude.ai/artifact/TUNbQ2oBLTZ8JChkbEypSn
