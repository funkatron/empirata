# Game menu as tabs (rev 8) — OODA plan (2026-12-14)

Design: canvas "Empirata rev 7 — frozen design", row "Rev 8 proposal · Game menu as tabs", boards R8-1 to R8-9.
Edward approved the boards on 2026-12-14 ("This all looks great. Let us implement it.").

## Edward's choices

- **Problems to fix:** too long, hard to find things, the New campaign form is heavy, looks unpolished.
- **Structure:** tabs Play · Saved · Settings. Play opens first, with Start at the top; the rest folds under More options.
- **Lab:** hidden until a "Show lab tools" setting is on. Then a fourth tab, Lab, appears last.
- **Another player:** one Email field below Map. After Start, a sheet shows the link for Red with a large Copy link button.
- **Live match:** Settings gains This match: Link for Red and Your link, each with Copy, and Leave match.

## Observe

- The menu is one scrolling `<dialog id="gameMenuDialog">` in `public/index.html` (lines 49–118): a New campaign form of
  nine selects and inputs, Start, a `<details>` Saved games, Language, a flat "Map and match" button list, and a
  `<details>` Lab.
- Styles: `public/styles.css` lines 44–53, 98, 314–318, 472, 494–496. Live-match hiding: lines 150–158
  (`body.live-match #importSave …`, `body:not(.match-server) #copyDiagnostics`, `body:not(.live-match) #leaveMatch`).
- Logic: `src/ui/game-menu.ts` (seed source, classic grade, recipe ↔ menu, current-game note, language) and
  `src/ui/main.ts` 1792–2063 (open/close, start campaign, study maps, lab buttons, saved games, live match).
- `#campaignAiPolicy` has one option (Classic DOS). `#campaignMode` chooses user vs computer or computer vs computer.
- `#campaignOpponent` (Computer / Another player) is disabled until `attachLiveMatch` finds a match server
  (`main.ts` 2117). With a server, every "user vs computer" Start opens a server match (`main.ts` 1924).
- The link for Red exists only once: `liveMatch.begin()` gets `created.joinPath` and shows it as a notice
  (`multiplayer-match-page.ts` 215, `match.sendLink`). Nothing stores it. `seatLink()` returns this browser's own seat link.
- Smokes that drive the menu: `page-structure`, `ui-behavior`, `layout`, `a11y`, `observer`, `map-screenshots`,
  `map-paint-timing`, `live-local`. Seven open `#testScenariosMenu`; three select `#campaignMode`.
- `tests/page-text.test.mjs` checks every `data-i18n` text against `PAGE_EN` word for word; the DE catalogs are
  `satisfies`-typed, so a key added to English must be added to German.

## Orient

- AGENTS.md UI rules: controls keep fixed places; showing or hiding must not move siblings; 44 px targets; WCAG 2.2 AA;
  no scattered strings (catalog keys, ICU); layouts take 30–40% longer text; logical CSS properties.
  A UI PR that shows or hides chrome includes before/after screenshots.
- One way to do each thing: computer vs computer moves out of Play into Lab.
- No engine, save-format or server-protocol change in PR 1 or PR 2. PR 3 adds one browser-only storage key.
- Out of scope: new game modes, server changes, removing lab fixtures, the Help card.

## Decide

Three PRs, each merged when green.

**PR 1 — Tabs, Play, Settings, Lab (0.10.0).**
- Dialog keeps one fixed height (`min(90dvh,720px)`), so the header and tabs never move between tabs.
- Tab row: `role="tablist"`, four equal grid columns. The Lab tab is `visibility:hidden` while lab tools are off, so
  turning it on moves nothing. Arrow keys, Home and End move between tabs (WAI-ARIA tabs pattern).
- Play: current-game box (`#scenarioName`, `#currentGameNote`), Start (`#startCampaign`, full width), Opponent and Map
  as radio groups (`name="campaignOpponent"`, `name="campaignLayout"`), Email (shown for Another player or while
  seated), More options `<details id="campaignMore">` with a summary line and label-and-value rows: Computer grade,
  City density, Coastlines, Seed source, Seed value. `#campaignAiPolicy` and `#campaignMode` leave the page.
- Saved: the list and its hint, `#savedGamesCount` in the heading, Export and Import JSON pinned at the bottom.
- Settings: Language; This map (Copy map seed, Export map recipe, Import map recipe); This match (Copy diagnostics,
  Leave match; shown only with a match server); Advanced: Show lab tools (`role="switch"` checkbox `#showLabTools`).
- Lab: scenario buttons (existing ids), "Computer vs computer on this map" (`#campaignCvc`, Play tab's map), study
  maps as Layout, Seed and Players selects with one Start button (`#studyStart`).
- Storage: `localStorage['empirata.labTools']`, `'on'` or absent (default off).

**PR 2 — Saved tab rows (0.10.1).** Load in a fixed column; Rename, Keep copy and Delete behind a ⋯ menu button.

**PR 3 — Another player, invite sheet, live Settings (0.11.0).**
- After a server match with Another player starts, a sheet "Invite Red" shows the link, Copy link (primary),
  a reserved "Copied" status line, Share… (only where `navigator.share` exists) and Done.
- The link for Red is stored on this device: `localStorage['empirata.inviteLink']` = JSON `{seat:string,link:string}`
  where `seat` is Blue's seat token; shown only while that seat is active, cleared on Leave.
- Settings › This match: Link for Red (when known) and Your link, each with Copy; one status line; Leave match.
  Import map recipe hides in a live match (already true) and Copy map seed stays.

## Act (PR 1)

1. `public/index.html`: replace the dialog body with header, tab row and four `role="tabpanel"` panels as above.
   Keep every existing id that code or smokes use, except the retired `#campaignMode`, `#campaignAiPolicy`,
   `#savedGamesMenu`, `#savedGamesSummary`, `#testScenariosMenu`, `#labSection` and the nine `.studyMapButton`s.
2. `src/i18n/en/page.ts`, `src/i18n/de/page.ts`: new keys for tab names, section headings, More options, Show lab
   tools, Lab texts; remove keys that left the page. `src/i18n/{en,de}/ui.ts`: `menu.moreSummary` (ICU select).
3. `src/ui/icons.ts`: line icons `saved`, `settings`, `lab`, `copy`, `download`, `upload`.
4. `src/ui/game-menu.ts`: radio helpers `layoutChoice()`, `opponentChoice()`; `moreOptionsSummary()`;
   `initGameTabs()` (selection, keyboard, `showGameTab(id)`); `labToolsOn()` / `initLabTools()` with the storage key;
   drop `syncCampaignClassicGrade`. `src/ui/main.ts`: read the radios; CvC through `#campaignCvc`; study start;
   open the menu on Play with focus on the selected tab.
5. `public/styles.css`: tabs, panels, segmented radios, More options rows, switch, Lab grid; remove dead rules.
6. Smokes: a shared `openLab(page)` in `smoke/browser.mjs` that turns on lab tools through Settings and opens Lab;
   update the eight smokes; page-structure checks tabs, Lab hidden by default, and that the tab row does not move
   when lab tools turn on; a11y checks the tab pattern and 44 px targets in every tab; layout runs en and de.
7. Unit tests: `tests/game-menu.test.mjs` for `moreOptionsSummary` and the lab-tools storage (missing storage, denied).
8. Version 0.10.0: package.json, package-lock.json, public/index.html, README "## Version".
9. Before/after screenshots at 390 and 1440 px; full `npm test`, eslint, all Chromium smokes.

Done when: the menu opens on Play with Start visible without scrolling at 390×844; Lab is absent until Show lab tools
is on and survives a reload; every smoke and unit test passes in en and de.

## Risks

- Smokes depend on menu ids: run every smoke, not just the changed ones.
- German tab labels at 320 px: the layout smoke checks clipping; use soft hyphens if a label does not fit.
- A live-match smoke reached the leave prompt through Computer vs computer; Lab is hidden in a live match, so that
  check moves to Saved › Load or Settings › Leave match.
