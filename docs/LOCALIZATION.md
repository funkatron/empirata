# Localization

Empirata's interface text lives in message catalogs, one set per language. The engine stores
reports as a code and arguments, and the interface renders them in the player's language.
The rules every change follows are in `AGENTS.md` (Localization).

Empirata is the reference implementation of the general playbook in the project template,
`docs/MULTILINGUAL.md` (https://github.com/meadestreet/project-template/blob/main/docs/MULTILINGUAL.md).
That playbook explains the approach for any project. This document records Empirata's own choices:
its languages, catalogs, review sheet and tools. If you change the approach here, update the
playbook too, so the two stay consistent.

## Languages

| Language | Code | Status |
| --- | --- | --- |
| English | `en` | Source language. |
| German (Deutsch) | `de` | **Preview translation: awaiting review.** Drafted with AI help. A fluent reviewer, to be named by the maintainer, has not checked it yet. The Game menu shows a "Preview translation" note while German is active. |

A language leaves preview when someone fluent has read every catalog in context (play a
campaign, open every card) and the maintainer removes it from `PREVIEW_LOCALES` in
`src/i18n/catalog.ts`.

## Review sheet

A reviewer works in the German review sheet (https://claude.ai/artifact/DSoenxYNUccyvM4ic12HrP), not in the code.
Each row is one message: English, German, Status (OK, Change or Unsure), Suggested German, Comment, Area and Key.
`docs/german-review.tsv` records what the sheet holds: each key, its area, and a fingerprint of its English and German text.

`tests/german-review.test.mjs` fails when the catalogs drift from that record. To bring the sheet up to date:

1. `npm run build`, then `node scripts/german-review.mjs`. It lists rows to add, rows to rewrite (tab-separated, in the sheet's column order) and keys to delete.
2. Make those changes in the sheet. Add a new row at the end of its Area's section, so it gets the Status dropdown. Before you rewrite or delete a row, keep anything a reviewer wrote in it.
3. `node scripts/german-review.mjs --write` records the catalogs as the sheet now holds them. Commit `docs/german-review.tsv` with the text change.

## How the language is chosen

1. The Game menu's **Language** setting, stored in `localStorage` as `empirata.locale`
   (`en`, `de`; absent means Automatic).
2. Automatic: the first language in the browser's preferred list that Empirata supports
   (`de-AT` counts as `de`).
3. English.

The page is translated once as it loads, so changing the setting reloads the page. Outside a
page (Node tests and tools) the interface is always English, whatever the machine's language.

Saved games keep the text they were saved with: a game saved in English shows its old reports
in English after switching to German. New reports follow the current language.

## Where the text is

| Catalog | File | What it holds |
| --- | --- | --- |
| Reports | `src/i18n/<code>/reports.ts` | Engine reports (combat, production, cargo …), keyed by report code. |
| Names | `src/i18n/<code>/names.ts` | Faction names, unit types, unit names. Squadron and ship names are proper names and never change. |
| Page | `src/i18n/<code>/page.ts` | The page shells: the game, `public/play/index.html`, and the webpage at the site root, `public/index.html` (keys `site.*`). Elements carry `data-i18n` (own text) or `data-i18n-attr` (`aria-label`, `title` …). |
| Interface | `src/i18n/<code>/ui.ts` | Everything the interface scripts write: cards, notices, Help, menus. |

Messages use ICU MessageFormat through FormatJS (`intl-messageformat`):

- Plurals: `{count, plural, one {# city} other {# cities}}`. Every plural needs `other`.
- Choices: `{faction, select, red {Red} other {Blue}}`. Select cases are codes the program
  passes; never translate them. Codes cannot contain hyphens, so `ai-vs-ai` arrives as `aiVsAi`.
- Markup is never inside a message; it arrives escaped in an argument (`{owner}`, `{chip}`).
- Apostrophes are special in ICU. Use the typographic ’ in text.
- ` ` is a no-break space and `­` a soft hyphen (a place a long word may break).

## Adding a language

1. Add its code to `Locale` and `SUPPORTED_LOCALES` in `src/i18n/format.ts`.
2. Copy `src/i18n/en/` to `src/i18n/<code>/` and rename the exports (`NAMES_EN` → `NAMES_XX` …).
   Type each catalog `as const satisfies Record<ReportKey,string>` (or `NameKey`, `PageKey`,
   `UiKey`), as the German ones do: TypeScript then refuses a missing or extra key.
3. Translate. Keep a short translator-notes comment at the top of each file: who "you" is,
   how names combine with nouns, anything that does not translate.
4. Register the catalog in `CATALOGS` in `src/i18n/catalog.ts`, and add the code to
   `PREVIEW_LOCALES` until a fluent reviewer has signed it off.
5. Add an `<option value="<code>" lang="<code>">` with the language's own name to
   `#interfaceLanguage` in `public/play/index.html`.
6. Run the checks:
   - `npm run build` (types: same keys as English);
   - `npm test`, including `tests/i18n-parity.test.mjs` (same arguments and select cases,
     every message parses, no long sentence left in English);
   - `EMPIRATA_LAYOUT_LOCALES=en,<code> node --test smoke/layout.mjs` (labels fit at every
     width, nothing clips). Add the code to the default list in `smoke/layout.mjs`.

## Layout for longer text

Layouts must take text 30–40% longer than English. German runs the layout smoke at 320, 820,
834 and 1440 px. What made room:

- Phones show Game and Help as icons; their names stay in the button for screen readers.
- Next's count sits on the button's corner on phones.
- The decorative "Zoom" word between − and + shows only from 1024 px.
- Production tiles wrap long names at soft hyphens.
- Use logical CSS properties (`inset-inline-end`, `text-align:start`) so the layout also suits
  right-to-left languages later.

## Reviewing a translation

Read the catalogs side by side with English, then play: start a campaign, give each order,
attack, let a city produce, open Help and every Game menu section, and observe a computer-only
game. Report wording problems by changing the catalog directly, or by a note to the maintainer.
