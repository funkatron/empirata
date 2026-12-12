# Rev 7 UI — OODA plan

**December 8, 2026.** Implements the frozen rev 7 design in [`docs/design/rev7/`](../docs/design/rev7/README.md): 20 screens (standalone HTML + PNG) and the design system (tokens, stylesheet, components, icons, fonts). The design came out of a Raskin-guided review of the rev 6 mockup; the decisions are listed in the design README.

## Observe (v0.7.50)

| Area | Today | Rev 7 target |
| --- | --- | --- |
| Shell (`public/index.html`, `public/styles.css`) | Top bar + map + **fixed sidebar** of cards; `nextRound`; `orderBanner`, `mapBusy`, `toast` | Map-first: header slots (Game, Help, End turn), floating/docked panels, one status line, status strip, bottom bar |
| Logic (`src/ui/main.ts`, ~1,450 lines) | One module: state, `dispatch`, `undo`, `nextAwaiting`, `orderMode`, keyboard, stack dialog | Same behaviour, split into panel/status/toolbar modules as each PR touches them |
| Fonts | `ui-monospace` system stack | Iosevka (controls), Iosevka Etoile (prose), Georgia (titles); subset woff2 already in `docs/design/rev7/design-system/fonts/` |
| Colours | `COLORS` duplicated in `src/ui/render.ts` and `src/ui/main.ts` | One palette module matching `tokens.json` |
| Undo | Client snapshot stack (30); cleared on RNG draw (combat); **disabled when seated** in a live match; `replacedGame` restores a replaced campaign | Add: clear on reveal; Undo end turn. Production undo already works (the snapshot restores progress) |
| Keyboard (`main.ts` keydown) | `n` next, `u` undo, Ctrl/⌘+Z undo, arrows + Q E Z C, Esc, +/− | Tab = Next while the map has focus (Shift+Tab leaves the map); Ctrl/⌘+Z = Undo |
| Unit/city art | `src/ui/unit-sprites.ts`, `src/ui/map-art.ts` canvas paths | Same paths reused as inline SVG for UI icons (`docs/design/rev7/design-system/icons/`) |

## Orient

- Follow `AGENTS.md`: one PR per row below, never push `main`; `npm run build` on Node 24; `npm test` for engine changes; browser check for UI; **before/after screenshots** for any PR that shows or hides chrome; patch bump per user-visible change.
- Layout stability is the product rule in `AGENTS.md` and in the design: reserve slots, never reflow siblings.
- Interstel 2.05 rules stay intact. Engine work is limited to reveal tracking for Undo and Undo end turn.
- Out of scope: hot-seat play, a button-display preference, AI strategy, coastline corner tiles and infantry portrait art (separate tasks, tracked under **Art backlog** in `docs/ROADMAP.md`).

## Decide (PR sequence)

Sizes: S ≤ 1 day, M 2–3 days, L ≈ 1 week.

### Phase 0 — Foundations (no layout change)

| # | PR | Done when | Size |
| --- | --- | --- | --- |
| 0.1 | This plan + `docs/design/rev7/` design reference | Merged | S |
| 0.2 | Design tokens as CSS custom properties (spacing, radius, colours, `--tap`) and type stacks in `public/styles.css` | Same layout; palette and fonts follow tokens | M |
| 0.3 | Ship the subset fonts from `public/fonts/` via `scripts/copy-assets.mjs`, with `OFL.txt` | Each woff2 ≤ 90 KB; licence shipped | S |
| 0.4 | `src/ui/palette.ts`: players (game colours), neutral, highlight, brand gold; used by `render.ts`, `map-art.ts`, `main.ts` | One source of colour; map unchanged | S |
| 0.5 | `src/ui/icons.ts`: Lucide icons used in rev 7 + game sprites as inline SVG | Icons render in owner colour at 16/22/24/28 px | S |

### Phase 1 — Shell

| # | PR | Done when | Size |
| --- | --- | --- | --- |
| 1.1 | Header slots: wordmark, Game, Help, End turn (renames `nextRound`) with awaiting count; slot shows *Red's turn* / *Observing* instead of hiding | No reflow across states (screenshots) | M |
| 1.2 | Bottom bar: camera group, Undo, Next N, panel toggles with icons; one row when wide, two rows on phones (stacked row 1, inline row 2); never wraps; buttons ≥ 44 × 44 | Fits 320–1440 px with no wrap or overflow | M |
| 1.3 | Status strip + status line: one status line replaces `orderBanner`, `mapBusy` and the hint `toast`; spinner or progress bar for every wait | Waiting, processing and preview share one position | M |
| 1.4 | Floating panels (Selection, Reports, Overview) replace the sidebar; 80% opaque + blur, solid for reduced transparency; scroll fade; gold header | Panels open independently; map keeps full width | L |
| 1.5 | Dock rule: wide layouts dock Overview above Reports in a 288 px rail; Hide dock; narrow layouts float | World centre and zoom stable on dock/undock | M |

### Phase 2 — Panel content

| # | PR | Done when | Size |
| --- | --- | --- | --- |
| 2.1 | Selection (unit): portrait, meta + coordinate chip, order grid, Combat group with Attack apart | Matches `SelectionOrders` | M |
| 2.2 | Selection (city): production grid with sprites and turns, progress bar, ships disabled inland, discard callout + Undo | Matches `CityPort`, `CityInland`; switch + Undo restores progress (test) | M |
| 2.3 | Transport/carrier cargo slots (`capacity()`), cargo names as links, Load/Unload copy | Matches `OrderCargo` | S |
| 2.4 | Reports (`src/ui/reports.ts`): name links with sprite icons, coordinate chips, bold player names, no Inspect links | Every unit/city name selects; destroyed units plain text | M |
| 2.5 | Overview readouts and Show order paths | `.kv` rows, no boxes | S |
| 2.6 | Stack picker: things to inspect only, Cancel | Attack never offered there | S |
| 2.7 | Help panel that follows focus, with keyboard table; remove panel notes and hint toast | Matches `HelpSelection`, `HelpReports`, `HelpTurns` | M |
| 2.8 | Game menu: current-game callout (existing `replacedGame`), Start new campaign in primary style | Matches `GameMenu` | S |

### Phase 3 — Orders and modes

| # | PR | Done when | Size |
| --- | --- | --- | --- |
| 3.1 | Targeting preview card at the marker; second tap confirms; other commands cancel; End turn disabled; path from unit | Matches `Main` | M |
| 3.2 | Go Direction ring (8 × 44 px), Patrol far-end pick, Escort candidate highlight | Matches `OrderDirection`, `OrderPatrol`, `OrderEscort` | M |
| 3.3 | Attack preview: "**Odds:** Likely / Even / Unlikely" from `combatHitThreshold` and hit points; orange Attack is final | Odds bands agree with simulated win rates (test) | M |
| 3.4 | Keyboard: Tab = Next while the map canvas has focus (Shift+Tab leaves); Ctrl/⌘+Z = Undo; retire `n`/`u` | Help table matches behaviour | S |
| 3.5 | Live-match waiting without a dialog; observer Play/+10 and progress in the status line | Matches `Waiting`, `Observer` | M |

### Phase 4 — Undo rules

| # | PR | Done when | Size |
| --- | --- | --- | --- |
| 4.1 | Clear the undo stack when an action reveals map or enemies (compare knowledge before/after in `dispatch`) | Test: reveal → Undo unavailable | S |
| 4.2 | Undo end turn vs computer: 3 s grace period before the AI moves; Undo end turn in the status line | Matches `EndTurnUndo` | M — done (#336, grace set to 3 s in 0.7.77) |
| 4.3 | Undo end turn in live matches: the same 3 s grace period. The client holds `endTurn` for 3 s and Undo end turn cancels it before it is sent, so no protocol change is needed | Session/UI tests: undo within 3 s sends nothing; after 3 s `endTurn` is sent and there is no undo | S — done (0.7.78) |
| 4.4 | ~~Undo within a turn in live matches~~ | Not planned for now; revisit only if players ask | — |

**Decision (Edward, 2026-12-12):** ending a turn can be undone only during a 3-second grace period, like undoing a sent email. After the grace period there is no undo, against the computer or in live matches: players do not expect it, and taking back a turn after the opponent has started is unfair. The earlier 4.3 design (server holds the turn until the opponent's first command) is dropped. Undo of moves within your own turn (4.1 rules) is unchanged.

### Phase 5 — Verification and release

| # | PR | Done when | Size |
| --- | --- | --- | --- |
| 5.1 | Playwright smoke at 320, 390, 834, 1194, 1440 px: no overflow, no wrap, fixed slots across states | In `smoke/`; lands with 1.1 and grows | M |
| 5.2 | Accessibility pass: contrast, focus order, `aria-pressed`, reduced motion/transparency, status announcements | Checklist in PR | S — done (#340, #341, #343, #344, #345; plan `agents/rev7-phase5-ooda-plan.md`; checklist `docs/ACCESSIBILITY.md`) |
| 5.3 | Minor bump to 0.8.0 for the rev 7 theme | Released | S — done (0.8.0) |

## Act

1. Merge 0.1 (this PR).
2. Land 0.2 → 0.5 in order; each is low risk and unblocks the rest.
3. Phase 1, one PR per row, with before/after screenshots. Start 5.1 alongside 1.1.
4. Phases 2 and 3 in parallel once 1.4 lands. 4.3 can start any time; it is the only protocol work.

## Risks

- **`main.ts` size:** the sidebar-to-panels move touches most of it. Extract one module per PR; no big-bang rewrite.
- **Layout stability:** the shell changes everything at once; the smoke test must land early.
- **Live-match Undo end turn** needs server authority and conflict rules; keep it isolated.
