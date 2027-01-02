# Empirata

A browser-based, classic-rules strategy wargame based on the **gameplay** of *Empire: Wargame of the Century* (Interstel DOS version 2.05).

**[Play Empirata](https://app.empirata.com/)** · [Website](https://empirata.com/) · [Copy without multiplayer, on GitHub Pages](https://meadestreet.github.io/empirata/) · [Classic rules specification](docs/Empirata_Classic_Rules_Specification_v0.1.md) · [Implementation status](docs/ENGINE_STATUS.md) · [Development roadmap](docs/ROADMAP.md)

## Try multiplayer locally

1. With Node 24, run `npm ci`, then `MATCH_DEV=1 npm run match`.
2. Leave the process running and open the printed URL on the machine running the server. The default is [http://127.0.0.1:4173/](http://127.0.0.1:4173/). Set `PORT=4174` alongside `MATCH_DEV=1` if port 4173 is busy.
3. Open **Game**, choose **Another player** under **Opponent**, and select **Start campaign**. The terminal prints both seat links. Open the other seat in a separate browser or browser profile.

For a private LAN match, start with `HOST=0.0.0.0 MATCH_DEV=1 npm run match`. On the other device, open `http://<server-LAN-IP>:4173/`. Replace `localhost` in terminal seat links with the same LAN IP, or share the invite shown when you create the match from the LAN address.

The live game runs on Cloudflare: see [The game on Cloudflare](docs/cloudflare-app-hosting.md). To email players their seat links from a local server, see [Seat link email setup](docs/multiplayer-turn-email.md).

## Version 0.13.65 — Realistic units sooner

- The realistic units, cities and ports now appear a few steps of Zoom + from the starting zoom, in place of about 18.

## Version 0.13.64 — Realistic units up close

- Zoom in to see units, cities and ports as realistic symbols: ships with a wake and smoke, tanks that raise dust, and cities that fill their square.
- A unit in a city stands in front of it, with the city dimmed.

## Version 0.13.63 — Unit showcase

- The unit showcase at [app.empirata.com/unit-showcase.html](https://app.empirata.com/unit-showcase.html) shows the realistic symbols that are being built for the zoomed-in map, and times them on your device. The game itself looks as before.

## Version 0.13.62 — Modern unit icons

- Every unit has a new, modern icon, on the map and in the panels. A port now looks like a city with a tower crane.
- On the zoomed-out map each unit has a simpler shape with one clear feature, so the types are easier to tell apart.

## Version 0.13.61 — Terrain showcase

- The terrain showcase at [app.empirata.com/terrain-showcase.html](https://app.empirata.com/terrain-showcase.html) shows the painted map that is being built, and times it on your device. The game itself looks as before.

## Version 0.13.60 — A link for Red in every match

- Each match you make for two players keeps its own link for Red on your device. Before, making a second match hid the first one's link.
- Return to a match from Game › Saved, and its link for Red is in Game › Settings again.

## Version 0.13.59 — Matches you left

- Game › Saved lists the matches you left on this device, and any match you replaced by opening another seat link or starting a new match. Open returns to one without its link.
- A finished match stays in the list, marked Finished.
- Remove erases a match from this device only. After that, only its seat link opens it.
- Matches left before this version are not listed.

## Version 0.13.58 — Shorter seat links

- New invite links and emailed seat links name the address itself, `https://app.empirata.com/#seat=…`, without `/play/`.
- Links that were already sent still open the same seat.

## Version 0.13.57 — The game at app.empirata.com

- The live game is now at https://app.empirata.com/ itself. Before, that address sent you on to `/play/`.
- Old links still work: `/play/` goes to the new address, and seat links open the same match.

## Version 0.13.56 — Even zoom everywhere

- The `+` and `-` keys and the **Zoom +** and **Zoom −** buttons change the zoom by the same percentage each time, as the mouse wheel does. Before, they made big jumps when zoomed far out and small ones when zoomed far in.
- On a trackpad, zoom follows how far you scroll. Before, every small movement counted as a full step of a mouse wheel.
- Pinching on a trackpad follows your fingers in browsers that report a pinch as a wheel with Ctrl held, such as Chrome.

## Version 0.13.55 — Even wheel zoom

- Each step of the mouse wheel changes the zoom by the same percentage. Before, a step was a big jump when zoomed far out and barely visible when zoomed far in.
- Scrolling sideways over the map no longer zooms it out.

## Version 0.13.54 — Zoom where the mouse points

- The mouse wheel and the `+` and `-` keys zoom on the square under the mouse pointer while it is over the map. Before, they always zoomed on the center of the map.
- When the pointer is not over the map, as when you press **Zoom +** or **Zoom −**, the map still zooms on its center. Pinching with two fingers is unchanged.

## Version 0.13.53 — Email at the start of a match only

- A player who enters an address is emailed their seat link once, when they make the match or save the address. There is no longer an email each time a turn starts.

## Version 0.13.52 — Your campaign comes back after a reload

- On a match server such as empirata.com, the device now remembers the match you are in. Before, only the tab did, and when the browser reloaded the tab from scratch, as Safari on an iPad does, the page opened an older game from the device instead.
- **Leave match** makes the device forget it. Its seat link still returns to it.

## Version 0.13.51 — Attack only when it is possible

- **Attack** in Selection appears only when the unit can really attack now. Before, it was also offered to a unit with no moves left, a unit on sentry or loading, and against an enemy the unit cannot fight, such as an army beside a submarine; the game then refused it.
- Tapping a square beside a unit that cannot move now says why: no moves left this turn, or Clear its order first.
- Tapping a foreign city with a fighter beside it no longer flies the fighter in, where it is always shot down. A message says so instead.

## Version 0.13.50 — Matches after watching two computers

- Fixed: on a match server such as empirata.com, starting a campaign after watching two computers left the page half in watching mode. **Move To** and the other orders ignored the square you tapped, **Next** stayed off, and Awaiting orders stayed at 0.
- Fixed: in a match, the map was drawn at the size of the last game played on the device. If that game had a smaller map, land, cities and units past its edge were missing.
- In a match, the map's frame no longer shows the seed of the last game played on the device.

## Version 0.13.49 — Taps on the map with a finger

- A tap with a finger counts even when the finger slides a little as it lifts, about twice as far as before. Before, it dragged the map a few pixels and did nothing else, so **Move To** seemed to ignore the square you chose.
- Fixed: when the tablet took a touch over without telling the page that the finger had lifted, every later tap on the map was ignored.
- With **Show production map** on, tapping the square of a unit that is not in a city selects the unit and brings all units back.

## Version 0.13.48 — The webpage shows the new features

- The webpage has a second set of short blocks, under the screenshot: group orders, replay of attacks, ship names, the ship list, the production map, the war report, the whole map after a game, and the service record.
- "Watch two computers" no longer promises a trail for every unit: since 0.13.45 only the selected unit has one.
- The screenshot is new: two computers at war on an Archipelago map.

## Version 0.13.47 — Straighter routes

- A unit you send with **Move To**, Patrol, Escort or Go Home now takes a plain route: on open ground the diagonal part first, then straight, with one bend at most. Before, it could swing far out and come back.
- Routes are **exactly as long as before**, and reach the same places: only the choice among equally short routes changed. The dashed line still shows the way the unit will go. Near coasts a route can still have several bends.
- The computers' routes are unchanged.

## Version 0.13.46 — Ports in live matches, and quicker maps

- In a **live match**, tapping a city with units on it now always shows a port as a port. The list looked at the game kept on this device instead of the match, so the picture and the word could be wrong.
- **Medium** maps are made faster: about 20 ms instead of up to half a second on the slowest setting measured. Every map stays exactly the same.

## Version 0.13.45 — Trails for the selected unit only

- While you watch computers, the solid lines that show where units went in the last three rounds are now drawn for the **selected unit only**. With large armies, everyone's trails hid the map: one Archipelago game drew 822 of them at round 464. Tap a unit to see its trail.
- The dashed routes ahead still show for every unit, with the same setting in Overview. With that setting off, a selected unit shows both its route and its trail.

## Version 0.13.44 — The city rules on smaller maps

- **Medium, Small and Tiny** maps, and Tiny density, now also keep the manual's two rules: no city alone on an island bigger than one square, and a port on every land with cities.
- On a map that needed a repair, some neutral cities move and the two homes may be chosen again, so that the starts stay as even as before. A map that already kept the rules is unchanged.
- As in 0.13.43, saved games keep their maps, and an old seed gives the same land.

## Version 0.13.43 — No city alone, no land without a port

- On new standard-size maps every city has another city on its land, unless it stands on a one-square island, and every land with cities has a port. The original's manual requires both (pp. 58, 63), and its map builder also moved cities it did not like (p. 62).
- Where a map broke a rule, neutral cities move to other squares. The land, the number of cities and the two homes stay as they were, and a map that already kept the rules is unchanged. Over 100 seeds of each layout at standard density, 48 Continents, 78 Islands and all Archipelago maps change, by about 0.5, 1 and 3.4 cities per map.
- An old seed or map recipe therefore gives the same land, often with some cities elsewhere. **Saved games and live matches keep their maps.** The smaller sizes follow in the next version.

## Version 0.13.42 — Enemy routes stay hidden

- **Show order paths** draws the routes of your own units only. In a game against the computer on this device it also drew those of enemy units you saw or remembered, from where they really were, which gave away what fog hides.
- Once a game on this device is over, the whole world shows every unit's route. Watching computers play is unchanged, and live matches never showed enemy routes.

## Version 0.13.41 — Service record

- The Game menu's **Saved** tab keeps your **service record**: wars, won, lost and drawn, with a row for each kind of opponent. It counts campaigns against the computer and matches with another player, from this version on, and stays on this device.
- As in the original game (manual pp. 37, 39), a game you leave counts once a side holds more cities than are still neutral: the side with more cities wins. Go back and finish it, and the new result replaces the old one. A live match counts only when it is over.
- The original showed an average difficulty; here each computer grade has its own row instead. Lab games and computer vs computer do not count.

## Version 0.13.40 — The whole map when a game ends

- When a game is over, the map shows the **whole world**: all land and sea, every city and every unit. **Map shows** in Overview switches to what you knew, or what your opponent knew. Tap an enemy unit or city to see its orders or production. This is the original game's View command (manual pp. 52–53).
- A **live match** now says how it ended, with the same result, statistics, sound and map as a game on this device. Before, the page went on waiting for the other side. This includes campaigns against the computer on a match server.
- You can export the final game of a live match.

## Version 0.13.39 — War report

- **War report** in Overview sums up your side: cities held of all there are, how much of the world you have explored, and for each unit type how many are being built, the turns to the first, how many you have, how many enemies you destroyed and how many you lost.
- It works during a game, also in a live match: it shows nothing about your opponent. This is the original game's War Report (manual p. 51).
- A game saved before this version counts destroyed and lost from the next round on, and the report says so.

## Version 0.13.38 — Clear orders for a whole city

- Select a city that holds units: **Clear orders** clears the orders of all of them at once, for example to wake every army on sentry. The line above the flight path says how many of the units there have orders.
- One Undo gives the orders back. Units aboard a ship in the port keep theirs. This is the original game's Clear Orders on a city (manual p. 36).

## Version 0.13.37 — Orders for a group

- Select a unit, tap **Group** beside its orders, then tap the opposite corner of a box on the map. One order then goes to every unit in the box that it fits: Move To, Sentry, Skip move, Go Home, Go Random, Load, Unload or Clear.
- The panel counts the group by type, and turns off orders that fit none of its units. Units aboard ships are not in the group. One Undo takes the order back from all of them.
- Units sent to the same place queue behind each other, so several armies can board one transport with a single Move To. Before, those in the back row lost their order.

## Version 0.13.36 — Replay the attacks on you

- **Replay attacks** in Reports shows each attack on your units and cities in the last turn again on the map: who attacked from where, each hit as it fell, and the outcome. Tap the button again, or the map, to stop.
- The button says when nobody attacked you. With Reduce Motion on, each attack goes straight to its outcome.
- Attacks made before this version cannot be replayed: the game did not keep how they went.

## Version 0.13.35 — Name your ships

- Select a ship and tap **Name** beside Clear to give it a name of up to 16 characters: *BNS Sea Vixen (DD-2)*. It keeps its prefix and hull number, so reports stay unambiguous. Save an empty name to bring back the one the game gave it.
- The name shows everywhere the ship does, and in reports written after you name it. In a live match, your opponent sees it in the reports of fights with that ship.
- Names keep letters of any language, digits, spaces and plain punctuation.

## Version 0.13.34 — Your ships, and a production map

- **Overview** lists your ships with type, damage and place, the most damaged first. Tap a name to select the ship, or its coordinates to center the map there.
- **Show production map** in Overview replaces the units on the map with what each of your cities builds and the turns left. Tap a city to change it. The map returns to normal when you clear the box or select a unit.
- Both follow the original game's Ship Report and Production Map.

## Version 0.13.33 — Boarding by the manual

- **Move To** works for boarding: send an army to a transport and it goes aboard. A fighter sent to a carrier follows it when it sails; if the carrier gets out of range, the fighter stops and asks for orders.
- An army that steps beside a transport on **Load** goes aboard at once, not at the start of the next turn.
- A transport that is hit keeps the armies it no longer has room for until it moves, so you can land them first. The Selection panel says how many are over. A carrier still loses fighters over its capacity at once.
- After **Unload**, the units aboard count on **End turn** and **Next** until they get an order or the ship moves.
- Fixed: a loaded ship that won a fight and advanced left its cargo behind on the old square, and a game saved after that did not load. Such saves now load, with the cargo back on its ship.

## Version 0.13.32 — Units stop beside enemies

- A unit on **Move To** or **Go Direction** stops when it comes beside an enemy unit you can see, or a city that is not yours. It keeps its order and waits for you: attack, give a new order, or press **Continue** in the Selection panel. If you do nothing, it carries on when you end the turn.
- Each enemy or city stops a unit once, and what was already beside it when you gave the order does not stop it.
- A fighter on **Go Direction** also stops with half its fuel left, so you can bring it back. Before, it flew on until it crashed.
- Stopped units count on **End turn** and **Next** as awaiting orders.
- In a live match, Red's **Escort** and **Go Random** orders are now carried out. They were given and then ignored.

## Version 0.13.31 — Armies attack from their transports

- An army aboard a transport can attack an enemy army or fighter on land beside the ship, or a city, without landing first. If it wins the fight it goes ashore; a captured city takes it as its garrison. Ships still cannot be attacked from a transport.
- Select the army in the transport's cargo list, then tap the target or use its **Attack** button. The preview with the odds comes first, as for any attack.
- The computer does the same, as the original program does. Its landings at defended coasts used to be refused.
- A city alone on a one-square island can now be captured. There was no land to step onto before, so nobody could take one.

## Version 0.13.30 — Your ports let your units in

- An army can always enter your own port. Before, a full transport docked there refused it with *Transport is full*, and a transport with room took it aboard at once.
- A fighter can always land in your own port and refuel. Before, a full carrier docked there refused it, even on its last fuel. A carrier at sea can also launch a fighter into your port when other units are there.
- To board a ship in port, use **Load**, or sail: a transport or carrier still takes waiting units with it when it leaves. At sea, moving onto the ship boards it, as before.
- The computer follows the same rule, so its games can differ from earlier versions for the same seed.

## Version 0.13.29 — Armies are mechanized infantry

- An army's name now reads *Blue 1st Mechanized Infantry Division* (it was *Blue 1st Infantry Division*). In German: *1. Panzergrenadierdivision (Blau)*, a draft like the rest of the German.
- Numbers do not change, so a unit keeps its number in a saved game. Reports written before this version keep the old name where the game stored it as text.
- Play is the same. Saved games differ from earlier versions only in that name.

## Version 0.13.28 — Room between the parts of the Selection panel

- The Selection panel's parts no longer touch: there are 12 px between blocks, a group label such as **Orders** has 16 px above it and 8 px below, and a hint sits 8 px under what it explains. This is the spacing the rev 7 design drew.
- **Clear** moved from a row of its own to the end of the **Other orders** label line, as a small button with a full-size tap target. Each order group is now one row of four.
- On a wide, short screen (an iPad held sideways) the picture is a strip behind the name and the readouts sit side by side, each value next to its own label, so a unit beside two targets still fits without scrolling at 1194 × 834.
- A city's **Flight path** box shows the game's chevron, set in from the edge, like the boxes in the Game menu.

## Version 0.13.27 — Smaller boxes in the Game menu's option rows

- The select boxes and the seed box under **More options**, and the language box in Settings, are drawn 32 px tall with clear room above and below, instead of filling their rows. Each keeps its 44 px tap target.
- The boxes under **More options** are all the same width and line up on both sides.
- Each select box shows the game's own chevron, set in from the edge, in place of the system arrow.

## Version 0.13.26 — Cheaper views and path searches for the computer

- A round with many units takes about 30% less time again. The computer's helpers no longer copy every unit each time they look at the map, and its path searches do less work per square.
- Measured on a watched game with 250 to 330 units (Continents, seed 17, grade 2), same machine and hour: a round took about 0.56 seconds and now takes about 0.39. With 250 units on Islands seed 7: about 0.46 seconds, now about 0.37. These are from a cloud machine, not an iPad.
- Nothing about play changes: seven test games give the same saved game as before, square for square.

## Version 0.13.25 — Sight is refreshed only where it changed

- A round with many units takes about 40% less time. After each step the game used to work out again everything each side can see; now it redoes only the squares around the cities and units that changed.
- Measured on a watched game with 250 to 330 units (Continents, seed 17, grade 2): a round took about 0.77 seconds and now takes about 0.47. With 250 units on Islands seed 7: about 0.5 seconds, now about 0.43. These are from a cloud machine, not an iPad.
- Nothing about play changes: seven test games give the same saved game as before, square for square.

## Version 0.13.24 — Faster rounds with large armies

- A round with many units takes about half the time it did. Units following standing orders no longer copy the whole game for each square they move.
- Measured on a watched game with 250 to 330 units (Continents, seed 17, grade 2): a round took about 1.5 seconds and now takes about 0.75. With 250 units on Islands seed 7: about 0.6 seconds, now about 0.5.
- Nothing about play changes: seven test games give the same saved game as before, square for square.

## Version 0.13.23 — More room between homes on the smaller maps

- On Medium, Small and Tiny maps the two homes now start farther apart where that keeps the starts even: at least 17 squares on Medium, 8 on Small and 5 on Tiny. Tiny density uses the Tiny distance.
- Even starts come first. Where every pair farther apart would make the starts much less even, the map keeps its closer homes. On some maps one or more neutral cities move, so that both homes can reach the sea and have a city beside them.
- Maps with closer homes, of 900 seeds each, before and after: Medium sparse 140 and 15, Small sparse 62 and 40, Tiny sparse 53 and 19, Tiny standard 28 and none, Tiny density 22 and 1. Medium and Small maps at standard density had none.
- Only maps whose homes were too close change. Standard-size maps are as before. Saved games keep their cities and homes.

## Version 0.13.22 — Homes at a distance, and never alone

- On every new standard-size Organic map, the two homes are now at least 24 squares apart, and each has a neutral city on its land.
- On some Continents maps the homes used to start 9 to 23 squares apart on the same continent, because no city on the other continent was a port. One neutral city there now moves to the shore, and the homes start on different continents, 65 to 92 squares apart. The city moves one to three squares.
- On some Archipelago maps a home was still alone on an island with no room for a second city. Those maps now start from other homes, 46 to 84 squares apart. One neutral city moves (two on seed 185).
- Of 300 seeds for each layout at sparse density, 9 Continents maps change (5, 37, 49, 88, 114, 156, 159, 178 and 263) and 6 Archipelago maps (14, 47, 133, 154, 185 and 287). No Islands map changes, and no map at standard density. Medium, Small and Tiny maps are as before. Saved games keep their cities and homes.

## Version 0.13.21 — A city moves in beside a lone home

- On new Organic maps where a home is still the only city on its land, one neutral city now moves onto that land. The map keeps its number of cities: the city that moves is the neutral city farthest from both homes, and it goes to the far end of the home's land.
- At the standard size and sparse density, of 60 seeds, a city moves on 2 Continents maps (seeds 4 and 8), no Islands map and 7 Archipelago maps (seeds 8, 14, 31, 41, 47, 48 and 60; on 8, 41 and 48 one moves for each home). No map at standard density changes. Every other seed gives the same map as before. Saved games keep their cities.
- Maps with a lone home after this, of 60 seeds: Continents 0, Islands 0, Archipelago 2. On Archipelago seeds 14 and 47 a home sits on an island of one to three squares, which has no room for a second city.
- Medium, Small and Tiny maps follow the same rule. Sparse maps with a lone home, before and after: Medium 0, 4 and 16 to 0, 0 and 1; Small 1, 10 and 24 to 0, 0 and 1; Tiny 1, 1 and 7 to 0, 0 and 1.
- The moved city is never beside a lake and never touches another city.

## Version 0.13.20 — A neighbour for every home

- On new Organic maps each home city now has at least one neutral city on its own land, wherever the map has a pair of cities that allows it. Before, a home was often the only city on its island, and the classic computer then built armies for a long time with nowhere to send them (Islands seed 7: 29 armies and no transport in 160 rounds).
- Terrain and city positions are the same. Only which two cities are the homes changes, and only on a seed where a home was alone. A seed whose homes both had company gives the same map as before. Saved games keep their homes.
- Maps with a lone home, of 60 seeds at the standard size and sparse density, before and after: Continents 14 and 2, Islands 40 and 0, Archipelago 52 and 7. At standard density: 4, 14 and 27 before, none after. The homes changed on 12, 40 and 45 of the 60 sparse seeds.
- The new homes are closer together on many of those seeds. Median distance between homes at the standard size, sparse, before and after: Continents 74 and 71 squares, Islands 85 and 69, Archipelago 82 and 69. At the standard size, homes are not moved closer than 24 squares for company: where the best such pair is closer, the map keeps its old homes (Continents seed 8; Archipelago seeds 14, 47 and 48).
- Medium, Small and Tiny maps follow the same rule among their fair pairs of starts. Sparse maps with a lone home, before and after: Medium 3, 25 and 42 to 0, 4 and 16; Small 8, 25 and 35 to 1, 10 and 24; Tiny 2, 11 and 25 to 1, 1 and 7.
- Where no pair of homes has company, the map is as before. A later version moves a city onto the lone home's land.
- `node scripts/diagnose-home-company.mjs` prints these counts.

## Version 0.13.19 — Ellipse maps retired

- Every new game is on an Organic map. The **Coastlines** choice under More options is gone, and so is the **Study maps · ellipse · sparse** section of the Lab tab. For a map you can return to, set Seed to Custom on the Play tab.
- A saved game on an Ellipse map still loads and plays as before.
- A map recipe that names the Ellipse generator, **New game** after an Ellipse game, and **Start** with the layout and seed shown from an Ellipse game all start an Organic map with the same layout, seed and density. A notice says so. The map is not the one the Ellipse generator made.
- A match server no longer creates Ellipse maps. Matches already under way are not affected.
- The line under More options no longer names the coastline.

## Version 0.13.18 — One sea on Organic maps

- On new Organic maps, land at the map edge no longer cuts the sea into separate seas, so every port's ships can reach the main sea. Where the sea was split, the row of squares beside the map edge is now water all the way round.
- A seed whose sea was already whole gives the same map as before. Others change: about half of Islands and Archipelago seeds and about three quarters of Continents seeds at the standard size. Saved games keep their maps.
- Ellipse · study maps are not changed and can still have split seas.

## Version 0.13.17 — No cities beside lakes

- New maps no longer put a city beside an enclosed lake, where ships built there could never reach the sea. This follows the manual's world rules ("Cities cannot be by lakes").
- The land and sea of every map are unchanged. A seed that used to put a city beside a lake now has different cities: about 1 map in 30 overall, and about 1 in 5 Islands maps on the Ellipse · study setting. Saved games keep the cities they have.

## Version 0.13.16 — Next opens Selection

- The Next button and the N key now open the Selection panel if it was closed, so the unit or city they pick shows its orders, as a tap does. The first unit picked at the start of a turn does not open it.

## Version 0.13.15 — Tapping opens Selection

- Tapping a unit or city on the map now opens the Selection panel if it was closed, at every screen size, so you see its details and orders right away. On a phone, where one panel shows at a time, it takes the place of Reports or Overview.
- Tapping to aim an order, or to move or attack with the selected unit, leaves the panels as they are.

## Version 0.13.14 — Go Random

- Armies and ships can now Go Random, as in the original (manual p. 41). The button is under Other orders.
- A wandering unit never attacks or moves onto an enemy. It stops and waits for orders when it ends up beside an enemy unit or a city that is not yours.
- A wandering army may board one of your transports with room, and then stops.
- Fighters cannot Go Random, so they never run out of fuel that way. The button is dimmed for a fighter, and a screen reader says "Go Random (not fighters)".

## Version 0.13.13 — Flight paths on the map

- Your flight paths are drawn on the map as lines in your colour, with an arrowhead pointing to the destination city, as the manual (p. 40) shows them. They appear while "Show order paths" is on.
- To keep a crowded map readable, paths are faint and thin. Select a city to see its paths going in and out at full strength.

## Version 0.13.12 — Flight paths

- A city can now have a flight path to another of your cities, as in the original (manual p. 40). Choose it under Flight path in the city's panel. Only your cities within 20 squares, a fighter's full fuel, can be chosen.
- At the start of your turn, every idle fighter in that city gets a Move To the destination. Fighters built there go too. Fighters can be chained from city to city toward the front without new orders each turn. A fighter on sentry or with another order stays.
- A flight path is dropped when either city is lost.

## Version 0.13.11 — Carrier patrols

- A fighter told to patrol from a carrier now flies its route. Before, it dropped the order and stayed aboard.
- The route stays in the same place relative to the carrier, as the manual (p. 46) describes: a patrol straight north stays straight north as the carrier sails. The fighter lands back on the carrier at the end of each round trip and flies out again.
- If the carrier is lost, the fighter's patrol ends.

## Version 0.13.10 — Escorts follow behind

- An escort now follows within two squares behind the ship it escorts, as the manual (p. 39) describes. "Behind" is the side away from where that ship is heading. Before, the escort stopped on any square next to it.
- When the escorted ship has no course, the escort keeps station on any side, one or two squares away. It still never stacks with the ship or attacks.

## Version 0.13.9 — Go Home as in the original

- Go Home now works as in the original game. A ship heads for your nearest port that it can reach by sea. A fighter heads for your nearest city or carrier within its full fuel range of 20 squares, and lands on the carrier. Before, every unit headed for the nearest city, carriers were ignored, and a ship could pick a city it could not reach.
- Armies have no Go Home. In Selection the button is dimmed for an army, and a screen reader says "Go Home (not armies)".
- If no city or carrier is in reach, the order is not given and the message bar says so.

## Version 0.13.8 — Escort is for ships

- Only a ship can escort now, and only another of your ships. This follows the original game: its Escort Ship command picks one of your own ships. Before, an army or fighter could escort, or be escorted.
- In Selection, Escort is dimmed for an army or a fighter, and a screen reader says "Escort (ships only)". When a ship escorts, only your other ships can be picked, and the prompt says "Choose a ship to escort".
- A saved game in which an army or fighter escorts, or is escorted, still loads; that unit simply has no order.

## Version 0.13.7 — Whole attack targets

- An attack button in Selection now shows its whole target. A long one, such as a neutral city in German, wraps to two lines inside the button instead of being cut off with "…". The button keeps its size.

## Version 0.13.6 — The last small labels

- The order buttons in Selection, the city's production tiles, the Game menu tabs and the group headings in panels (Orders, Combat) are now 12 px too. 0.13.5 missed them because their size is set together with their weight, which the size test did not read; the test now does.

## Version 0.13.5 — Larger small text

- No text in the game is smaller than 12 px now. Labels, hints, report times, the bottom-bar buttons on a phone and the count on Next were 8 to 11.5 px. The coordinate numbers and the map name around a small map, and the stack count on a square, are drawn at 12 px too.
- The design system follows: its type tokens, stylesheet and previews have no text under 12 px, and its README states the rule.
- A test keeps text from dropping below 12 px again, in the game and in the design system.

## Version 0.13.4 — Escort route lines

- Your escort orders now draw a route line: to the square beside the escorted ship that your escort heads for. Before, the line aimed at the ship's own square, which is blocked, so none was drawn.

## Version 0.13.3 — Route lines follow the unit

- A unit's route line is now drawn by the rules that move it. Your own units' lines follow the route they will take on your map, so a Move To into unexplored land now shows its line. Before, no line was drawn there.
- A computer unit's line is the computer's own route search, so it starts with the step the computer takes. Lines that were missing while a unit explored or headed for a friendly square are now drawn.

## Version 0.13.2 — Cleaner route lines

- A unit's planned route line no longer reads the old move rows, which were never the DOS data. A third player's armies now get route lines over land, and a grade-2 destroyer's line may run along the coast. How the computer moves is unchanged.
- The leftover rules from before the 0.12.30 move check are deleted.

## Version 0.13.1 — A way back to the webpage; the winner stays in view

- The game's Game menu has a new last section in Settings, About, with a link to the Empirata webpage at the site root. Nothing else in the menu moves.
- When a game ends, the result dialog opens at the top, so the winner is in view. Before, the dialog's first button was focused at the bottom and, with the match statistics making the dialog taller than the screen, the dialog opened scrolled down past the announcement. The three buttons now stay at the foot of the dialog while the statistics scroll above them (except on very short screens, where they scroll with the rest).

## Version 0.13.0 — A webpage, and the game at /play/

- The site root (https://meadestreet.github.io/empirata/, and empirata.com) is now a webpage: what Empirata is, a screenshot, and a Play button. It shows in English or German, following the same language choice as the game, and has a switch to the other language.
- The game itself moved to `/play/`.
- Old links still work. An address of the root with a `#seat=` or a query, such as a seat link in an earlier email, goes straight on to the game. New seat links and emails name `/play/`.

## Version 0.12.33 — Trails fade by age

- While you watch computers, trails now cover the last three rounds instead of one. Last round's line is the brightest; the two before it are fainter each round back, so you can read which way a unit is going and how fast.
- Undo, loading a game or starting a new one clears the trails, since they no longer match the game on screen.

## Version 0.12.32 — Last-round trails while you watch

- When you watch computers play, "Show order destinations and routes on map" now also draws a thin solid line along the squares each unit of the watched side moved through in the last round. Every unit that moved gets one, including the many the classic computer moves without a standing order. Dashed lines are still the routes ahead.
- In "Blue only" or "Red only" view, only that side's own units get trails, since where the other side went was not seen.
- Recording the steps does not change play: a game with trails on plays move for move as one without.

## Version 0.12.31 — Routes for every unit while you watch

- When you watch computers play (or use the Lab), "Show order destinations and routes on map" now draws the planned route of every shown unit that has a standing order, in its side's colour, not just the route of the unit you picked. The selected unit's route stays brighter on top. Turn the box off to hide them.
- The classic computer chooses most moves fresh each turn, so many of its units have no standing order and no route; units heading somewhere on an order (often fighters flying home, or ships making for a city) do.
- Each route is worked out once per unit per round and reused while you pan and zoom. On a test machine all routes took 8–20 ms per round, against 124–545 ms for the round itself.

## Version 0.12.30 — Classic computer steps as the original did

- When the classic computer tries a single step (turning a heading into a legal move, wandering, or looking for unexplored land), it now uses the original program's own move test. That test reads the real map, so a unit can step onto land or sea it has not seen yet. An army can step onto its own transport when there is room, and the computer never steps onto an enemy unit this way; its attacks come from separate code.
- On level 2, a computer ship no longer avoids water next to the coast. Instead it refuses a square next to enemy units it should fear, as in the original: a transport avoids any enemy but a transport, and a destroyer avoids cruisers, carriers, battleships and armies.
- In computer-against-computer games, more armies land and more cities change hands on every map size. How many games end before round 300 barely changes (Tiny 27 of 36, Small 15, Medium 3).
- Trace: `agents/move-check-099c-trace-2026-12-18.md`.

## Version 0.12.29 — Classic computer: two missing rules

- Each turn the original program resets its count of how much force is already heading for each foreign city, before it adds what is still on its way. Empirata only ever added, so after a while the classic computer treated every known enemy city as fully covered and its loaded transports just wandered. The count now resets each turn as in the original.
- A computer fighter that is wandering now turns for home when its fuel runs low (10, or 14 when it belongs to a carrier), as in the original. Before, it flew on until it crashed. In four Small computer-against-computer games, fighters lost to empty tanks fell from 468 to 111.
- In computer-against-computer games with a 300-round limit, Small standard maps now end before the limit in 17 of 36 games (12 before) and Tiny in 23 of 36 (20 before). Medium games still rarely end before the limit.
- Trace: `agents/small-map-stalls-trace-2026-12-18.md`.

## Version 0.12.28 — Smaller maps

- **Map size** is now its own setting under Game → More options: Normal (100×60, the size of the original game), Medium (70×42), Small (50×30) and Tiny (30×18). The original game always used 100×60; the smaller sizes are an Empirata lab setting for shorter games.
- **City density** now means cities per area, so a smaller map gets fewer cities: Tiny has 4–5, Small up to 15, Medium up to 31. The old Tiny density, which squeezed land into the middle of a 100×60 map, is gone; old saves and map recipes with it still load.
- On smaller maps land keeps a band of sea inside the edge of the map, as on a 100×60 map.
- Coastlines and live matches stay at the normal size.
- Tiny computer-against-computer games run about twice as fast as on the old Tiny map and end as often: 20–22 of 36 before round 300. Small ends 8–12 of 36 and Medium 2 of 36 before round 300; the round limit still gives statistics for those.

## Version 0.12.27 — Classic cities build as in the original

- The classic computer's choice of what each city builds was a sketch. It now follows the original DOS program, traced step by step (`agents/production-tree-3490-trace-2026-12-18.md`).
- A city chooses again only after it finishes a unit. A fresh choice starts from an army.
- An army city keeps making armies until more than five of its own armies are nearby.
- Ship choices count how many cities build each ship type, not how many ships are alive. A city building a ship keeps building it.
- On island maps the computer now builds many more armies and takes neutral cities sooner. In 108 Tiny computer-against-computer games with a 150-round limit, 63 now end before the limit, against 33 before.

## Version 0.12.26 — Classic paths use the original tables

- The classic computer decides where its units may go when it plans a path. Those passability tables had been copied from the wrong place in the original DOS program, and extra rules covered for them. The classic computer now plans with the original tables.
- Computer ships and armies now plan through squares they have not explored yet, as in the original.
- On a path, an army may pass through neutral and enemy cities but not its own. A ship passes no city.
- Ships no longer avoid water next to land when they plan a path; the original has no such rule.
- On the harder grade (2), all computer ships, transports included, keep clear of their own ships. On grade 1 they may pass them.
- The army's own land path search was checked against the original table and already matched.
- This is a faithfulness fix. It is not a fix for slow games: over 108 short computer games, about as many ended early as before, and some island games are still unresolved at round 300.
- Your own units, the route a unit shows you, and modern computer play are unchanged.

## Version 0.12.25 — Classic transports carry armies again

- In long computer games on island maps, the classic computer's transports stopped carrying armies: they roamed empty while dozens of armies waited at home. Traced against the original DOS program.
- The original program's path searches end on the goal square whatever it holds, so a ship can be routed to a land square and an army can walk onto a ship at sea. The classic computer now does the same. An army that has claimed a transport walks aboard, and an army can now set out for an enemy city it can reach on foot, as in the original.
- A transport claimed by an army no longer sails toward that army's square. As in the original, it drops the claim and draws a new heading on its next move, and the army comes to it.
- A transport no longer puts its army ashore by itself. The army decides on its own when to land, as in the original. This stops armies hopping on and off a transport at home.
- The empty-transport search for an inland city is unchanged: the original also almost never finds one, so empty transports still wander.
- Measured over 300 rounds on six maps: the pile-up of idle armies is gone, and the side that was behind now does better on some maps. Some island games are still unresolved at round 300.
- Only the classic computer changes. Modern computer play and your own units are unchanged.

## Version 0.12.24 — Sound in Safari

- Sound never played in Safari on iPad and iPhone. Safari only lets a page start sound from the end of a tap, a click or a key press, and the game only tried when a finger first touched down. It now also wakes sound on the end of a tap and on a click.
- Sound also wakes again after Safari puts it to sleep (a call, or the page in the background).
- While sound is asleep, sounds are skipped rather than saved up to play in a burst later.
- The test stand-in for the browser's audio now behaves like Safari. Not checked on a real iPad or Mac. On iPhone, the ring/silent switch still silences game sound.

## Version 0.12.23 — New dice on New game; fairer Tiny starts

- **New game** in the result dialog now keeps the map but rolls new dice. Before, it replayed the identical game, because the dice were set by the map seed. Starting from the Game menu with a custom seed still reproduces the exact game.
- **Tiny maps** now start the two sides on the most even pair of cities: neither side's nearest neutral city is much closer, and neither has more neutral cities nearer to it. The starts must still reach each other by sea and be at least half as far apart as the farthest such pair. This changes the starts of existing Tiny seeds.
- Measured on 12 Tiny maps (Continents and Islands, 10 classic grade 1 games each, both side assignments): the average gap between the two starts' wins fell from 5.7 of 10 to 3.9 of 10. Chance alone gives about 2.5, so some maps still favour one start.

## Version 0.12.22 — Fit frames a Tiny map's land

- On a Tiny map, **Fit** now shows the small land area (with two squares of sea round it) as large as it fits, centred, instead of the whole 100 × 60 grid.
- Zoom − still goes out to the whole grid and its chart frame. Other maps are unchanged.

## Version 0.12.21 — Round shown after a round limit

- When a game ends by its round limit, the status line, the Overview and the saved-game note now show the last round played (for example 100), not the next one (101). The result dialog already said 100.
- A game that ends another way, or is still running, shows its round as before.

## Version 0.12.20 — One finger drags the map again

- On a touch screen, one finger drags the map, as a mouse or pen already did. Two fingers still pinch to zoom and move.
- A touch that does not move is still a tap. The "Use two fingers to move the map" message is gone.
- Checked with real touch input in Chromium. Not checked: Safari and iPad.

## Version 0.12.19 — Tiny map and round limit

- **City density** has a third choice, **Tiny · ~6 cities**: a small landmass (at most 24 × 16 squares) in the middle of the usual 100 × 60 grid, with open sea around it. The grid, saves and the computer opponents are unchanged. Coastlines is switched off for a Tiny map, which is always organic.
- **Round limit** (More options): None, 100, 200 or 300 rounds. When the last round is over the game ends: more cities wins, then more units; level on both is a draw. The game-over dialog and its statistics appear as for any finished game. It applies to games against the computer and watched games, not to games against another player.
- Both are lab settings for short games and are not Interstel 2.05 rules. Without them nothing changes.
- Measured in the engine (3 seeds each, Continents and Islands): Tiny with a 100-round limit took 2–7 s a game, with 200 rounds 5–15 s. Before, most watched games on small land were still running after a minute.
- Checked in Chromium. Not checked: Safari and iPad. The new German text has not been reviewed.

## Version 0.12.18 — Centred map with a chart frame

- When the whole map is smaller than the view (after **Fit**, or zoomed far out), it is now centred instead of pinned to the top-left corner.
- The empty bands around it are drawn as a command chart sheet: hatched paper, a gold ruled border, coordinate ticks numbered every ten squares, and a title with the map's layout and seed where a band is deep enough.
- The frame takes no room from the map: the map is exactly as large as before, and the frame only fills space that was empty. Zoomed in, there is no frame.
- **Fit** still gives the largest map that fits. One step further out (Zoom −, the `-` key, the wheel or a pinch) now shrinks the map just enough to show the frame all the way round.
- A tap on the frame does nothing. The frame is decoration in the manner of a printed command chart; it is an original design, not copied from the manual, and everything it says is also in the interface.
- Checked in Chromium at portrait, landscape, very wide and phone sizes. Not checked: Safari and iPad.

## Version 0.12.17 — Fingerprinted file addresses

- On the live site, every file except the page itself now sits in a folder named after a hash of the files (`v/<hash>/`). A new release gets a new folder.
- Why: for about ten minutes after a release, a browser could run a mix of old and new files, some from its cache and some fetched fresh. Now the page names either the old set or the new set, never some of each.
- Remaining limit: the page itself can still be cached for about ten minutes, so a browser may show the previous version, complete and consistent, for that long. If a browser holds the old page but not all of its files, those files are gone after the release; reloading fixes it.
- Nothing changes for local use: `npm start` still serves `dist/` as before. `node scripts/publish-site.mjs <folder>` stages the published layout.

## Version 0.12.16 — Match statistics at the end of your own games

- When a game against the computer ends, the game-over dialog now shows **Match statistics** for both sides, with the charts of cities held and units alive and the map seed. Before, only watched computer vs computer games showed them.
- While your game is still running nothing changes: the other side's numbers stay hidden, because they would give away what it is doing. A finished game takes no more orders, so showing them then gives nothing away.
- Not included: live matches against another person. A seat there receives only its own reports, so there are no numbers to show.

## Version 0.12.15 — Sounds set to a common loudness

- The nine recordings were matched by peak level only, which left them up to 9 dB apart in perceived loudness: the bell, the pick and the knock were much quieter than the booms.
- They are now matched by loudness (the loudest 400 ms of each), and sit within about 1 dB of each other. Short sharp sounds pass through a limiter so they do not clip.
- Measured with ffmpeg. Nobody has yet judged the balance by ear.

## Version 0.12.14 — Recorded sounds replace the stand-ins

- All nine game sounds now play recordings instead of synthesized stand-ins: thunder for combat, a heavy slam for a win, a sinking boom for a loss, a drum sting for a captured city, a bell for a lost one, a pick on rock for a finished unit, a knock for your turn, and a drum sting and a steel clang for the end of the game.
- The recordings are public domain (CC0). Sources are listed in `public/sounds/CREDITS.txt`.
- If a recording cannot be loaded, the stand-in for that sound plays instead. A sound that rings on is faded out when the same sound comes again.
- Checked: every recording loads and decodes in Chromium. Not checked: Safari and iPad, and how the sounds sit together during play.

## Version 0.12.13 — The site is published as a folder of files

- The live site is now the built folder (page, styles, scripts, art and fonts) instead of one large `index.html` with everything embedded. The game itself is unchanged.
- Why: art and recorded sounds can now be added as ordinary files, and browsers cache the parts separately.
- The single-file build and its script are removed. There is no longer a one-file copy to save and open from disk; to run the game locally use `npm run build` and `npm start`.
- A check now confirms that everything the site refers to is published and addressed relatively, since the site lives in a subfolder.
- Known limit: for up to about ten minutes after a release, a browser may mix cached old files with new ones. A reload fixes it. (Fixed in 0.12.17.)

## Version 0.12.12 — Sound in matches against another person

- A match against another person now plays the same sounds as a local game: combat, cities, finished units, and a bugle call when the turn comes to you.
- You hear only your own side's reports, as the server sends your seat nothing else.
- Opening or rejoining a match is silent; only what happens after that sounds.
- Not yet: a sound for the end of a match. Browsers may also hold sound back in a tab you have not touched since opening it.

## Version 0.12.11 — Sound effects

- The game now makes sounds: gunfire for combat, a blast when you lose a unit, a drum roll and horn when you take a city, a falling horn when you lose one, hammer strikes when a city finishes a unit, a bugle call when your turn starts, and a fanfare or lament when the game ends.
- These are stand-in sounds made in the browser. Each can be replaced by a recording by adding it to `RECORDINGS` in `src/ui/sound.ts`; nothing else changes.
- Sound is on and quiet the first time. **Game → Settings → Sound** has a switch and a volume slider; your choice is kept. Browsers stay silent until your first tap or key press.
- You hear only reports addressed to your own side, so sound tells you nothing the Reports panel does not. When you watch computer vs computer you hear both sides, each fight once.
- When much happens at once you hear the three most important sounds, and during fast play extra sounds are dropped rather than queued.
- Live matches against another person gained sound in 0.12.12.

## Version 0.12.10 — Seed and per-round history with match statistics

- Under the match statistics, a watched computer vs computer game now shows two small charts: **Cities held** and **Units alive** for each round, Blue as a solid line and Red as a dashed line. Each chart names the rounds it covers and its highest value, and has a spoken summary for screen readers.
- A line under the charts names the map layout and seed, so you can play the same game again. Lab fixtures without a generated map show no seed.
- One point is recorded as each round ends and is saved with the game. Charts appear once two rounds are recorded. A game saved in 0.12.9 keeps its counters and starts its charts when you continue it.
- The computer plays exactly as before.

## Version 0.12.9 — Match statistics for computer vs computer games

- A watched computer vs computer game now shows **Match statistics** for Blue and Red: in the Overview panel while the game runs, and in the game-over dialog. Games with a human player show none, because the numbers would give away the other side.
- Nine counters per side: units built, transports built, units lost, enemy units destroyed, cities captured, cities lost, armies loaded, armies landed, and idle unit turns.
- How they are counted: a unit lost for any reason counts once (combat, a failed city attack, a fighter out of fuel, cargo that goes down with its ship). An army that captures a city becomes its garrison and is not a loss. A failed attack on a neutral city is a loss with no side credited. An idle unit turn is a unit that ended its side's turn without moving, with no order, and not aboard a ship.
- The counters are saved with the game. A game saved before this version starts counting when you continue it, and the table says from which round.
- The computer plays exactly as before: full-game saves are identical once the new counters are set aside.

## Version 0.12.8 — Slightly cheaper map views for the computer

- Computer turns are a little faster again, about 2–10% on three full games (22.7 s → 21.7 s, 44.4 s → 41.7 s, 18.1 s → 15.8 s; run-to-run noise is about 5%). The computer makes exactly the same moves: saves are identical.
- The computer now builds its map view only for the units that read it, and finds a side's latest events from the end of the log.

## Version 0.12.7 — The computer's turn in your own games runs in slices

- When you play against the computer and end your turn, the computer's turn is now worked out in short slices, as in computer vs computer, so the spinner keeps turning with large armies.
- While the computer moves, your moves are refused with the message *The computer is moving. Wait for it to finish.* Starting a new game, loading or undoing drops the computer's turn in progress.
- The computer makes the same moves as before.

## Version 0.12.6 — Faster path searches for the computer

- A transport choosing where to go no longer freezes the page. With many units that one decision took 50–110 ms; the slowest single step of a computer turn is now under 8 ms in the same test.
- Computer turns late in a long game take about a third less time again (three full games: 29.1 s → 22.7 s, 54.0 s → 44.4 s, 20.2 s → 18.1 s).
- In a browser test at round 340 with 113 units, freezes over 50 ms fell from 22 to none in 20 seconds.
- The computer makes exactly the same moves: saves from the old and new code are identical on those three games.

## Version 0.12.5 — Watching computers stays smooth; Pause answers at once

- When you watch computer vs computer, a round is now worked out in short slices (about 12 ms each), so the page keeps drawing while large armies move. In a browser test at round 340 with 113 units, the longest freeze fell from 374 ms to 89 ms and freezes over 50 ms fell from 76 to 22 in 20 seconds.
- Pause stops at once. A round that was part-way through is dropped and worked out again when you press Play; the result is the same as an uninterrupted round.
- Changed: Pause used to finish the round in progress first, so the round counter could end one higher than it does now.
- Still slow: one decision, a transport choosing where to go, can take 50–110 ms by itself with many units.

## Version 0.12.4 — Faster computer turns with large armies

- Computer turns take about a quarter less time in long games with many units (measured 22–27% on three full computer vs computer games). The computer makes exactly the same moves: saves from the old and new code are identical.
- Not yet fixed: a single computer turn still runs in one piece, so with 150 or more units the page can pause for a fraction of a second and Pause waits for the turn to end.

## Version 0.12.3 — The busy spinner turns with Reduce Motion

- Fix: with the system's Reduce Motion setting on, the spinner in the status line and the strip stood still as a three-quarter ring, which looked frozen. It now keeps turning, at a slower pace (2.4 s a turn instead of 0.9 s). Without Reduce Motion nothing changes.

## Version 0.12.2 — Stack picker: cargo, damage, one line each

- The stack picker (tap a city with units) lists armies and fighters carried aboard a ship right after the ship, indented, with *aboard …* in their line, so carried units can be inspected directly.
- A damaged unit's line ends with *damage N of M*; undamaged units are unchanged.
- Fix: watching computer vs computer with both sides shown, every unit at an enemy city was listed twice.
- Long names, such as German unit names at 320 px, break inside their row instead of running past it.

## Version 0.12.1 — No sliver under the status line

- Fix: a message too long for the two-line status line showed the top few pixels of its third line under the second. The clipped box had bottom padding, and a clipped box cuts at its padding edge; it now uses margin of the same size, so the cut falls where the second line ends. The status line and map do not move.

## Version 0.12.0 — First visit opens on Play

- On a first visit, with no game on the device yet, the **Game menu** opens by itself on **Play**, so a new player starts by choosing an opponent and a map and pressing Start. Close Quarters stays loaded behind it. It happens once per device (`empirata.welcomed` in local storage).
- Smoke tests start as returning visitors (`skipFirstVisit` in `smoke/browser.mjs`); `firstVisitPage` opens a page as a new player would.

## Version 0.11.6 — One Watch computers

- Lab no longer has **Computer vs computer · Play tab's map**: **Play › Watch computers** does the same. Lab keeps **Computer vs computer · clean start**.

## Version 0.11.5 — Press Play first

- When **Watch computers** starts a game, the message now starts with the one thing left to do, *Press Play to watch*. A phone shows only the first line of a message, and the instruction used to come last.

## Version 0.11.4 — Random seeds stay random

- Fix: with **Seed** on *Random*, opening the Game menu after a game started switched it to *Custom* with that game's seed, so Start replayed the same map. The menu now keeps your choice: under *Random* the seed field shows the current map's seed, read-only, and Start picks a new one. Importing a map recipe still sets *Custom*.

## Version 0.11.3 — Play's map fields in a live match

- Fix: in a live match, opening the Game menu filled **Play**'s map fields with the local game kept for later. Blue's now show the match's map. Red is not sent the match's map, so Red's are left as they were, except that a seed filled in from the local game goes back to *Random* rather than pass for the match's.

## Version 0.11.2 — Watch computers from Play

- **Play › Opponent** has a third choice, **Watch computers**: Start then begins a computer vs computer game on the chosen map, with Play and +N to watch it. It is always a game on this device, also with a match server. Since 0.10.0 this was only in the Lab tab, hidden until *Show lab tools* was on. Lab keeps its own button.

## Version 0.11.1 — The match's own seed

- Fix: in a live match, **Copy seed** and **Export recipe** copied the seed of the local game kept for later, not the match's. The match server now sends Blue, who chose the map, the match's map recipe with each view, and both use it.
- Red is not sent it: the seed would show the whole starting map, which fog of war hides. Red's Settings leaves out *This map*.
- **Copy seed** names the seed it copies, as in *Copy seed · 17*, whenever a campaign map is on screen.

## Version 0.11.0 — Invite the other player

- Starting a match against **Another player** opens an **Invite Red** sheet with Red's link, a large **Copy link** button, a status line that says when it is copied, **Share…** where the device can share, and **Done**.
- The link for Red is kept on this device with the seat it belongs to (`empirata.inviteLink`). **Game › Settings › This match** shows it again, after a reload or a rejoin too, beside **Your link** for this seat, each with Copy. Without a clipboard, the link is selected for copying by hand. Leave match now says beside it that leaving is not resigning.
- The status-line message that held Red's link is gone; if the device cannot keep the link, a notice says to copy it now.

## Version 0.10.1 — Saved games rows

- Each saved game is one row: its name and round, **Load** in a column that lines up down the list, and a **⋯** button. The current game shows *Open now* where Load would be.
- **⋯** opens a small menu over the list: *Rename* and *Delete* for kept games, *Rename* and *Keep copy* for the current game. Delete still asks again on the same item. The arrow keys, Home and End move through the menu; Escape or a press elsewhere closes it, and nothing in the list moves while it is open.
- The notice after deleting a game is now translated.

## Version 0.10.0 — Game menu tabs

- The Game menu has four tabs: **Play**, **Saved**, **Settings** and **Lab**. The tabs never move, and the arrow keys move between them.
- **Play** puts Start first. Under it you choose the opponent (*Computer*, or *Another player* when a match server is attached) and the map. Grade, density, coastlines and seed sit under **More options**, which shows a one-line summary while it is closed. The email field for turn mail appears only when you play another person.
- **Saved** holds the saved games on this device, with Export and Import at the bottom.
- **Settings** holds Language, this map's seed and recipe, and, in a live match, diagnostics and Leave match.
- **Lab** is hidden until you turn on **Settings › Advanced › Show lab tools**. The setting is kept on this device. Lab holds the test scenarios, *Computer vs computer* on the Play tab's map, and the study maps, which are now chosen from one layout, seed and mode picker instead of nine buttons.
- Fix: the *Keep copy* button's spoken name now starts with its visible text, and Export and Import in Saved are full 44 px targets.

## Version 0.9.0 — German (preview)

- Empirata speaks German. The Game menu has a new **Language** setting: *Automatic* follows the browser, or choose *English* or *Deutsch*. The choice is kept on this device, and changing it reloads the page.
- The German is a **preview translation**: drafted with AI help and still awaiting review by a fluent speaker, which the Game menu notes while German is on. Unit names read the German way (*3. Infanteriedivision (Blau)*); squadron and ship names stay as they are. Saved games keep the language they were saved in.
- On phones, Game and Help show as icons, and Next's count sits on the button's corner, so longer German labels fit. The four overview check boxes, the strip's *Round* and the Play label are now translated too.
- `docs/LOCALIZATION.md` explains how the language is chosen and how to add another one. A test checks that every translation has the same keys, arguments and choices as English, and the layout smoke now runs in German as well.

## Version 0.8.14 — All interface text in the catalog

- Status-line notices, the turn header and strip, saved games, the end-of-game box, resign, the stack picker, the Undo button, the keyboard map cursor and the live-match messages now take their English from the message catalog too. Apart from the fixes below, the English is unchanged. The interface is now ready for a second language.
- Counts read correctly in the singular: an observer scorecard with one city reads *1 city*, not *1 cities*. One save warning now says *use Export JSON* like the others.
- A lint rule keeps new English sentences out of interface code (`npm run lint`).

## Version 0.8.13 — Interface text in a catalog

- The page's labels, the Game menu, Help, Reports, the Selection panel and the target and Attack cards now take their English from the message catalog (`src/i18n/en/page.ts`, `src/i18n/en/ui.ts`). Nothing reads differently in English; this is the second step towards a German translation. Counts such as *1 turn* and *2 turns* are now handled by the message formatter's plural rules, which other languages need.

## Version 0.8.12 — Reports shown from their codes

- The Reports panel and combat notices are now built from each report's message code instead of reading names back out of the English sentence. They look the same in English; this is what lets a later version show them in another language. Reports in saves from before 0.8.11 are still read from their text.
- Unit names (*Blue 3rd Infantry Division*, *Red 3rd Fighter Squadron “Vipers”*, *BNS Fletcher (DD-1)*) come from the message catalog, ready for translation. Squadron and ship names stay as they are.

## Version 0.8.11 — Reports carry message codes

- First step towards a German translation. Each report now also stores a message code and its arguments (units, cities, numbers), so a later version can show reports in the player's language. The English text is unchanged, and saved games from earlier versions still load and read the same.
- New runtime dependency: `intl-messageformat` (FormatJS) formats messages, plurals and numbers. The build bundles it for the browser with `esbuild` (`scripts/vendor-bundles.cjs`).

## Version 0.8.10 — Smooth coastlines

- Coastlines are smoother at every zoom. Land corners round off in a wide curve, coves where the sea touches only a corner are round, and a straight shore follows one gentle wave per tile instead of a fine zigzag. The sand and shallow-water edging follows every curve. Map rules are unchanged; this is drawing only.

## Version 0.8.9 — Army portrait with tanks and APCs

- The army portrait now shows a combined-arms unit: infantry advancing with a tank and an armored personnel carrier behind them, for Blue, Red and Green.

## Version 0.8.8 — Ctrl+Z undoes End turn in a live match

- In a live match, Ctrl/⌘+Z during the 3 s grace period now undoes End turn, as the Undo end turn button already did. Outside the grace period a seat still cannot undo.
- Tests: behaviour around End turn, Undo, the keyboard table and game changes is now checked in a browser (`smoke/ui-behavior.mjs`) instead of by matching `main.ts` text.

## Version 0.8.7 — Patrol far-end pin

- Patrol marks the far end with a pin over the map (a place icon in a dashed circle), as in the rev 7 design, instead of a small diamond. Taps pass through it to the map, so tapping elsewhere still moves the far end.

## Version 0.8.6 — Escort dims units you cannot pick

- While choosing a unit to escort, every unit that cannot be chosen (enemy units and stale sightings) is drawn at 45% opacity, as in the rev 7 design. Candidates keep their halo; the unit giving the order stays bright.

## Version 0.8.5 — Status strip during Undo end turn

- During the 3-second Undo end turn period, the status strip names the side that moves next, as the header does, and returns to your side if you undo.

## Version 0.8.4 — Attack odds count the damage you saw

- When an enemy unit beats one of yours, you keep the hits your unit landed on it. The Attack card's odds and "Strength up to" use that figure, and the note says how many hits it counts.
- A ship may repair one point a turn in port, so what you saw on a ship counts one less each round. Armies and fighters never repair.
- Damage the enemy took out of your sight is never shown. Works the same in live matches.

## Version 0.8.3 — Rename saved games and keep a copy

- Saved games: **Rename** on every row, including the current game. Enter saves, Escape cancels, and an empty name goes back to the automatic title. Naming the current game keeps it in Saved games.
- **Keep copy** saves the current game as it is now, as a new entry; play continues in the current game.
- Rows wrap their buttons onto a second line when the name needs the room.

## Version 0.8.2 — No health probe on static hosting

- The page checks for a match server only when it has a seat link or the match server served it. GitHub Pages no longer logs a `/match/health` 404 in the console.

## Version 0.8.1 — Forward mail sent to the domain

- The match server can forward mail that Resend receives for `empirata.com` to one inbox. Setup is in `DEPLOYMENT.md`.

## Version 0.8.0 — Rev 7 interface

The rev 7 interface is complete: map-first layout with floating and docked panels, Selection with orders and production, Reports with links, Help that follows focus, targeting previews with Confirm, Attack odds, Undo that respects what you have seen, and a 3-second Undo end turn. The accessibility pass (0.7.79–0.7.84) brings it to WCAG 2.2 AA where a canvas wargame can; [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md) lists the checks, the known gaps and a manual iPad check.

## Version 0.7.84 — Opponent marks on the map

- Your opponent's units and cities carry a small triangle in the top-left corner of their square, so a side never rests on colour alone. Your own side and neutral cities are unmarked. In a live match seated as Red, Blue is the opponent. Observers see the mark on the side they are not viewing (Red when viewing both).
- The strip's map key shows the mark as Opponent from 480 px wide.

## Version 0.7.83 — Owner marks on the map

- Red's units and cities carry a small triangle in the top-left corner of their square, so a side never rests on colour alone. Blue and neutral are unmarked. The strip's map key shows the mark from 480 px wide.

## Version 0.7.82 — Keyboard map cursor

- With the map focused, Shift plus an arrow key (or Shift plus Q, E, Z, C) moves a cursor square; Enter acts on it like a tap. Select any unit or city, set a Move To, Patrol or Escort target and confirm it, all from the keyboard.
- Screen readers hear what is under the cursor: position, terrain, city and units.
- Help lists the new keys for players and observers.

## Version 0.7.81 — Observer controls in the header

- When observing, Play and +N sit in the header where End turn is, so the status line no longer covers the foot of the map.
- Playback progress shows in the strip with a spinner: the phase, the count and the round.
- A message in the status line clears when you next touch the map, and when playback starts.

## Version 0.7.80 — Focus ring, contrast and menu targets

- Every control shows a clear two-pixel focus ring. The map's ring is a light line beside a dark one, so it shows against land, sand and sea.
- Floating panels are 90% opaque with no blur, so player names keep their contrast over bright terrain. With Increase Contrast on, panels, the status line and the target card are solid.
- Field borders in the Game menu and panels are brighter, and every Game menu control is at least 44 px tall.

## Version 0.7.79 — Accessible names and landmarks

- Every control's accessible name now starts with its visible text (Next, Undo, Observe), so speech input and screen readers agree with the screen.
- The page has a main heading, the status strip is a labelled region, and the map states its keyboard controls to assistive technology.
- Opening Help moves focus to the Help panel.
- An automated accessibility check (axe-core) runs with the browser smokes.

## Version 0.7.78 — Undo end turn in live matches

- Live matches get the same three-second grace period after End turn. End turn is sent to the match server only when it runs out, so undoing it sends nothing and the opponent never sees it.
- If the turn stops being yours during the grace period (the match ends, or the opponent resigns), the pending End turn is dropped.

## Version 0.7.77 — End turn grace period is three seconds

- After End turn you have three seconds to undo it, like undoing a sent email. After that the turn is final; there is no later undo.

## Version 0.7.76 — Rev 7 Undo end turn against the computer

- After End turn the computer waits 2.5 seconds before it moves. The status line reads "Turn ended. Red has not moved yet." with an **Undo end turn** button; Undo and Ctrl/⌘+Z do the same.
- Undoing gives the turn back with nothing changed. While the turn is ended you can look around but not give orders.
- Once the computer has moved the turn is final, as before. Live matches and computer-versus-computer games are unchanged.

## Version 0.7.75 — Favicon; browser checks on every pull request

- The page has an icon: a small map with the gold target marker.
- Browser smoke tests now run on Chromium for every pull request, not only after merge. A smaller WebKit check still runs on `main` as a stand-in for iPad Safari.

## Version 0.7.74 — Rev 7 Undo rule: scouting is final

- Undo is cleared by any action that shows you something new: uncharted map, a city you had not seen or that changed hands, or an enemy unit sighted, found again or found gone. That action and the ones before it can no longer be undone.
- Moves over charted ground with nothing new in sight, orders and production changes can still be undone. Combat stays final, as before.
- The Undo button says why it is empty ("the last action showed something new" or "combat is final").

## Version 0.7.73 — Rev 7 observer controls in the status line

- Computer vs computer: *Play* / *Pause* and *+N* moved from Overview to the status line, beside the round progress. Overview keeps the rounds-per-advance choice that sets N.
- Live matches already show the wait in the status line ("Waiting for …"), with no dialog. The observer controls stay hidden there.

## Version 0.7.72 — Rev 7 Attack preview with odds

- Attack no longer fights on the first tap. Choosing Attack in Selection, or tapping an enemy beside the selected unit, opens a card with the odds (*Likely*, *Even* or *Unlikely*), each side's strength and hit damage, and the rule that combat is final.
- The orange *Attack* on the card, or a second tap on the target, fights. Cancel, Esc or another command drops it.
- Odds come from the same rules as combat: per-hit chances from the combat efficiencies and each unit's hit points and hit damage. Enemy damage is hidden except for hits you saw it take in fights with your units (less one a round for a ship, which may repair in port), so their strength reads "up to" and the odds count only what you saw. Army attacks on cities show the capture roll's odds.

## Version 0.7.71 — Rev 7 Game menu: Saved games

- The Game menu has a *Saved games* list. Starting a new campaign or lab scenario, loading a saved game, or importing JSON keeps the game in progress there instead of replacing it. Round-1 games are not kept; Undo still restores them until your first order.
- Each saved game shows its map or scenario, round and the time it was kept, with *Load* and *Delete* (press Delete twice). The game in progress is listed first as *Current*.
- The device keeps the 12 most recent games. *Export JSON* and *Import JSON* moved into the Saved games section.

## Version 0.7.70 — Rev 7 order pickers: direction ring, patrol ends, escort candidates

- Go Direction shows eight buttons around the unit. Tap one to preview that bearing; tap it again, or Confirm, to give the order. The map pans a little if the unit is too near an edge for the ring to fit.
- Patrol marks the near end at the unit and shows both ends on the preview card.
- Escort puts a halo on every unit that can be escorted and names the chosen unit on the card.
- Each order's card explains what the order does. The status line reads "Choose a direction", "Choose the far end" or "Choose a unit to escort".

## Version 0.7.69 — Rev 7 order preview at the target

- Move To, Patrol, Go Direction and Escort now preview in a card beside the target marker: the order, the target square, the unit it is for, turns to arrive when a route is known, and Confirm / Cancel. Tapping the marker again still confirms; tapping elsewhere moves the target.
- End turn is off while an order is being targeted. The status line says that other commands cancel the preview, and keeps a Cancel button.
- The card is an overlay: it never covers the marker and moves no other control.

## Version 0.7.68 — Rev 7 keyboard: Tab is Next, Undo is Ctrl/⌘+Z

- While the map has focus, Tab selects the next unit or city awaiting orders. Shift+Tab leaves the map, and Tab moves on as usual when nothing awaits orders. N still does the same from anywhere.
- Undo is Ctrl+Z (⌘Z on Apple keyboards). The U key no longer undoes.
- Help's keyboard table lists the new keys.

## Version 0.7.67 — Rev 7 Game menu: what happens to the current game

- The Game menu says what happens to the game in progress, next to the button that starts a new one. A local game is replaced and Undo restores it until your first order; a live match stays on the server; a local game stays on the device when you open a server match.
- *Start campaign* is now *Start new campaign*, with the flag icon and at its own width instead of the full row.

## Version 0.7.66 — Rev 7 Help panel

- Help opens as a panel instead of a dialog, and its topic follows the panel you last used: Selection, Reports (also for Overview), or Turns and Undo (from the map or the bottom bar). Each topic links to the other two.
- The keyboard table lists the keys the game handles today. Observers get Help without orders or Undo.
- The status line no longer starts with the "Two fingers to pan and zoom" hint; that text is in Help under Map controls.

## Version 0.7.65 — New high-detail unit and city portraits

- New painted portraits for every unit and for cities and ports, for Blue, Red, Green and neutral. The army portrait now shows an infantry squad instead of a tank.
- Each portrait is 1152 × 384 pixels (768 × 512 for Green), about three times what the Selection panel shows on an iPad, so portraits stay sharp on high-DPI screens at every width.

## Version 0.7.64 — Rev 7 stack picker

- Tapping a city square with units on it opens a picker titled with the city and its coordinates. It lists the city, then your units, then visible enemy units, each with its portrait and a line such as *Blue army · awaiting orders*.
- The picker is for inspecting only: it no longer offers Attack. Attack stays in Selection's Combat group, which already lists adjacent enemy cities. Cancel closes the picker.

## Version 0.7.63 — Rev 7 Overview readouts

- Overview counts (cities, units, visible enemies, awaiting orders) are plain label-and-value rows with hairlines between them, matching Selection.
- *Show order paths* is a checkbox line under the counts, with the box before its label.

## Version 0.7.62 — Rev 7 Reports

- Each report shows its round and kind (*ROUND 18 · COMBAT*), then the text, then a coordinate chip for the first place it names that is still on your map; tapping the chip centres the map there.
- Unit and city names that are still on your map are links with the unit's or city's icon in its owner's colour; tapping one selects it.
- Units that are gone are plain text. Player names (*Blue*, *Red*, *Green*) are bold in their colour.

## Version 0.7.61 — Rev 7 cargo for transports and carriers

- A selected transport or carrier shows **Cargo · 3 of 4**, then one space for each unit its hold takes when undamaged (6 for a transport, 8 for a carrier): filled spaces show the unit aboard, empty spaces are dashed, and spaces closed by damage are striped.
- A line under the spaces says how many it holds, how damage closes spaces, and that it repairs one hit per turn docked in a friendly port.
- The units aboard are listed by name with their icons; tapping a name selects that unit.
- **Load** and **Unload** are order buttons with icons, with a line saying what each does. The Cargo readout row is gone, as the group label now gives the count.

## Version 0.7.60 — Rev 7 Selection for cities

- A selected city shows its picture and name across the top, then its owner, whether it is a port or inland, and a coordinate chip.
- **Producing** shows the unit being built with its icon and *3 of 5 turns*, and a progress bar.
- **Change production** is a grid of eight tiles, each with the unit's icon, name and turns to build; the current one shows the turns left. Inland cities show ships as unavailable, marked *Coastal only*.
- After a switch that throws away progress, the panel says so (*Army progress discarded (3 of 5 turns).*) next to an Undo button, which brings the old unit and its progress back.
- The production drop-down is gone.

## Version 0.7.59 — Rev 7 Selection for units

- A selected unit now shows its portrait across the top of the Selection panel with its name over it, then one line with its owner, kind and order, and a coordinate chip that centres the map on it.
- Moves left, damage, fuel and cargo read as plain rows of label and value instead of boxes.
- Orders sit in two rows of four, each with its icon over its label: Move To, Sentry, Skip move, Go Home; then Direction, Patrol, Escort, Clear.
- When an enemy unit, or for an army a city it does not own, is next to the unit, a **Combat** group appears apart from the orders, with one Attack button per target (for example *Attack Red army · 10, 25*). Attack does what tapping that square does; combat is final.
- The panel no longer repeats instructions that belong in Help.

## Version 0.7.58 — Unit names in movement reports

- Reports about standing orders now name the unit, for example *Blue 104th Infantry Division: no safe route; standing order cleared.* They used to show an internal id such as *u104*. The name is a link that selects the unit and centres the map on it.
- Older saves keep their old report text; those lines now show the unit's name too, or *A unit* when the unit is gone.

## Version 0.7.57 — Rev 7 dock

- On screens 1024 px wide and up, Overview and Reports dock in a solid column at the left of the map, Overview above Reports. The map narrows beside the dock instead of sitting under the panels. Narrower screens keep floating panels.
- The dock follows one rule: it shows while Overview or Reports is open. **Hide dock** at the top of the dock closes both; the Overview or Reports button brings the dock back.
- Selection still floats at the top right of the map, in the same place whether the dock shows or not.
- When the map changes width (the dock appears or goes, the screen rotates, the window resizes), the map keeps the same place at its centre and the same zoom.

## Version 0.7.56 — Rev 7 floating panels

- Selection, Reports and Overview now float over the map instead of sitting in a sidebar, so the map always uses the full width of the screen.
- Wide screens can show all three at once, each in its own corner: Reports at the top left, Overview at the bottom left, Selection at the top right. Opening or closing one never moves another.
- Phones show one panel at a time, filling the map; opening a panel closes the one that was open. The first visit on a phone starts with the map and every panel closed. Open panels are remembered.
- Each panel has a gold title with a Close button. Long content scrolls inside the panel, with a fade on the edge where more is hidden.
- Panels are 80% opaque with a blur behind them, and solid when the system asks for reduced transparency. They step aside while an order is being targeted, so the map stays in view, and come back after Confirm or Cancel.
- Overview now holds the computer-vs-computer controls and the game result. "Include lab messages" moved into Reports.

## Version 0.7.55 — Rev 7 status line and strip

- One status line at the foot of the map now carries messages, order targeting (with Confirm and Cancel), computer turns and waits. It replaces the order banner at the top of the map, the busy box in the corner and the message row under the map.
- Every wait shows that something is happening: a spinner when the length is unknown (the opponent's turn, the computer's reply), and a progress bar with the count when it is known (advancing rounds).
- A thin strip above the bottom bar shows the map key and the round with whose turn it is, for example *Round 18 Red turn · waiting*. Narrow phones show *R18 Red*.
- The round and side left the header; the map toolbar and the "Needs orders" chip are gone (End turn and Next carry the counts). Show order paths is now a row in Overview, and the current game's name is at the top of the Game menu.

## Version 0.7.54 — Rev 7 bottom bar

- Fit, Zoom, Center, Undo and Next now sit in a bar along the bottom of the screen, with icons and words. Next shows how many units and cities await orders.
- Selection, Reports and Overview buttons open and close those panels. A closed panel keeps its place, so nothing else moves.
- Wide screens show the bar in one row. Phones show two rows: map and turn controls with the icon over the word, then the three panel buttons.
- Undo and Next stay in place when they do not apply, such as while observing; they are dimmed instead of hidden.

## Version 0.7.53 — Rev 7 header

- The header keeps four fixed slots: wordmark, Game, Help and End turn. Next round is now End turn, with a count of units and cities awaiting orders.
- When End turn does not apply, its slot shows the state instead: whose turn it is in a live match, or Observing for computer vs computer.
- Help opens a list of map and keyboard controls.
- Every header control is at least 44 px tall on phones.

## Version 0.7.52 — Rev 7 fonts

- Controls and values use Iosevka; sentences use Iosevka Etoile. Both ship with the game under the SIL Open Font License.

## Version 0.7.51 — Rev 7 palette

- Colours now follow the rev 7 design tokens. End turn and other primary buttons are gold outlines; pressed toggles share one style.
- Layout is unchanged.

## Version 0.7.50 — Seat links and turn notices by email

- A player who enters an address gets their seat link right away, then a notice when their turn starts.
- The match server can send through Resend. Setup is in `DEPLOYMENT.md`.

## Version 0.7.49 — Local play on a match server, and leaving a match

- A page served by a match server now plays local games, including Computer vs Computer, until you join a match.
- **Game → Leave match** returns to your local game. Leaving is not resigning; your seat link returns to the match.
- Starting a Computer vs Computer game during a match asks you to leave first.
- Diagnostics say when no match is joined.

## Version 0.7.48 — Map gestures, order banner, and order status

- On touch screens, two fingers pan and zoom the map. One finger only taps. A mouse drag still pans.
- The Move To, Patrol, Go Direction and Escort banner is a short bar at the top of the map.
- Each turn starts on the first unit, or else city, that lacks orders. A badge on the map says what still needs orders, or that all orders are given.

## Version 0.7.47 — Live match diagnostics

**Game → Copy diagnostics** makes a report of this browser's connection history and the server's entries for your seat. Outside dev mode, seat links and emails keep only their first and last three characters.

## Version 0.7.46 — Live matches recover after disconnects

An open match reconnects after a connection drops or the browser returns to the foreground. It loads your current seat view automatically, including turns that passed while you were away.

## Version 0.7.45 — A live match reconnects

When the connection that announces turns drops or goes quiet, the page opens it again and reloads the seat.

## Version 0.7.44 — A live match ends the turn in place

When this page is talking to a match server, Undo stays in the toolbar and cannot be clicked. While you wait, the End turn slot shows whose turn it is. Import, export, and the lab list leave the Game menu. Zoom stays where it was. A page with no match server is the solo lab, as before.

## Version 0.7.43 — The Game menu offers Classic DOS only

The Computer opponent control stays in the Game menu and lists Classic DOS. Grade 1 and grade 2 remain beside it. A new campaign cannot select Modern. A save that already uses the frozen modern executor keeps it, and so do rules-lab fixtures that omit `aiPolicy`.

## Version 0.7.42 — A ship left in port repairs when the phase ends

A damaged ship that is still on an owned coastal city when its side's movement ends repairs one point. A ship that already docked this phase is left alone. The turn does not repair anyone at the start.

## Version 0.7.41 — The classic scan starts at a random slot

Each classic movement scan, including the one that retries a stay, starts at `rand() %` the unit high-water mark and walks forward from there. A hole below the highest slot stays in that count.

## Version 0.7.40 — Each classic step asks for a new order

A classic computer unit that takes a step asks the order tick again while move points remain. A stay does not take another square. Reaching a destination with a point left can spend that point on the next order.

## Version 0.7.39 — A classic stay gets one more activation

A classic computer unit that stays while it still has move points is activated once more after the rest of the scan. A unit that already spent its allowance is left alone. The second wave runs the order tick again.

## Version 0.7.38 — Classic activations spend the rest of the move

A classic computer unit that takes a step keeps stepping while it still has move points. The order tick still runs once for that activation. A stay does not take another step. Armies still move one square.

## Version 0.7.37 — Overload keeps the higher DOS slot

A new unit takes the lowest free DOS slot. When a ship is overloaded, cargo in higher slots stays aboard and a unit that reused a low slot is lost first. A human classic city still stops the scan once the ship is full.

## Version 0.7.36 — Human overload scan stops on a city at capacity

A human classic move that overloads a ship on a city square keeps every army aboard once capacity is filled. The scan stops instead of destroying lower slots. CvC and computer moves still drop surplus cargo.

## Version 0.7.35 — Classic AI charges unused fighter moves when an activation ends

A classic computer fighter burns its unused move points as loiter fuel at the end of its activation, not only when the turn ends. Human turns and Skip still settle unused moves at end of turn. An owned city and a carrier still skip the burn.

## Version 0.7.34 — A launch onto a foreign city loses the fighter

A fighter that leaves a carrier for a city it does not own is removed. The city is not captured. A square that already holds a unit is still refused. An owned city still refills the tank.

## Version 0.7.33 — A fighter is lost over a foreign city

A fighter that moves or stays on a city it does not own is removed. The city is not captured. An owned city still refills the tank.

## Version 0.7.32 — City assaults use the DOS remainder

An army captures a city when its combat efficiency is at least the draw modulo 100. A remainder of 0 is a capture even at efficiency 0. The computer grade factor is not part of this roll.

## Version 0.7.31 — Classic grade 2 ships react before they look ahead

A grade 2 ship checks the neighbor masks before it looks two steps into uncharted water. A hit takes that step. A miss can still look, and it does not check the masks again. A ship sailing home still skips the attack. Grade 1 still looks first.

## Version 0.7.30 — Classic armies aboard a transport take the boarding chain

An army that has already boarded is activated with the transport glyph. Open sea keeps it aboard. Next to land, the same city task and uncharted-land wander can step it onto the shore.

## Version 0.7.29 — Classic transports measure a sealift by the sea path

A loaded transport still looks at Chebyshev distance first. The city it keeps is the one whose sea path is no longer than that running best, and the best becomes the path length minus one. A nearby city behind a wall loses to a farther city with a short lane.

## Version 0.7.28 — Classic ships look two steps out before they react to a neighbor

A ship that already has a heading checks that heading's family first. The first sea step whose square two steps farther is still uncharted becomes the move, and the usual attack or turn-away does not run. A ship sailing home, a transport on a city sail, and a carrier that has not yet counted a fighter keep the heading they already had.

## Version 0.7.27 — Classic armies drop a boarding wait when they are standing on a transport

An army waiting for a transport leaves that wait when a transport is on its square. The chart glyph there is a transport. Out at sea, with no land or city beside it, the army stays put and does not claim the transport again. Next to land it looks for a city, and it wanders only when uncharted land is still two steps away.

## Version 0.7.26 — Classic fighters follow a remembered army when the coin says so

A full fuel tank still misses the empty 10-slot list and draws `rand() % 3`. Remainder 2 wanders. Remainder 0 flies to the first remembered enemy army inside the halved fuel radius. Remainder 1 looks for a carrier and a city first, and takes that army only when both miss. A tank under 20 skips the draw, and it takes a remembered army only after the carrier and the city both miss.

## Version 0.7.25 — Order paths in the lab

Selecting a unit draws its route. In the lab, Order paths on the map key also marks every visible destination, and it starts on. Computer vs computer keeps the selected route when that destinations box is off. Changing the selection drops the previous route immediately.

## Version 0.7.24 — Classic cities drop a long build when a remembered army is close

A city that is already building something other than an army switches to an army when a remembered enemy army can reach it and a new army would be done first. A build that is closer to finished than a fresh army stays on its current unit. An army that is already in the factory stays there.

## Version 0.7.23 — Classic cities build an army when a remembered army can reach them

A classic city switches to army production when any square in its remembered-army list has a land path to that city. The list is the twenty squares where enemy armies were charted. A charted ship or fighter does not count. The square still counts after that army has moved on, until the list drops it.

## Version 0.7.22 — Classic armies step around a ship they cannot walk to

When the land path to a waiting transport fails, the army still takes one step toward that ship if the chart allows it. A straight step onto charted sea tries the two neighboring compass points, and that try uses one random draw. An adjacent ship on charted sea still leaves the army where it is. The wait is dropped either way, and the transport still sails to the army.

## Version 0.7.21 — Classic empty transports look for an inland army city

An empty transport searches its own cities that are building armies and have no charted sea beside them. It sails to the closest one it can reach, unless a remembered enemy army is already close to that city. When none qualify, it picks a new wander heading every turn.

## Version 0.7.20 — Classic armies walk toward the transport they are waiting for

An army that has claimed a transport steps toward it across charted land. It stays put when it is already on that square. When the ship is on charted sea, or no land path reaches it, the army drops the wait and looks for other work next turn. The transport still sails to the army.

## Version 0.7.19 — Classic carriers leave a station that has no charted city nearby

A carrier that has reached its station stays there while a city it has charted is within 6 squares. A city it has always owned does not count. When none are close enough, it leaves and looks for new work.

## Version 0.7.18 — Classic armies remember enemy armies they have seen

Charting an enemy army stores that square in a list of twenty. The list fills from the end. A square already stored is left alone, and a full list drops the oldest square to make room at the front. An army with no city to take walks to the first remembered square within 12 that it can reach. Standing on a remembered square forgets it.

## Version 0.7.17 — Classic loaded transports wander when both searches miss

A loaded transport that cannot find a city and cannot find an uncharted square sets sail order 3 and a wander heading. The next time both searches miss, it keeps that heading and keeps wandering. Charting a foreign city within 10 squares still clears the wander.

## Version 0.7.16 — Classic computers remember which cities they have charted

Each classic player keeps a word for every city. The word stays 0 until that player charts the city while someone else holds it, and then it becomes 1. Charting it again does not reset exploring transports. Capturing the city sets the capturer's word back to 0, so the next time it is seen in foreign hands the reset runs again. Another player's word is left alone.

Grade 2 will not send another army once the word reaches `(120 − combat efficiency) / 10`. A send that is accepted adds 1. A loaded transport uses `120 − combat/10` for a neutral city and `180 − combat/10` for an enemy city, and a successful sail adds the armies aboard. Grade 1 has no cap. Each later turn adds 1 again for an army still on that city order, and adds the cargo again for a transport still sailing there. The next assignment is what the cap turns away.

A ship sailing to a known city skips a city whose word is still 0. A city this player has always owned stays at 0, so that scan no longer heads for it.

## Version 0.7.15 — Classic ships sail to a known city

A classic carrier whose station probe and ship hunt both miss, and a classic warship whose hunt misses on an odd coin flip, sail to a known city that is not neutral. Grade 2 still flips that coin. Its ship mask will not enter the coastal water beside a city, so the call usually finds nothing. The scan walks cities from the last toward the first. A nearer city replaces the choice only when a charted sea square sits beside it and the sea path is no longer than the best so far. The ship's own city is dropped when it is still more than 10 squares away. Any city is dropped once the ship is next to it. Until then the ship keeps the heading.

## Version 0.7.14 — Classic fighters home onto a carrier

A classic fighter that is choosing a new order can home onto an own carrier. The carrier's count word, which starts at `-1`, becomes `0` for the first fighter and goes up from there. The fighter remembers that carrier. While the carrier is still ours and the fuel covers the distance, the fighter flies toward it and lands when the step reaches the carrier's square. Landing does not lower the count.

A full tank flips a coin (`rand() % 3`) first. Remainder 2 wanders instead. The other remainders, and any tank under 20, look for a carrier. Grade 2 looks before it looks for a city, and it will not stay with a carrier that is repairing or whose count is already above the carrier's remaining hit points. Grade 1 looks for an own city first. A city it can reach clears the home and lowers the carrier's count. A full tank ignores an own city that is 5 or closer.

The remembered enemy lists a full tank would search are still empty, so that coin is the only stand-in.

## Version 0.7.13 — Classic carriers station near a fighter city

A classic carrier that is choosing a new order looks for an own city set to build fighters (`E06 == 1`). The scan walks cities from the last toward the first and keeps the strictly nearer one. When that city is more than 10 squares away, the carrier draws up to 20 sea tiles in a 21 by 21 window around it (`0x1D452`, `n=10`) and sails to the first one it can reach. Reaching that tile makes the carrier hold. A charted land tile or a city at the goal makes it choose again. If the window misses, it hunts a remembered enemy ship and sails there the same way.

Until a fighter homes to the carrier, the `180C` word stays at its spawn value of `-1`, so the city scan runs. On grade 2 the next activation clears that order and the carrier chooses again. Grade 1 keeps the order.

Not in this pass: the fighter actually storing the carrier's index, and the untraced call `0x1DC3C` that DOS tries after the hunt misses.

## Version 0.7.12 — Classic grade 2 assigns ship escorts

On grade 2, a battleship, a loaded transport, or a carrier that is choosing a new order calls DOS `0x1D6AA`. The nearest own destroyer, submarine, or cruiser that is idle, wandering, or sailing a loaded-transport order is told to escort that ship. A tie keeps the later ship. Each assignment adds that escort's remaining hit points to a tally that never goes back down. A battleship or loaded transport stops at 2. A carrier stops at 5.

Grade 1 does not call this. A carrier that is already wandering, a transport that is already sailing, and an empty transport do not either. The carrier's station order is still not in this pass.

## Version 0.7.11 — Classic ships repair at one pinned city

A classic ship at half strength or worse, other than a loaded transport, sails for the nearest friendly city (`1D09:07B2`, DOS order 8). That city stays the destination. A closer city that appears later does not replace it. The ship keeps the order while it is in port, repairing one point each turn, and only chooses a new order on the turn after it is fully repaired.

An empty transport no longer drops that repair order at the start of its activation. Fighter fuel and a human Return Home order still head for the nearest friendly city without pinning one.

## Version 0.7.10 — Classic warships hunt a remembered enemy ship

A classic player keeps the five most recent places it saw each enemy ship type (DOS `0x1EB32`). When a destroyer, submarine, cruiser, or battleship is choosing a new order, it sails toward the remembered square its hunt mask accepts that it can reach by the shortest sea path (`0x1DE2A`). A destroyer or submarine hunts a destroyer, transport, or submarine. A cruiser also hunts cruisers and carriers. A battleship hunts every ship type. The same path length does not replace an earlier choice.

The hunt is checked before the grade-1 escort attachment. On grade 2 an escort that is already underway is left alone. Reaching the square ends that order, and the ship chooses again.

Not in this pass: the carrier's own hunt, which DOS turns into a station order after the carrier's station search. Armies and fighters are not stored in this list.

## Version 0.7.9 — Classic warships escort a reachable transport

On grade 1, a destroyer, submarine, cruiser, or battleship that is choosing a new order runs DOS `0x1DD44`. It draws one random unit slot and takes the first own transport it can reach by sea, then escorts that ship for the turn. The escort does not stick: grade 1 throws the order away on the next activation and chooses again. A warship that is already wandering keeps wandering until that heading leaves the map.

On grade 2 the computer does not call `0x1DD44`. An escort it already has lasts until that transport is gone.

Not in this pass: `0x1D6AA`, which assigns a nearby idle destroyer, submarine, or cruiser to guard a transport or carrier up to a strength limit.

## Version 0.7.8 — Classic ships attack or veer when an enemy is alongside

A classic ship that already has a step now checks the DOS contact masks (`0x4A2A`, table `DS:4BD0` / `DS:4BDC`). An attack hit replaces the step: a destroyer closes on a fighter, destroyer, transport, or submarine; a cruiser or battleship closes on anyone; a carrier closes on a transport. A turn-away hit faces that neighbor and then turns three to five compass steps away (`rand % 3 + 3`) before the move is legalized. Grade 1 is the default. On grade 2 a ship sailing home does not take the attack step.

A transport never attacks. It veers away from anything that is not another transport. Ships still ignore a fighter sitting on land.

Not in this pass: the eight-direction helper `0x1DF56` and the explore probe that DOS can run before these masks on grade 1.

## Version 0.7.7 — Claimed armies leave Sentry when the transport is gone

A classic army that sent a transport to pick it up stays on Sentry only while that ship is still its own, empty, and waiting (DOS `0x3E7C`). If the transport is destroyed, loaded by someone else, or sent on another order, the army goes back to its city task or wander on that same turn.

The first time a player charts a neutral or enemy city, own transports that are exploring within 10 squares (DOS order `0xD`, and order 3 when it is used) drop that sailing order and choose again (`0x1E901`). An objective order (`0xB`) is left alone.

The army still waits where it is: DOS would also path it toward the ship (`0x45E4`), and that picker is not modelled. The transport still comes to the army. Grade-2 caps and the per-city tally are still not modelled.

## Version 0.7.6 — Classic armies claim waiting transports (staged)

A classic army that has no city task now does what DOS `0x1F6AA` does: it picks a random unit slot, scans all units once for an **empty own transport within 10 squares**, sends that transport to the army's square and goes on Sentry. The transport sails to the army, loads it with Load Ship, and then continues with its cargo. A loaded transport with no sailing order flips a coin (DOS `0x1D114`) between heading for the nearest known neutral or enemy city and exploring a random uncharted square. This replaces the old rule that an army could only board a transport already adjacent in port.

Staged: the claim release if the transport is lost, grade-2 caps and the per-city tally are not modelled. In 3-seed runs continents are mixed and islands are still weaker than before, because each sortie carries one army that lands alone. Trace: `agents/alg-ai-001-transport-boarding-trace-2026-11-27.md`.

## Version 0.7.5 — Quieter reports

- Reports now hide developer notes (computer-player objectives and lab descriptions). Tick **Lab messages** above the list to show them; the choice is remembered in this browser.
- The map and view are rebuilt once per action instead of twice, and redraws wait for the next frame.
- `npm start` serves SVG files with the right type, and `HOST=0.0.0.0 npm start` allows testing from another device.

## Version 0.7.4 — Map stays drawn at any zoom

- **Bug fix:** at maximum zoom the terrain disappeared and only units and cities were drawn. The cached terrain layer was sized to the current zoom and passed the browser's canvas size limit.
- The terrain layer is now built once at the atlas's native 32 px per tile (3200×1920, about 6.1 megapixels, inside iPad limits) and drawn scaled: crisp when zoomed in, smoothed when zoomed out. Zooming no longer rebuilds it.
- When your knowledge of the map changes, only the changed squares and their neighbours are redrawn, instead of the whole layer on every refresh.
- Fog is a 100×60 image scaled up instead of up to 6,000 rectangles; the grid is one path over the visible squares.

## Version 0.7.3 — Classic armies move like DOS

Classic computer armies now follow the DOS army routine instead of heading for any known enemy city:

- **City tasks.** On alternate turns per army, the computer picks a random starting city and sends the army to the first **known neutral** city within 12 squares (20 on grade 2) that it can reach over land or unexplored ground. The task ends when the city is taken or becomes unreachable.
- **Every move** an army first steps into an adjacent city that is not its own, then toward uncharted land two squares out, then onto an adjacent enemy army, fighter, destroyer or transport. Otherwise it follows its task or keeps wandering.
- Enemy cities are attacked when an army is next to one; armies no longer path across the map toward them.

In 3-seed computer-vs-computer runs this expands faster on continents. On islands it can stall until transports carry armies, because DOS-style transport boarding within 10 squares is not modelled yet. Trace: `agents/alg-ai-001-army-reissue-trace-2026-11-26.md`.

## Version 0.7.2 — Classic resignation counts neutral cities

A classic computer offers to resign only when **its cities plus neutral cities** number fewer than a quarter of all cities, rounded down (`floor(n / 4)`). Previously neutral cities were ignored and a fractional quarter was used, so a computer could offer to resign while most of the map was still unclaimed. This matches DOS `0xDF58`, which zeroes the neutral tally and adds it in (`agents/alg-ai-004-resign-accept-effects-trace-2026-11-25.md`). The other conditions (one human, two sides left, after round 100, offered once) are unchanged.

## Version 0.7.0 — Interface review (Raskin principles)

- **Visible, cancellable orders.** Move To, Go Direction, Patrol and Escort show a banner on the map with **Confirm** and **Cancel**. The first tap previews the path; tapping the same square again, or Confirm, gives the order. Escape also cancels.
- **Undo.** **↶ Undo** (or `U`, ⌘/Ctrl+Z) reverses your moves, orders and production changes within the turn. Anything that rolls dice (combat) clears the undo history. Starting a new game or scenario no longer asks for confirmation: Undo restores the previous game.
- **Reports name things and link to them.** Reports show unit and city names, never internal IDs (lost cargo is now named too). Tap a name to select the unit or city and centre the map on it.
- **Feedback near the map.** Messages appear in a strip under the map instead of the page footer. Recent combat is marked on the map, and cities producing nothing get a dashed ring.
- **Awaiting orders.** The Overview shows how many units and cities need orders; **Next ▸** (or `N`) steps through them.
- **Layout.** 44 px touch targets for orders and map controls; the most common orders come first; the Reports list fills the sidebar; the Game menu puts Start campaign under its settings and the Lab scenarios last; computer-vs-computer games hide the controls that do not apply.

## Version 0.6.21 — Faster AI turns (city index)

`getPlayerView` now builds a cell → city index once per call instead of scanning the city list for each of the map's cells. Same results: the first city listed at a cell still wins, and saves and RNG draws are byte-identical (golden parity check, seed 17, 150 rounds). Measured on a 2-vCPU VM (Node 22, mean of 2 runs): classic AI games **2.3–2.4× faster**, modern AI **1.3–1.4× faster**.

## Version 0.6.20 — Idle ships and fighters drift like DOS

An idle classic ship or fighter that is still following its wander heading now takes the DOS order 3 tick (`0x3F64` → `0x3F0C`) before the legal-direction sweep: one `rand()` per move, and on `% 16 == 0` the heading turns one step around the compass ring (direction set by unit parity). The move that first rolls a heading takes no tick; an off-map neighbor skips the draw and rolls a fresh heading; a fighter at or below its fuel threshold takes no draw. Armies are unchanged. Trace: `agents/alg-ai-001-order3-45a2-trace-2026-11-24.md`.

## Version 0.6.19 — Faster terrain drawing

The terrain sprite atlas (`terrain-atlas.svg`) is rasterized to a bitmap canvas once when it loads. Tiles and coast overlays are stamped from that bitmap instead of re-rasterizing the SVG's vector paths on every `drawImage`, and the per-tile `save()`/`restore()` is replaced by toggling only `imageSmoothingEnabled`. A full terrain layer rebuild drops from seconds to tens of milliseconds; artwork is pixel-identical. No gameplay change.

## Version 0.6.18 — Classic DOS compass ring and idle units

Classic AI direction sweeps, blocked-bearing turns and Random turns now rotate around the **DOS compass ring** (E, NE, N, NW, W, SW, S, SE from table `2E32:6300`), not Empirata's row-major `directions` order. The top-rim "start south" heuristic from v0.6.10 is removed: DOS `0x4C52` has no rim special case.

Units with **None** no longer march north. Matching DOS (`0x3E00` → `0x4462` → `0x44EA`), an idle army garrisons its city unless uncharted land lies two squares out (`0x485E`), and otherwise wanders with a DOS-weighted random heading that hugs walls (`0x4836`, `0x4542`). Idle ships and fighters roll a heading the same way. Saves gain an optional `classicWander` unit field. Traces: `agents/alg-ai-001-compass-order-trace-2026-11-24.md`, `agents/alg-ai-001-none-order-trace-2026-11-24.md`.

## Version 0.6.17 — Escort station random window (`1D09:03C2`)

`classicEscortStationCandidates` runs up to **20** probes in a **7×7** window (`n=3` at `0x46C2`): two `rand15` draws per probe, first **reachable** chart tile wins (`1A9E:006C`). Trace: `agents/alg-ai-001-03c2-rand-tile-2026-11-23.md`.

## Version 0.6.16 — Escort station first-hit (`1D09:03C2`)

`classicEscortStationCandidates` walked **eight chart directions** and picked the first **reachable** neighbor (`1A9E:006C`), replacing the prior **[T]** lexicographic rank.

## Version 0.6.15 — ALG-012 patrol / wait wake

Adjacent fresh enemy contact clears **sentry**, **patrol**, and **skip** (wait) to `none`, matching DOS wake-set **[D]**.

## Version 0.6.14 — ALG-AI-004 resign bookkeeping doc

Documented accept/decline elimination bookkeeping vs `0xDF58`; regression lock on `gameOutcome` after resign accept.

## Version 0.6.13 — Escort stationing `1D09:03C2`

Classic escort ranks **chart-passable** tiles beside the target (behind bearing, sea openness) via `classicEscortStationCandidates`.

## Version 0.6.12 — Escort close-range `0x4600`

Within Chebyshev **3** of the escort target, classic escort pathing follows the target’s standing order (`move-to`, `go-home`, etc.) before generic station-ring routing.

## Version 0.6.11 — Islands rim regression guard

Held-out save `tests/fixtures/islands-rim-round-376.json` (seed 3898486421) asserts classic AI unstucks east-rim `none` warships after lab rounds.

## Version 0.6.10 — Classic map-rim wander (ALG-AI-001)

Ships with **none** / **random** on the playable border rotate bearing when all neighbors are blocked; top-rim **none** defaults bias south instead of illegal north steps.

## Version 0.6.9 — Classic chart passability for AI movement

Classic route step and legal direction use **PlayerView chart cells** + mask bytes (`classicTilePassableChart`), not omniscient terrain.

## Version 0.6.8 — Classic DOS production + masks + grade combat

**ALG-AI-002:** `0x30EB` inventory, **`0x3B45` / `0x393A`** production tree ([D] Raiden #163). **`0x3ADC`** stale+fresh threats (#161). **ALG-AI-001:** 34-byte passability masks in pathfinding (#163). **ALG-AI-003:** classic `840` combat factors. Handoff: `agents/local-agent-handoff-dos-ai.md`.

## Version 0.6.7 — Classic `0x3ADC` tracked threats **[D]**

Invasion-threat slots are **stale + fresh chart coordinates** (~20 ring). Raiden static pass: `agents/alg-ai-002-3adc-slot-trace-2026-11-17.md`.

## Version 0.6.6 — Spectator Blue + Red intelligence

Computer-vs-computer observer mode defaults to **Blue + Red intelligence** (union of both private charts on one map). Per-round viewpoint alternation removed.

## Version 0.6.5 — Classic move-to reissue (`0x4462`)

Classic armies, fighters, and ships reissue **Move-To** before direction pick per DOS step 4 staging.

## Version 0.6.4 — Classic offshore sealift

Classic transports stage at friendly ports, sail toward **charted** neutrals/enemies that armies cannot reach over land, and **disembark** for existing conquest logic (`classic-amphibious.ts`).

## Version 0.6.3 — Classic land conquest staging

Classic armies path to charted neutral/enemy cities (ALG-AI-001 expansion staging) instead of wandering with **None** forever.

## Version 0.6.2 — Classic inland production + spectator Play

Classic AI no longer assigns ships at inland cities (which aborted CvC **Play** when the first transport was ordered). Spectator autoplay recovery from v0.6.1 remains.

## Version 0.6.1 — Spectator autoplay recovery

Computer-vs-computer **Play** resumes correctly after an interrupted turn (for example tab switch or pause mid-round) and no longer stops silently on the next round.

## Version 0.6.0 — Classic DOS default opponent

New campaigns default to **Classic DOS grade 1**; **Modern (experimental)** remains in the Game menu. Saves and rules-lab fixtures without `aiPolicy` still use modern (legacy compatibility).

## Version 0.5.6 — Classic production invasion threat (`0x3ADC`)

Classic DOS city production checks **path-reachable enemy locations** on the faction chart and commissions **army** when an invasion corridor exists (slice **D** / ALG-AI-002).

## Version 0.5.5 — Spectator fog refresh

Computer-vs-computer observer mode with “show entire map beneath fog” now rebuilds the **75% / 52%** fog overlay when units move (visibility still follows the selected faction).

## Version 0.5.4 — Classic AI escort, masks, load-ship

Classic DOS activation pass: **escort** stationing, **ship-B** coastal-sea mask (grade 2), empty-transport order cleanup, **load-ship** units hold still for loading.

## Version 0.5.3 — Campaign classic AI policy selector

New campaigns can choose **Modern (experimental)** or **Classic DOS** with **grade 1 / 2** in the Game menu. The choice is stored on `Game.aiPolicy` and in JSON saves.

## Version 0.5.2 — Classic resign UI and staged DOS AI

Classic-policy games can show a **resignation** accept/decline dialog; accepting transfers computer cities and removes their units. Staged **classic DOS** AI is the **default campaign opponent** (v0.6.0). The Game menu offers Classic DOS grade 1 or grade 2. A save that already uses the frozen modern executor keeps it until a new campaign.

## Version 0.5.1 — Random seeds and map recipes

The Game menu can start campaigns with **preset**, **custom**, or **random-on-start** seeds. Copy / export / import a small **map recipe** JSON to reuse a layout+generator+density+seed without a mid-game save. Full **Export JSON** still saves the entire game (filenames include the seed when present).

## Version 0.5 — Organic campaign maps

Campaign games can opt into **organic-v1** seed-deterministic worlds (noise coasts + playability checks) alongside the legacy **ellipse-v1** study generator. City density may be sparse (~12) or standard (~64). Close Quarters remains the default interactive skirmish.

### Version 0.4 — First genuinely interactive skirmish

**Close Quarters** uses actual randomized encounters, **not** buttons that prescribe who wins. Its layout is an original, intentionally compact fixture rather than a historical Interstel opening.

- **Combat:** select a blue unit, then tap an adjacent red unit. Each hit is assigned by the probability described in the Interstel 2.05 manual; damaged units retain their damage, and a fight destroys one participant. Unit type determines damage per hit.
- **Conquest:** select a blue army, then tap a nearby neutral city. At normal combat efficiency, the capture attempt has a 50% chance of success. A victorious army becomes the city garrison and is removed from active units; a defeated army is also removed.
- **More armies:** two additional blue armies are positioned within assault range of the frontier city, allowing retry/testing without immediately rebuilding or restarting the world.
- **Naval combat:** a blue destroyer is adjacent to a red submarine. Destroyers detect submarines; submarines inflict 3 damage per hit.
- **Opponent response:** after you select **End turn**, a preliminary red computer opponent makes legal moves and may attack/capture. It sees only its own faction's visible or remembered information; its *strategy* is not a claim of original AI parity.
- **Production and saves:** city unit production, fog of war, local saves, JSON import/export, map pan/zoom, keyboard and iPad touch control remain available.

### Try it on an iPad

1. Open **https://meadestreet.github.io/empirata/** in Safari.
2. Press **New skirmish** to replace an older saved scenario (export your save first if needed).
3. The blue army is selected. Tap the adjacent red **A** to fight, or select one of the other blue armies and tap the nearby gold city to attempt capture.
4. Select the blue **D**, then the adjacent red **S**, for naval combat.
5. Press **End turn** to give the computer opponent a turn and reset your own units' movement.

**There are no scripted win/loss buttons.** The combat results are random but **reproducible from saved game state**, which is valuable for diagnosing bugs.

### Historical fidelity and its limits

The Interstel 2.05 manual explicitly explains that damage is awarded by repeated weighted hit rolls, with equal (50/50) hit allocation for two normal-efficiency opponents. Cities use the attacker's combat efficiency to determine capture, which is 50% at the ordinary setting. Higher efficiency weights combat-hit allocation; hit **damage** remains unit-specific.

We follow those **documented odds**, but the original DOS PRNG, seeding, and sequence of calls have not been verified from the executable. Empirata uses a local seeded xorshift RNG, so its random outcomes are **not guaranteed to match the original executable turn-for-turn**. This is a known fidelity gap, not a gameplay-enhancement rule.

Other remaining limits: simplified red AI; unfinished troop transport/carrier loading, automatic standing orders, and victory conditions; historical maps not imported; exact production timing and some submarine detection details still need executable confirmation. The old “Original test map” remains available as a passive rules test fixture.

## Campaign map generators

The engine has two seed-deterministic generators. Games are started on the first only (since 0.13.19):

- **organic-v1** — value-noise fBm with domain-warped coasts, playability validation (land fraction, ocean connectivity, lake-port ban), and city density **sparse (~12)** or **standard (~64)**.
- **ellipse-v1** — legacy random ellipses. Retired from play; kept in the engine as the default for older tests and frozen evaluation baselines, and so that older saves and recipes still read.

Seeds may be a custom integer or **random on start**. Lab fixtures live under **Game → Lab**. Use **Copy map seed** / **Export map recipe** to reuse a world; import a recipe to fill the menu without auto-starting.

Organic maps are Empirata lab geography, not Interstel `.MAP` / editor parity. See [playability checklist](docs/evaluation/mapgen-playability.md) and [`.MAP` research note](docs/INTERSTEL_MAP_FORMAT_RESEARCH.md).

```bash
npm run build && node scripts/preview-organic-maps.mjs
```

## Current logistics work (in development)

The source now contains **troop transport embarkation/landing** and **carrier fighter boarding/launching**, including cargo movement with ships, friendly-port unloading/refueling and cargo losses on ship destruction. Close Quarters has friendly transport/army and carrier/fighter pairs for hands-on use once the latest browser bundle is deployed.

To try the controls in an updated build: select an army and tap an adjacent friendly **T** to board; select the **T**, then a listed embarked army and tap adjacent land to disembark. For aircraft, select a fighter and tap an adjacent friendly **V** to board; select its cargo fighter and tap an empty adjacent square to launch.

**Verification note:** These mechanics and their tests have been committed to the source repository, but the current GitHub Pages build has not been independently confirmed to include them. Original-DOS loading-order, fuel timing and carrier cargo-loss selection still need reference comparisons.

## Development

The site is entirely static. CI builds and tests the site folder `dist/` (page, styles, scripts, art and fonts), packages that exact folder, and deploys it to GitHub Pages only after verification succeeds on `main`. Pull requests test and package the site without deploying. The checked-in root bundle is not the deployment source.

**Hosting setup:** In repository **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**. This replaces branch-based publishing. After merging, confirm both the `verify` and `deploy` jobs succeed before treating the live site as updated. A manual workflow run on `main` can retry deployment; it reruns verification first.

To work locally:

```bash
npm run build
npm test
npm start
```

`npm run build` writes the site to `dist/`; `npm start` serves it. All engine code is in `src/engine`, UI in `src/ui`, tests in `tests`, and original rules/specification in `docs`. No proprietary *Empire* code, artwork or map assets are distributed.

Manual research: [source and section index, strategy, and implementation findings](docs/manual/README.md).

### Computer opponent — early strategic behavior (October 2026)

Close Quarters' Red opponent now selects army or transport production based on its existing forces, loads nearby friendly armies into transports, and can land troops near non-Red cities it has actually discovered. Loaded transports avoid reflexively unloading at their own ports. These are intentionally basic deterministic heuristics, not a claim of reconstructing the original Interstel AI.

The regular test suite includes focused no-omniscience and production-transition tests. Long campaigns or DOS emulation are not required for ordinary CI. Naval route-finding, genuine inter-island invasions and opponent balance remain works in progress.

### Computer versus computer (experimental)

Select **Computer vs computer · clean start** in the Game menu. Each faction
begins with one city, no mobile units, fresh city-only intelligence and zero
production progress. The AI chooses production on its turn; advance rounds to
watch units finish and begin exploring. The map remains the fixed lab terrain,
and exact original DOS start placement is not verified.

**Computer skirmish · staged test** retains the prepared Close Quarters forces
for tactical regression checks. Both modes use the same provisional strategy
and ordinary movement, combat, production and fog-of-war rules. Choose **1, 10,
50, or 100 rounds per advance**, then use **Advance** for one step or **Play /
Pause** for repeated advances. **End turn** always advances a single round.
A spinner and completed-round count appear while a step runs. Pause remains
available between individual rounds, including during a 100-round step.
Changing speed applies to the next advance.
**Observe** defaults to **Alternate each round**, switching the map between
Blue's and Red's private intelligence after each simulated round. You can
instead lock the map to Blue or Red. Compact scorecards show **both players'
city and unit totals simultaneously**; the map never merges private terrain
knowledge or reveals the entire world. Changing the viewpoint does not change
the game state. Playback pauses when
the tab is hidden. Save/export and import work between rounds.

Real-browser observer checks run with `npm run test:observer` after
installing Playwright and a browser (`npm install --no-save --package-lock=false
playwright`, then `npx playwright install --with-deps chromium`, and set
`EMPIRATA_SMOKE_ENGINE=chromium`; the default engine is WebKit). They exercise
exact step counts, progress visibility, pause, speed changes and scenario
cancellation. CI runs them on Chromium for every pull request and on `main`;
a smaller WebKit layout check runs on `main` only.

These are deterministic **experimental AI modes**, not reconstructions of the
original DOS opponent. The staged fixture intentionally places forces near combat;
the clean opening evaluates development from production. The game does not run in the background when
the tab is hidden.

For broader, optional campaign evaluation, run `npm run evaluate:ai`. It runs
200 rounds on each of six generated maps: continents, islands and archipelago,
with two terrain/combat seeds per layout. Each starts with one city per faction,
no units, no production progress and only city sight. The generator supplies no
guaranteed invasion routes or scouting memory. It is an evaluation tool, not an
original-DOS map generator or a new in-game map option.

Current experimental AI policy keeps every owned factory producing. A city
without a stationed defensive army prioritizes armies; otherwise it produces
needed ships or more armies. City defenders are protected from AI transport
loading. Ship targets scale with troops and city count, with no fixed fleet
ceiling. Hostile-city missions can receive multiple transports, and nearby
transports coordinate larger landing waves within available safe beach space.
Large expeditions may drop a reconnaissance army at a distant apparently
unguarded coast while retaining three armies for their city mission. These are
strategy choices; city capture probabilities and human loading rules are unchanged.

The JSON report includes city totals, exploration, production, boarding,
landings, stalled missions and rounds since city ownership last changed.
`ROUNDS`, `SEEDS` (comma-separated), `LAYOUTS` and `SWAP=1` control the sweep;
`EMPIRATA_ENGINE` can point to another built engine for paired comparisons.
Long sweeps remain outside ordinary CI. Generated-map clean-start and replay
checks run with the normal tests. Campaign counts are observations, not pass/fail
targets or evidence of strategic superiority.

CI run `40366834046` passed **146/146 tests** on 2026-10-26, including a
20-round autonomous endurance test, hidden-objective checks, and exact
save/reload replay. Standalone bundle build and smoke test also passed.

## Unit names

Every unit has a stable military-style display name in inspection, cargo selection, orders, and event reports. Names use conventional-era US-inspired patterns; Blue, Red, and Green remain fictional factions.

| Unit | Naming pattern | Example |
| --- | --- | --- |
| Army | Numbered mechanized infantry division | Blue 1st Mechanized Infantry Division |
| Fighter | Numbered fighter squadron with nickname | Blue 1st Fighter Squadron “Eagles” |
| Destroyer | Naval personnel; DD hull designation | BNS Fletcher (DD-1) |
| Transport | Historic troop transport names; AP designation | BNS Harris (AP-1) |
| Submarine | Fish and sea life; SS designation | BNS Gato (SS-1) |
| Cruiser | Cities; CA designation | BNS Baltimore (CA-1) |
| Carrier | Historic carrier names; CV designation | BNS Enterprise (CV-1) |
| Battleship | States; BB designation | BNS Iowa (BB-1) |

BNS, RNS, and GNS mean Blue, Red, and Green Navy Ship. The [Naval History and Heritage Command’s naming history](https://www.history.navy.mil/content/history/nhhc/browse-by-topic/heritage/customs-and-traditions0/ship-naming/the-evolution-of-ship-naming-in-the-u-s--navy.html) informs the naval patterns. These are presentation conventions, not claims of historical hull assignments, original DOS naming, or the number of soldiers/aircraft represented by a counter.

Names derive from faction, type, and permanent unit ID without consuming random draws or changing the save format. Production serials are shared across types, so formation and hull numbers can have gaps. Long campaigns reuse the finite ship-name lists with distinct hull numbers. Scenario IDs receive deterministic fallback designations. Internal IDs remain in logs for diagnostics. Enemy names use only the same identity information already present in sightings, including remembered contacts.

## City names and end of game

Cities have stable fictional place names independent of ownership. Inspection and observer reports show names rather than diagnostic IDs. Save files and order targets retain their internal identities.

The laboratory uses explicit elimination: a faction survives while it has any city or unit, including embarked troops or airborne fighters. A sole surviving faction wins; no surviving factions is a draw. This is a lab rule, not a verified reproduction of DOS surrender thresholds (which remain unresolved in the rules specification). Losing all cities alone does not eliminate a faction that still has units.

The derived result survives export/import without extra save fields. Finished games stop round advancement and orders in the UI. Observer batches stop early at the result. The final map and cargo inspection remain available; export the final game or choose New game (with the existing replacement confirmation). Automatic surrender and continuing a finished match are not implemented.
