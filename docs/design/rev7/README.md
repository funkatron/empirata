# Empirata UI design — rev 7 (frozen)

**Frozen December 8, 2026.** This folder is the reference for implementing rev 7. Changes after this date are rev 8.

| What | Where |
| --- | --- |
| Screens (standalone HTML + PNG) | [`screens/`](screens/) |
| Design system (tokens, stylesheet, components, icons, fonts) | [`design-system/`](design-system/README.md) |
| Implementation plan | [`agents/rev7-ui-ooda-plan.md`](../../../agents/rev7-ui-ooda-plan.md) |
| Live canvas (editable, frozen) | https://claude.ai/artifact/3QDEWTXJb37TQ21mtJb49p |
| Live design system (frozen) | https://claude.ai/artifact/TUNbQ2oBLTZ8JChkbEypSn |

Open any `screens/*.html` file directly in a browser; it needs no build. The PNG beside it is a Chromium capture at the artboard's size. Sample turns, names and map positions are illustrative.

## Key decisions

- **Map first, fixed places.** Header slots (Game, Help, End turn) and bottom-bar slots never move or empty; a slot shows the state instead (Red's turn, Observing).
- **Undo, not confirmation.** Undo covers quiet moves, orders and production; Undo end turn lasts until the opponent's first action; Attack previews odds, then is final.
- **Colour means a player, a neutral city or danger.** Players use the game's own colours; gold is the brand thread (panel titles, toolbar icons, End turn and Confirm).
- **Type:** Iosevka Etoile for prose, Iosevka for controls and values, Georgia for titles.
- **Keyboard:** Tab = Next while the map has focus (Shift+Tab leaves the map); Ctrl+Z / ⌘Z = Undo.
- Not supported: hot-seat play, button-display preference.

## Screens

### Orders and turns

| Screen | Size | Files |
| --- | --- | --- |
| #2 #9 #12 Targeting: confirm at the target (iPad portrait) | 834 × 1194 | [HTML](screens/Main.html) · [PNG](screens/Main.png) |
| #1 End turn shows 3 waiting | 390 × 844 | [HTML](screens/EndTurn.html) · [PNG](screens/EndTurn.png) |
| #1 End turn is undoable | 390 × 844 | [HTML](screens/EndTurnUndo.html) · [PNG](screens/EndTurnUndo.png) |
| #8 Observer: playback in its own group | 390 × 844 | [HTML](screens/Observer.html) · [PNG](screens/Observer.png) |

### Inspection, menus and Help

| Screen | Size | Files |
| --- | --- | --- |
| #3 Stack picker: inspect only | 390 × 844 | [HTML](screens/Picker.html) · [PNG](screens/Picker.png) |
| #3 #5 #13 Selection: Attack apart, one Help | 390 × 844 | [HTML](screens/SelectionOrders.html) · [PNG](screens/SelectionOrders.png) |
| #11 320 px: Selection scrolls | 320 × 640 | [HTML](screens/Narrow320.html) · [PNG](screens/Narrow320.png) |
| #14 Game menu: current game is kept | 390 × 844 | [HTML](screens/GameMenu.html) · [PNG](screens/GameMenu.png) |
| Help: follows the panel in focus | 390 × 844 | [HTML](screens/HelpSelection.html) · [PNG](screens/HelpSelection.png) |
| Help: Reports and Overview | 390 × 844 | [HTML](screens/HelpReports.html) · [PNG](screens/HelpReports.png) |
| Help: turns, Undo, map controls | 390 × 844 | [HTML](screens/HelpTurns.html) · [PNG](screens/HelpTurns.png) |

### Waiting and docking

| Screen | Size | Files |
| --- | --- | --- |
| #4 Waiting: no blocking dialog | 1194 × 834 | [HTML](screens/Waiting.html) · [PNG](screens/Waiting.png) |
| #10 Dock: one fixed rule | 1194 × 834 | [HTML](screens/Dock.html) · [PNG](screens/Dock.png) |

### City view

| Screen | Size | Files |
| --- | --- | --- |
| City: production grid (port) | 390 × 844 | [HTML](screens/CityPort.html) · [PNG](screens/CityPort.png) |
| City: after switching (inland) | 390 × 844 | [HTML](screens/CityInland.html) · [PNG](screens/CityInland.png) |

### Orders

| Screen | Size | Files |
| --- | --- | --- |
| Attack: preview with odds, then final | 390 × 844 | [HTML](screens/OrderAttack.html) · [PNG](screens/OrderAttack.png) |
| Go Direction: eight-way picker | 390 × 844 | [HTML](screens/OrderDirection.html) · [PNG](screens/OrderDirection.png) |
| Patrol: two points | 390 × 844 | [HTML](screens/OrderPatrol.html) · [PNG](screens/OrderPatrol.png) |
| Escort: pick a friendly unit | 390 × 844 | [HTML](screens/OrderEscort.html) · [PNG](screens/OrderEscort.png) |
| Transport: cargo, Load, Unload | 390 × 844 | [HTML](screens/OrderCargo.html) · [PNG](screens/OrderCargo.png) |

## Fonts

Iosevka and Iosevka Etoile are © Renzhi Li (Belleve Invis), under the SIL Open Font License 1.1 (`design-system/fonts/OFL.txt`). The files here are Latin subsets for the design reference.
