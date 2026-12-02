# Lightweight live-match server — implementation plan

Live play for two browsers. A small Empirata process holds the match. Both players open a link. They can be in different houses. No tunnel app, and neither player runs the match on their own computer.

This slims the hosted design from PR 279 down to one process and live turns. Play-by-mail can wait on the same process later, because a turn can simply sit there. It is not part of this build.

## What the two players do

Blue opens Empirata and starts a live match. The page shows Blue's city, Blue's units, and fog, and it waits for Red. Blue sends Red a link.

Red opens that link in a browser on any network. Red sees Red's city, Red's units, and fog. Blue's page leaves the waiting state. It is Blue's turn.

Blue moves, sets production, and gives orders. Red can look around Red's map. Red cannot move until Blue clicks End Turn. A Blue unit that enters Red's sight shows up on Red's map then. After End Turn, Red's controls unlock. They alternate.

Either player can close the laptop and reopen the same link. The match is still there, on the same turn, with the moves already accepted.

## Why a small server is the easy version

A browser cannot accept a connection from the other player. Without a process in between, one player has to run the match at home and the other has to reach that home network, usually with a tunnel. A process that is already on the public internet removes that setup. Both people only use a browser.

That process also holds the only full `Game`. Each browser receives `getPlayerView` for its own faction. Neither page is given `tiles`, `rng`, or the other faction's knowledge.

## How small it stays

One Node process, the same runtime as `scripts/server.mjs` and `npm start`. It serves the existing `dist/` page and the match calls. The rules lab on GitHub Pages stays as it is. Multiplayer is this process, not a second application stack.

Bounds for the first build:

- Games live in memory. Each accepted command also writes a snapshot file for that game, so a restart continues the match.
- No database, no accounts, no matchmaking, no new npm dependency.
- Seat tokens are random. They travel in the link hash (`#seat=`), which is not sent on the HTTP request line. The page stores the token in `sessionStorage`.
- Commands are `POST` requests. Updated views go out as server-sent events.
- Many matches run in the same process. Each match is its own session, revision, token pair, and snapshot file. One pair cannot read or change another pair's game.
- A saved campaign at round 376 with 64 units and 64 cities is about 400KB (`tests/fixtures/islands-rim-round-376.json`). At that size, a hundred live matches are on the order of a few hundred megabytes. Each player spends most of a turn looking at the map, so the process is idle between clicks.
- Open browser connections follow the players, two per match. A few hundred idle event streams are ordinary for one Node process.
- The first public host should treat "dozens of matches" as the expected load. Past a few hundred live matches, drop idle games from memory and read the snapshot when someone returns. That step is not required for the first build, and it does not need a database.

`npm start` keeps serving the local single-player page. The match command is separate.

## Seats and turns

Creating a match makes two tokens, Blue and Red. Blue's page keeps Blue's token. The link Blue sends carries Red's token. Opening the bare site does not grant a seat.

The process applies a command only when that token's faction is the active seat, and only when the command names the revision the browser last saw. A stale revision is rejected and the stored game does not change. The same `commandId` and body returns the stored result.

Commands are the engine functions that already exist: `moveUnit`, `stayUnit`, `setOrder`, `selectProduction`, `loadShip`, `unloadShip`, `embarkArmy`, `disembarkArmy`, `boardFighter`, `launchFighter`, `respondResign`, `endTurn`. Nothing in the list replaces `tiles`, units, knowledge, or `rng`. The process runs a computer seat itself, with `playAiOpponent`, only if a later match includes one. The first slice is two humans.

`respondResign` is the one command a seat may send while it is not active, and only when `classicResignPending` names that seat.

After each accepted command the process sends a seat a new view when that seat's chart changed. It also tells a connected seat when the other player is in a live turn. It does not send a tick for a move that changed nothing on that seat's chart.

## Calls

| Call | Purpose |
|---|---|
| `POST /match` | Create a match from the same campaign options the Game menu already collects. Response includes the Blue token once. |
| `GET /match/view` | This seat's `PlayerView`, the revision, and whether this seat may act. `Authorization: Bearer <token>`. |
| `POST /match/commands` | One command envelope. Success returns the new view. Rejection leaves the match unchanged. |
| `GET /match/events` | Server-sent events for that seat's view and for "the other player is moving." |

## UI seam

The rules lab in `src/ui/main.ts` keeps its local `let game`. Match mode starts only when a seat token is present. The page then paints `getPlayerView` data, which the map already knows how to draw, and `dispatch` posts a command instead of calling the engine in the browser.

Turn status stays in the existing top bar (`#round` and the faction readout). Add one fixed slot beside them for "Waiting for Red" or "Red is moving". Reserve the slot on Blue's own turn so the Game button, undo, and zoom controls do not move. Hide the quiet text with `visibility: hidden`, not `display: none`.

Lab undo clones the whole `Game`. That snapshot must not be sent to a seat. The match slice leaves the undo button disabled in its current place.

Lab autosave stays local. Rejoin is `GET /match/view` with the stored token.

## Build order

Each phase is its own branch. The solo game keeps working after every phase.

### Phase 1 — session, no sockets

Create `src/engine/match-session.ts`. It holds a `Game`, a revision, and the seat records. `view(seat)` returns `getPlayerView`. `apply(seat, envelope)` checks the seat and the revision, calls the existing engine function, and returns the new view.

Tests in `tests/match-session.test.mjs`, same style as `tests/player-view-isolation.test.mjs`:

- Red's command on Blue's turn is rejected and the game is unchanged.
- Blue cannot move a unit Red owns.
- After Blue's `endTurn`, Red is active and Red's move is accepted.
- The same `commandId` and body replays. The same id and a different body conflicts.
- A stale revision is rejected.
- `JSON.stringify` of Red's view contains no `tiles`, no `rng`, and no enemy unit outside Red's sightings.
- `respondResign` is accepted only for the human named on a pending offer.

No HTTP and no `main.ts` edits in this phase.

### Phase 2 — the process

Create `scripts/match-server.mjs`. It imports the compiled session, serves `dist/`, and keeps a map of game id to session so many matches share the process. It writes one snapshot file per game after each accepted command. Add `npm run match`. Leave `scripts/server.mjs` alone.

Tests in `tests/match-server.test.mjs` listen on an ephemeral port, act as both seats with `fetch`, and cover a bad token, a stale revision, a view that hides an undetected enemy, and a snapshot that reloads to the same revision. Shut the listener down in the test.

On create, the process uses `makeCampaignMap` from `src/engine/scenario.ts`.

### Phase 3 — both browsers

Create `src/ui/match-client.ts` for the token, the view fetch, the event stream, and posting commands. `src/ui/main.ts` uses it only when a seat token is present.

The active seat uses the same map clicks and buttons. The waiting seat can pan and zoom. A command click while waiting reports that it is the other player's turn.

Verify with two browser windows against one local process: Blue moves, Red's unseen map stays fogged, a contact appears for Red when a unit enters sight, End Turn unlocks Red, and reopening the link returns that seat to the same turn. Confirm the toolbar does not move when the status text changes.

### Phase 4 — leave it running

Run that same process on a small public host so the links work from two houses. Still one process, still snapshot files, still no database. The solo rules lab on GitHub Pages is unchanged. Pick the host when phase 3 is already playable on localhost. The program does not change between "on this laptop" and "on a small host."

## Out of scope

- Accounts, matchmaking, ratings, and a database.
- Play-by-mail mail delivery. The process already keeps a turn until someone comes back.
- A tunnel, and requiring either player to run the process at home.
- Undo in the match, and handing the other player a rules-lab save.
- WebRTC between the two tabs.
- A version bump. This document does not ship a player-visible build.

## Act

1. Phase 1 branch: `match-session.ts` and its tests only.
2. Stop until those tests pass. Phases 2 and 3 are separate branches.
3. Put the process on a public host only after two browsers can play a full turn exchange locally.
