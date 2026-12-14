# New game and watch-mode audit (OODA)

Roadmap #55, Milestone 2, "New game / observer usability": a new player can start and inspect each
supported mode without undocumented steps.

## Observe

A Playwright walk-through at 390×844 and 1280×800 (English), after 0.11.3. The paths: first visit,
Play › Computer, Play › Watch computers with +1, the Game menu while watching, and Lab. There were no
page errors. Findings:

1. **Random seed does not stay Random.** After any game starts, opening the Game menu sets Seed to
   Custom with that game's seed (`applyRecipeToMenu` from `syncMenuFromCampaign`). Start then replays
   the same map, while the hint says "Random picks a new seed each time you start."
2. **The first visit lands in a Lab fixture.** A new player sees Close Quarters (a small test fight),
   while the Lab tab is hidden. Nothing points to Play.
3. **Lab duplicates Play.** "Computer vs computer · Play tab's map" does what Play › Watch computers
   (0.11.2) does.
4. **The watch hint is cut off on a phone.** The toast after Watch computers starts ends in
   "Press Play.", which the one-line toast cuts at 390 px.

## Orient

Each finding is small and independent, so each gets its own PR and patch version. Decisions (Edward,
2026-12-14): keep the player's Seed setting; open the Game menu on Play on the very first visit (no
saved game), with Close Quarters left loaded behind it; remove the Lab duplicate; lead the watch
toast with "Press Play" in EN and DE.

## Decide

- PR A (0.11.4): `showRecipeInMenu` shows a map in Play without touching Seed. `applyRecipeToMenu`,
  which still sets Custom, is kept for an imported recipe, which is a seed the player asked for.
  Smoke: Random survives a reopen, the field shows the current seed read-only, and Start makes a new map.
- PR B (0.11.5): `notice.cvcStarted` leads with Press Play (EN, DE).
- PR C (0.11.6): remove `#campaignCvc` ("Play tab's map") from Lab. `#aiVsAiGame` ("clean start") stays.
- PR D (0.12.0): on a first visit with no saved game, the Game menu opens on Play.
  Smoke: a fresh context opens on Play, and a second visit does not.

## Act

One PR at a time, each merged when green, in the order A, B, C, D.

## Done when

All four are merged, and a fresh browser at 390×844 goes from first visit to a watched computer game
with Play and +N, with no step that needs Help.
