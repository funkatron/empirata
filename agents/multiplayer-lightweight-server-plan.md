# Lightweight live-match server — implementation plan

Live play for two browsers. A small Empirata process holds the match. Both players open a link from anywhere. The second seat is another person or the existing Classic DOS computer. When it becomes a person's turn, the process can email them.

Decisions recorded 1 Dec 2026:

| Choice | Decision |
|---|---|
| Seats | The creator is a human and goes first. The second seat is a human or the Classic DOS computer, grade 1 or 2. |
| World | The creator picks the same campaign fields the Game menu already has: layout, algorithm, density, and seed. |
| Who may start a match | Anyone who can open the site. Seat links stay unguessable. |
| Retention | Snapshots stay. The first version does not delete a match by age. |
| Undo | A live match has no undo. The button stays in the toolbar, disabled and hidden with `visibility`, so the zoom controls do not move. The solo game keeps its undo stack. |
| Mail | The first public version sends one "it is your turn" letter. |

## What the players do

Blue opens Empirata, sets the campaign the way a solo game already starts, and chooses the second seat.

If that seat is a person, Blue sends Red a link and, if they want a letter, types an email. Red opens the link, sees Red's city and units and fog, and can leave an email too. It is Blue's turn. They alternate. A unit that enters the other player's sight appears on that map then. A click in a live match stays clicked. End Turn hands the seat over. If the next person has an email, one letter goes out with their link.

If that seat is the computer, there is no Red link. Blue plays. End Turn makes the process run `playAiOpponent` for that seat, then the turn comes back to Blue. A letter goes to Blue when that computer turn is finished and Blue left an email.

Either person can close the laptop and reopen the same link. The match is still on the same turn. The letter is how they hear about a turn while they are away.

## Why a small server is the easy version

A browser cannot accept a connection from the other player. A process on the public internet holds the only full `Game`. Each browser receives `getPlayerView` for its own faction. Neither page is given `tiles`, `rng`, or the other faction's knowledge. The computer seat runs inside that process, so a player's browser cannot supply the computer's moves.

## How small it stays

One Node process, the same runtime as `scripts/server.mjs` and `npm start`. It serves the existing `dist/` page and the match calls. The rules lab on GitHub Pages stays as it is.

- Games live in memory. Each accepted command overwrites that game's one snapshot file.
- No database, no accounts, and no matchmaking. Mail uses `fetch` to an HTTPS endpoint named by `MATCH_MAIL_URL`. No mail package. When the variable is unset, turns still pass and no letter is sent.
- Seat tokens are random and travel in the link hash (`#seat=`). The page stores the token in `sessionStorage`.
- Commands are `POST` requests. Updated views go out as server-sent events.
- Many matches share the process. Each match has its own session, tokens, and snapshot. One match cannot read or change another.
- A saved campaign at round 376 with 64 units and 64 cities is about 400KB (`tests/fixtures/islands-rim-round-376.json`). Dozens of live matches are the expected public load.
- Anyone can create a match. Snapshots are not deleted by age. Creation fails when stored snapshots would pass a few hundred, so old matches fill that cap instead of being removed.

`npm start` keeps serving the local single-player page. The match command is `npm run match`.

`MATCH_DEV=1` is the local developer switch. The process binds to localhost, leaves mail unset, and prints both seat links so two browsers on that one computer can sit in the same match. The public process does not set it, and it does not offer a "play both seats here" control. Two computers in one house often share a public address, so a live match never refuses a second browser because of its address.

The process cannot tell that two different browsers are one computer. A shared public address is also a whole house. A cookie is shared by two tabs of one browser and is not shared by Chrome and Firefox on the same computer. A page can sometimes read a local network address and send it in, and matching addresses would suggest one computer, but browsers often hide that address and two computers on one home network have different ones. None of these become a block. `MATCH_DEV` does not try to be secure. The public game simply never prints both seat links.

## Where the code lives

A developer should be able to find multiplayer by name. It lives in one folder, `src/multiplayer/`, plus the process script. The solo engine and `src/ui/main.ts` stay where they are. `src/engine/index.ts` does not re-export this folder, so the lab barrel does not become the match API.

| File | What it owns |
|---|---|
| `src/multiplayer/multiplayer-match-protocol.ts` | The command names, the envelope, and the view response shape. No rules and no browser calls. The session and the client both import it, so the page cannot apply a move by importing the session. |
| `src/multiplayer/multiplayer-match-session.ts` | Create, apply, and view. Calls the existing engine functions. No sockets. |
| `src/multiplayer/multiplayer-match-client.ts` | The seat token, the view fetch, the event stream, and posting commands. No page elements. |
| `src/multiplayer/multiplayer-match-page.ts` | The piece `main.ts` imports. It starts a match from the Game menu, hides Undo, fills the turn-status slot, and turns a map click into a command. |
| `scripts/multiplayer-match-server.mjs` | HTTP, snapshots, the event streams, and the mail request. |

Mail and snapshots stay inside the server script. A separate file for either one waits until that script is doing more than one of those jobs. `src/ui/main.ts` imports `attachLiveMatch` from `multiplayer-match-page.ts` and calls it once at startup. If that returns nothing, the solo page runs exactly as it does now. If it returns a handle, `dispatch` and `refresh` call that handle and do not contain match rules. `public/index.html` and `public/styles.css` gain the reserved rows and the visibility rule.

## Seats and mail

Creating a match records the campaign options and `opponent: 'human' | 'computer'`. A human opponent gets a Red token. A computer opponent does not. The computer uses the creator's Classic DOS grade, stored on the game as `aiPolicy`, the same object `readCampaignAiPolicy` already builds.

The process applies a command only when that token's faction is the active human seat, and only when the command names the revision the browser last saw. A stale revision is rejected and the stored game does not change. The same `commandId` and body returns the stored result.

After a human `endTurn`, if the active seat is the computer, the process runs `playAiOpponent` for that faction and then `endTurn`, repeating until a human is active or the match is over. That loop is not a client command.

A live match does not accept `undo`. The server keeps no undo stack. The solo lab's undo stack stays local and is never sent to a seat.

A human seat may store an email address given at create or join. When the turn passes to that human, the process sends one notice if `MATCH_MAIL_URL` is set. The letter's link carries the seat token in the hash. The process does not write the address or the token into its own log. A computer seat sends no letter of its own. The human is notified when the computer's turn has finished.

`respondResign` is the one other command a seat may send while it is not active, and only when `classicResignPending` names that seat.

Commands are the existing engine functions: `moveUnit`, `stayUnit`, `setOrder`, `selectProduction`, `loadShip`, `unloadShip`, `embarkArmy`, `disembarkArmy`, `boardFighter`, `launchFighter`, `respondResign`, `endTurn`. Nothing in the list replaces `tiles`, units, knowledge, or `rng`. An `undo` command is rejected.

After each accepted command the process sends a seat a new view when that seat's chart changed. It tells a connected seat when the other player, or the computer, is in a turn. It does not send a tick for a move that changed nothing on that seat's chart.

## Calls

| Call | Purpose |
|---|---|
| `POST /match` | Create a match. Body: layout, algorithm, density, seed, opponent, Classic DOS grade, and an optional email. Response includes the creator's token. A human opponent also returns the join link. |
| `POST /match/join` | A human Red seat may store an email. The seat token is the bearer token. |
| `GET /match/view` | This seat's `PlayerView`, the revision, and whether this seat may act. |
| `POST /match/commands` | One command envelope. Success returns the new view. Rejection leaves the match unchanged. |
| `GET /match/events` | Server-sent events for that seat's view and for "the other side is moving." |

`POST /match` calls `makeCampaignMap` from `src/engine/scenario.ts` with the creator's fields. Mode is `user-vs-computer`. The second player is human or the policy already chosen. Computer-versus-computer is not a live match.

## UI seam

The rules lab in `src/ui/main.ts` keeps its local `let game`. Match behavior is not written there. `attachLiveMatch` owns the token, the posted commands, the turn-status text, and the class that hides Undo.

The Game menu keeps its current campaign rows. Add one opponent row, human or computer, that is always reserved so the other rows do not move. Grade stays the existing Classic DOS grade control. An optional email field sits in that same menu, in a reserved row.

Turn status stays in the existing top bar. One fixed slot beside the round reads "Waiting for Red", "Red is moving", or "Computer is moving". On your own turn the slot stays reserved and the text is hidden with `visibility: hidden`, not `display: none`.

The undo button stays in its toolbar slot. In a match it is disabled and hidden with `visibility: hidden` and `pointer-events: none`, the same treatment `body.cvc .toolbar-actions` already uses in `public/styles.css`. It is not `display: none`, so the zoom controls do not move. The solo game still shows and enables it. The U key does nothing in a match.

`#nextRound` stays in the header. On your turn its label reads End turn and it sends `endTurn`. On the other side's turn it is hidden with `visibility`, still occupying that corner. It never calls `advanceLabRound`. The N key does not advance a local opponent.

A player does not download the match. Opening the same address returns them to the seat, so Export JSON has nothing to do in a live game. Import JSON, Export JSON, Import map recipe, and the Lab list (Close Quarters, the test maps, computer-versus-computer, and the study seeds) are not shown during a match. Import and the lab list would replace the match with a local game. Export would also be a copy of the full hidden map, which the browser never holds. The same hide applies to Export final game on the result dialogs. Copy map seed can stay. It repeats the campaign choices the creator already made, and it does not include units or fog. Start campaign still creates a new match. It does not swap in a local lab game.

Zoom, pan, Next unit, orders, and the reports of your own events stay. The computer-versus-computer spectator card stays unused, because a live match never sets that scenario. The local autosave is not loaded over a match. Rejoin is `GET /match/view` with the stored token. The message line drops the "U undo" hint while a match is showing.

## Build order

Each phase is its own branch. The solo game keeps working after every phase.

### Phase 1 — session, no sockets

Create `src/multiplayer/multiplayer-match-protocol.ts` and `src/multiplayer/multiplayer-match-session.ts`. The session holds a `Game`, a revision, and the seat records. `view(seat)` returns `getPlayerView`. `apply(seat, envelope)` checks the seat and the revision, calls the existing engine function, and returns the new view. `create` accepts the campaign fields, the opponent kind, the grade, and an optional email. An `undo` envelope is rejected and the game is unchanged.

Tests in `tests/match-session.test.mjs`:

- Red's command on Blue's turn is rejected and the game is unchanged.
- Blue cannot move a unit Red owns.
- After Blue's `endTurn` against a human Red, Red is active and Red's move is accepted.
- Against a computer Red, Blue's `endTurn` runs the computer and returns the turn to Blue.
- The same `commandId` and body replays. The same id and a different body conflicts.
- A stale revision is rejected.
- `JSON.stringify` of Red's view contains no `tiles`, no `rng`, and no enemy unit outside Red's sightings.
- An `undo` command is rejected and the game is unchanged.
- `respondResign` is accepted only for the human named on a pending offer.
- A turn that passes to a human with an email records one due notice. No notice is recorded for a computer seat.

No HTTP and no `main.ts` edits in this phase.

### Phase 2 — the process

Create `scripts/multiplayer-match-server.mjs`. It imports the compiled session, serves `dist/`, and keeps a map of game id to session. It overwrites one snapshot file per game after each accepted command. It does not delete a snapshot because of its age. Add `npm run match`. Leave `scripts/server.mjs` alone.

When a notice is due and `MATCH_MAIL_URL` is set, the process `fetch`es that URL with the address, the round, and the seat link. A test supplies a local stub and asserts one request when a human's turn starts, and no request when the variable is unset.

Tests in `tests/match-server.test.mjs` listen on an ephemeral port and cover a bad token, a stale revision, a view that hides an undetected enemy, a computer opponent's full handoff, a rejected `undo`, and a snapshot that reloads to the same revision. Shut the listener down in the test.

### Phase 3 — the page talks to the process

Create `src/multiplayer/multiplayer-match-client.ts` for the token, the view fetch, the event stream, and posting commands. Create `src/multiplayer/multiplayer-match-page.ts`, which imports that client and exports `attachLiveMatch`. `src/ui/main.ts` calls `attachLiveMatch` once. A returned handle replaces local engine calls for that page load. No match rules are written in `main.ts`.

The creator uses the Game menu's campaign controls, the opponent row, and the optional email row, then starts the match. The active seat uses the same map clicks and buttons. The waiting seat can pan and zoom. The undo button is disabled and hidden for the whole match, with its box still occupying the toolbar.

People play from two computers. The developer check sets `MATCH_DEV=1`, which prints both seat links and accepts them on localhost. That is the only way one machine is asked to open both seats. The check covers a human opponent, a computer opponent, End Turn, and a refresh that returns to the same turn. Confirm the hidden undo control takes no clicks, End turn occupies the Next round slot, Import JSON and Export JSON are absent, and the zoom controls stay in the same place. Confirm the menu rows and the toolbar do not move when opponent, email, or turn status changes. With `MATCH_DEV` unset, confirm the process does not print the second seat link. The real two-computer game is phase 4.

### Phase 4 — public host and mail

Run that same process on a small public host. Set `MATCH_MAIL_URL` there. Confirm a letter arrives when a turn passes to a human who left an address, and that a match still plays when the address is blank. The solo rules lab on GitHub Pages is unchanged.

## Out of scope

- Accounts, matchmaking, ratings, and a database.
- A third human seat. Green stays unused in a live match.
- A tunnel, and requiring either player to run the process at home.
- Undo inside a live match, and handing the other player a rules-lab save. The solo undo stack stays in the lab.
- WebRTC between the two tabs.
- Deleting idle matches by age. The host removes a snapshot by hand when one should go.
- A version bump. This document does not ship a player-visible build.

## Act

1. Phase 1 branch: `src/multiplayer/multiplayer-match-protocol.ts`, `src/multiplayer/multiplayer-match-session.ts`, and the session tests only.
2. Stop until those tests pass. Phases 2 and 3 are separate branches.
3. Put the process on a public host, with mail configured and `MATCH_DEV` unset, and play from two computers. `MATCH_DEV=1` is only the localhost check that prints both seat links.
