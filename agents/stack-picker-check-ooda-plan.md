# Stack picker check (OODA)

Roadmap #55, Milestone 2, "Stacks and inspection": tapping a city with stacked units opens an accessible
selector listing the city and each unit, with type, name, owner, health and status. Choosing one inspects
exactly that object, and closing never issues a move.

## Observe

A Playwright walk-through after 0.12.1 (`src/ui/stack-picker.ts`, `showCityStack` in `src/ui/main.ts`). The
cases: a Blue city with an army, a fighter, a transport carrying two armies and a damaged battleship; a
large stack (13 units); a Red city with Red units in sight; the same city after the sighting went stale;
computer vs computer with Blue + Red intelligence. Tap (probe), keyboard (map cursor, Enter, Tab, Escape),
390×844, 1024×768 and 320×640 German.

- Works: city first, then units, then contacts; Tab moves through choices; Enter inspects; Escape closes;
  focus returns to the map after a keyboard open; no Attack or order in the picker; a large stack scrolls.
- **Observer duplicates.** Observing both sides, every unit at an enemy city was listed twice, as a unit
  and as a contact.
- **No cargo.** Armies aboard a transport in port were left out (`!u.aboard`).
- **No health.** A damaged unit read the same as a fresh one.
- **Fogged enemy city.** Stale sightings open no picker; Selection shows the remembered city.

## Decide (Edward, 2026-12-15)

- Cargo: listed right after its ship, indented, with "aboard {ship}" in the detail line.
- Health: "damage N of M" in the detail line, only when damaged.
- Fogged enemy: unchanged. The picker lists what is in sight now.
- Observer duplicates: a bug; a unit in `own` is not listed again as a contact.

## Act

One PR (0.12.2): picker ordering and detail line, the `picker.unit` message (EN, DE), the `.pick.cargo`
indent (logical margin), and the row text breaking (and hyphenating where the browser can) so a long German
name stays inside its row at 320 px. Unit tests for order, damage and duplicates; a page-structure smoke for
order, indent and overflow at 320 px German.

## Done when

All four cases above behave as decided, in EN and DE, at 320, 390 and 1024 px.
