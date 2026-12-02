# Lightweight live-match server — implementation plan

Live play for two browsers. A small Empirata process holds the match. Both players open a link from anywhere. The second seat is another person or the existing Classic DOS computer. When it becomes a person's turn, the process can email them.

The build procedure is the Implementation section. The Hosting section is how that process is placed on a machine. The code sketch and the test sketch are the contracts that procedure implements.

Decisions recorded 1 Dec 2026:

| Choice | Decision |
|---|---|
| Seats | The creator is a human and goes first. The second seat is a human or the Classic DOS computer, grade 1 or 2. |
| World | The creator picks the same campaign fields the Game menu already has: layout, algorithm, density, and seed. |
| Who may start a match | Anyone who can open the site. Seat links stay unguessable. |
| Retention | Snapshots stay. The first version does not delete a match by age. |
| Undo | A live match has no undo. The button stays in the toolbar, disabled and hidden with `visibility`, so the zoom controls do not move. The solo game keeps its undo stack. |
| Mail | The first public version sends one "it is your turn" letter. |
| Where it runs | A proposed new Lightsail instance named Empirata, not created yet. Saren in Virginia remains available. The Ohio 512 MB instance stays as it is. |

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

## Code sketch

Signatures only. No function bodies. The protocol file uses `import type` from the engine, so opening it does not pull the rules into the page. The session is the only file that calls `makeCampaignMap`, `getPlayerView`, `playAiOpponent`, `endTurn`, `respondClassicResign`, and the other command functions. The client never imports the session.

`respondResign` in a command is the envelope name. The session calls `respondClassicResign(game, accept)`.

### `src/multiplayer/multiplayer-match-protocol.ts`

```ts
import type { CampaignLayout, CityDensity, MapAlgorithm } from '../engine/mapgen.js';
import type { DosComputerGrade } from '../engine/ai/classic-grades.js';
import type { Coord, FactionId, PlayerView, UnitOrder, UnitType } from '../engine/types.js';

export type CreateMatchRequest = {
  layout: CampaignLayout;
  algorithm: MapAlgorithm;
  density: CityDensity;
  seed: number;
  opponent: 'human' | 'computer';
  grade: DosComputerGrade;
  email: string | null;
};

export type MatchCommand =
  | { op: 'moveUnit'; unitId: string; to: Coord; protectedCargo: string[] }
  | { op: 'stayUnit'; unitId: string }
  | { op: 'setOrder'; unitId: string; order: UnitOrder }
  | { op: 'selectProduction'; cityId: string; kind: UnitType }
  | { op: 'loadShip'; shipId: string }
  | { op: 'unloadShip'; shipId: string }
  | { op: 'embarkArmy'; armyId: string; transportId: string }
  | { op: 'disembarkArmy'; armyId: string; to: Coord }
  | { op: 'boardFighter'; fighterId: string; carrierId: string }
  | { op: 'launchFighter'; fighterId: string; to: Coord }
  | { op: 'respondResign'; accept: boolean }
  | { op: 'endTurn' };

export type CommandEnvelope = {
  commandId: string;
  revision: number;
  command: MatchCommand;
};

export type SeatView = {
  revision: number;
  you: FactionId;
  yourTurn: boolean;
  opponent: 'human' | 'computer';
  resignOffer: boolean;
  view: PlayerView;
  orderPaths: Array<{ unitId: string; path: Coord[] }>;
};

export type MatchCreated = {
  matchId: string;
  token: string;
  you: SeatView;
  joinPath: string | null;
};

export type RejectReason = 'forbidden' | 'stale' | 'conflict' | 'rejected';

export type TurnNotice = {
  email: string;
  round: number;
  faction: FactionId;
};

export type MatchEvent =
  | { type: 'view'; seat: SeatView }
  | { type: 'activity'; who: 'opponent' | 'computer' };
```

`joinPath` is present only for a human second seat. It is a path whose hash is `#seat=` plus Red's token. The token is not also returned as its own field.

### `src/multiplayer/multiplayer-match-session.ts`

```ts
import type { Game } from '../engine/types.js';
import type {
  CommandEnvelope, CreateMatchRequest, MatchCreated, RejectReason, SeatView, TurnNotice,
} from './multiplayer-match-protocol.js';

export type SeatRecord = { token: string; email: string | null };

export type AcceptedCommand = {
  commandId: string;
  body: string;
  seat: SeatView;
  notice: TurnNotice | null;
  changed: Array<'blue' | 'red'>;
  activity: 'opponent' | 'computer' | null;
};

export type StoredMatch = {
  revision: number;
  game: Game;
  blue: SeatRecord;
  red: SeatRecord | null;
  accepted: AcceptedCommand[];
};

export type MatchSession = {
  id: string;
  revision: number;
  game: Game;
  blue: SeatRecord;
  red: SeatRecord | null;
  accepted: Map<string, AcceptedCommand>;
};

export type ApplyResult =
  | { ok: true; seat: SeatView; notice: TurnNotice | null; changed: Array<'blue' | 'red'>; activity: 'opponent' | 'computer' | null }
  | { ok: false; reason: RejectReason };

export function createSession(id: string, request: CreateMatchRequest, tokens: { blue: string; red: string | null }): { session: MatchSession; created: MatchCreated };
export function sessionFromStored(id: string, stored: StoredMatch): MatchSession;
export function storedFromSession(session: MatchSession): StoredMatch;
export function viewSession(session: MatchSession, token: string): SeatView | null;
export function rememberEmail(session: MatchSession, token: string, email: string | null): SeatView | null;
export function applyCommand(session: MatchSession, token: string, envelope: CommandEnvelope): ApplyResult;
```

`createSession` does not read the disk and does not know the snapshot cap. `applyCommand` rejects `undo` if one is ever added to the union. A repeated `commandId` with the same body returns the stored seat view and does not change `revision`.

### `src/multiplayer/multiplayer-match-client.ts`

```ts
import type {
  CommandEnvelope, CreateMatchRequest, MatchCreated, MatchEvent, SeatView,
} from './multiplayer-match-protocol.js';

export function readSeatToken(): string | null;
export function storeSeatToken(token: string): void;
export function clearSeatToken(): void;
export function createMatch(request: CreateMatchRequest): Promise<MatchCreated>;
export function rememberEmail(token: string, email: string | null): Promise<SeatView>;
export function fetchView(token: string): Promise<SeatView>;
export function postCommand(token: string, envelope: CommandEnvelope): Promise<SeatView>;
export function openEvents(token: string, onEvent: (event: MatchEvent) => void): () => void;
```

The token leaves the page as an `Authorization` bearer value. It is never placed in a query string. `readSeatToken` checks the hash first, stores it, and removes the hash.

### `src/multiplayer/multiplayer-match-page.ts`

```ts
import type { PlayerView } from '../engine/types.js';
import type { MatchCommand } from './multiplayer-match-protocol.js';

export type LiveStatus = {
  view: PlayerView;
  yourTurn: boolean;
  resignOffer: boolean;
  statusText: string | null;
  orderPaths: Array<{ unitId: string; path: Coord[] }>;
};

export type LiveMatch = {
  command(command: MatchCommand): void;
  status(): LiveStatus;
};

export function attachLiveMatch(): LiveMatch | null;
```

`attachLiveMatch` returns null when the page has no seat token and the player has not started a match. `statusText` is null on your own turn, so the reserved top-bar slot stays empty and hidden. While you wait it is "Waiting for Blue" or "Waiting for Red". An activity event replaces it with "Blue is moving", "Red is moving", or "Computer is moving".

`src/ui/main.ts` gains this and nothing else from the folder:

```ts
import { attachLiveMatch } from '../multiplayer/multiplayer-match-page.js';

const liveMatch = attachLiveMatch();
```

When `liveMatch` is set, `dispatch` and `refresh` ask it for the command and the status. They do not call `advanceLabRound`, `undo`, `importSave`, or `exportSave`.

The Game menu gains two reserved controls, `#campaignOpponent` and `#campaignEmail`. The top bar gains `#turnStatus` in a fixed slot beside the round. A match sets `body.live-match`. These selectors hide with `visibility` and `pointer-events: none`:

```css
body.live-match #undoButton,
body.live-match:not(.your-turn) #nextRound,
body.live-match.your-turn #turnStatus {
  visibility: hidden;
  pointer-events: none;
}
```

Inside the Game dialog, Import JSON, Export JSON, Import map recipe, and the Lab list use `display: none` while `body.live-match` is set. That dialog is not part of the map toolbar.

### `scripts/multiplayer-match-server.mjs`

```js
function loadSnapshots(directory)
function writeSnapshot(session)
function sessionCount()
function createMatch(body)
function joinMatch(token, email)
function readView(token)
function postCommand(token, envelope)
function openEvents(token, send)
function mailTurn(notice)
function listen(options)
```

`sessionCount` is compared with a named cap of a few hundred before `createMatch` calls `createSession`. `listen()` with no options reads `MATCH_DEV`, `MATCH_MAIL_URL`, and that cap. A test passes `options` for the directory, the port, a smaller cap, and a mail stub. When `MATCH_DEV` is `1`, `listen` binds to localhost and prints both seat links. `mailTurn` fetches `MATCH_MAIL_URL` when a notice is due and that variable is set. There is no function that deletes a snapshot because of its age.

## Test sketch

`node:test` names only. No test bodies. The tests import `../dist/multiplayer/` and the server script after `npm run build`. They stay in `tests/*.test.mjs`, so `npm test` runs them. The engine coverage include stays `dist/engine/**/*.js`.

### `tests/match-session.test.mjs`

Phase 1. No sockets. A helper `humanMatch()` builds a human opponent, and `computerMatch()` builds a Classic DOS opponent. Both return the session and the seat tokens.

```js
test("a red command on blue's turn is rejected and the revision stays")
test('blue cannot move a unit red owns')
test("blue endTurn against a human red makes red active, and red's move is accepted")
test('blue endTurn against a computer runs that seat and returns the turn to blue')
test('the same command id and body returns the stored view and does not change the revision')
test('the same command id with a different body conflicts')
test('a stale revision is rejected and the game is unchanged')
test("red's view has no tiles, no rng, and no enemy unit outside red's sightings")
test('an undo command is rejected and the game is unchanged')
test('respondResign is accepted only for the human named on a pending offer')
test('a turn that reaches a human with an email records one notice')
test('a computer seat records no notice')
test("a human opponent's join path carries red's token in the hash, and a computer opponent has no red seat")
test('rememberEmail on an unknown token returns null')
test('a rejected command leaves the revision unchanged')
```

The sightings test asserts on `JSON.stringify` of the seat view. The undo test passes an envelope whose command is not in the union and expects `rejected`.

### `tests/match-server.test.mjs`

Phase 2. `listen(options)` uses port `0` and a temporary directory. The test closes the listener when it finishes. A second stub receives mail.

```js
test('a bad token gets no view')
test('a stale revision is rejected and the reloaded snapshot has the old revision')
test('a view hides an enemy unit that seat has not sighted')
test("a computer opponent plays the turn and the next view is blue's again")
test('an undo command is rejected')
test('a snapshot reloads to the same revision')
test('a snapshot dated more than 30 days ago is still loaded')
test('a second match cannot read the first match with its own token')
test("one human turn with mail configured sends one notice, and the link hash holds that seat's token")
test('no notice is sent when the mail address is unset')
test('no notice is sent for a computer seat')
test('the create after the snapshot cap is rejected and the directory count stays')
test('developer mode prints both seat links, and the normal mode does not print the red token')
```

The cap test passes `snapshotCap: 1`, creates one match, and asserts the next create is refused. It does not generate a few hundred maps. The age test sets the snapshot file's time to 31 days ago, starts a new listener on that directory, and reads the view.

### `tests/match-client.test.mjs`

Phase 3. These talk to the same `listen(options)` through the client functions.

```js
test('a hash seat token is stored and removed from the address')
test('a command request carries the token as a bearer value and not in the url')
test("an event stream reports the computer moving and then blue's view")
```

### `tests/match-page.test.mjs`

Phase 3. This reads `public/index.html` and `public/styles.css` the way `tests/ui-structure.test.mjs` already reads the page. It does not open a browser.

```js
test('the game menu reserves an opponent row and an email row')
test('the top bar reserves a turn-status slot')
test('a live match hides undo, and hides next round while waiting, without removing the boxes')
test('a live match removes import, export, and the lab list from the menu')
test('main imports attachLiveMatch and does not import the session')
```

The visibility test asserts `visibility` and `pointer-events` on `#undoButton`, `#nextRound`, and `#turnStatus`. It asserts those rules do not use `display: none`. The menu test asserts `display: none` for the import, export, and lab controls under `body.live-match`.

The two-computer game, the check that End turn stays in the Next round corner, and the check that the zoom controls do not move are played in a browser. They are not node tests.

## Implementation

This is the build procedure for the contracts above. One phase is one branch and one pull request. The next phase starts after the named tests for the current phase pass. Function bodies are written after the failing test that names that behavior.

The engine stays the authority for rules. The session calls `makeCampaignMap`, `getPlayerView`, `unitOrderPath`, `playAiOpponent`, `endTurn`, `respondClassicResign`, `gameOutcome`, `hasBlockingClassicResign`, and the command functions in `src/engine/game.ts`. It imports those modules directly. `src/engine/index.ts` does not re-export the multiplayer folder.

### Invariants

- A returned seat object is safe to `JSON.stringify`. It contains a `PlayerView`, revision, and order-path coordinates. It does not contain `tiles`, `rng`, `knowledge`, or the other faction's units.
- `revision` advances once per newly accepted envelope. A rejection, a replay, and `rememberEmail` leave it unchanged.
- The same `commandId` and the same command returns the stored view. The same id and a different command returns `conflict` and does not change the game.
- Unknown tokens fail before any game read is returned. A token from match A fails on match B.
- `{ op: 'undo' }` and any other unknown `op` return `rejected`. The session keeps no undo stack.
- Snapshots are renamed into place and are loaded again on the next start, including a file whose timestamp is older than 30 days.
- The solo page on GitHub Pages never gains a handle. `loadLocal`, `advanceLabRound`, undo, and export keep their current behavior there.
- A live page paints from `LiveStatus`. It does not keep a second full `Game` and it does not call `saveLocally`.

### Phase 1 — session

Write `src/multiplayer/multiplayer-match-protocol.ts` as the types in the sketch, including `orderPaths` on `SeatView`. Then write `tests/match-session.test.mjs` with the names in the test sketch, importing `../dist/multiplayer/multiplayer-match-session.js`. Run one test, watch it fail, then implement the function it describes.

`createSession` checks the request before it builds a map. The seed is an integer from 1 to 4294967295. The layout, algorithm, and density are the existing campaign unions. The grade is 1 or 2. The opponent is `human` or `computer`. An email is either null or a single line without spaces; anything else is stored as null. The caller passes the id and the tokens, so the session does not read the clock or the random source. The session calls `makeCampaignMap(layout, seed, 'user-vs-computer', false, { algorithm, density, aiPolicy: { kind: 'classic-dos', grade } })`. A human opponent stores a red `SeatRecord`. A computer opponent stores `red: null`. Revision starts at 0. `created.token` is the blue token. `created.joinPath` is `/#seat=` plus the red token, or null.

`viewSession` finds the human seat for the token. An unknown token returns null. The view is `getPlayerView(session.game, faction)`. `yourTurn` is true when `game.active` is that faction and `gameOutcome` is ongoing. `opponent` is `computer` when `red` is null. `resignOffer` is true when `classicResignPending.human` is that faction. `orderPaths` is `unitOrderPath` for each of that seat's own units that is not aboard, dropping the null results. That helper already routes on the owner's chart, so the coordinates are the same lines the solo page draws, and the client does not need `tiles` to draw them.

`applyCommand` proceeds in this order:

1. An unknown token is `forbidden`.
2. An `op` outside the command union is `rejected`.
3. When the `commandId` is already stored, the same canonical command returns that stored result with an empty `changed` list and a null notice. A different command is `conflict`. Canonical form is `JSON.stringify` of the known fields only, in a fixed field order.
4. A revision other than `session.revision` is `stale`.
5. A finished game is `rejected`.
6. `respondResign` is allowed when `resignOffer` is true for this token. Every other command is allowed only when this token's faction is `game.active`.
7. While `hasBlockingClassicResign` is set, a command other than `respondResign` is `rejected`.
8. The matching engine function runs on a local variable. `moveUnit` receives `new Set(protectedCargo)`. `respondResign` calls `respondClassicResign(game, accept)`. A thrown error is `rejected`, and the session game stays as it was.
9. When the command is `endTurn`, the opponent is the computer, and the active faction is that computer, the session publishes `activity: 'computer'` in the result and then runs one computer handoff: `playAiOpponent` for the active faction, and `endTurn` after it, unless a resignation offer appeared or the game finished. The handoff is part of this envelope. It is not a second command id.
10. On success the session replaces its game, increments `revision` once, and stores the actor's seat view under the command id. `changed` lists `blue` and `red` whose `JSON.stringify(getPlayerView(...))` differs from the view taken before step 8. A computer seat is never listed. `notice` is set when the active faction changed to a human seat that has an email.

`rememberEmail` updates that token's email and returns the current seat view. An unknown token returns null. It does not write a command or change the revision.

`storedFromSession` and `sessionFromStored` copy the game, the seats, the revision, and the accepted-command array. The in-memory accepted commands are a `Map`. The file copy is an array.

### Phase 2 — process

Add `"match": "npm run build && node scripts/multiplayer-match-server.mjs"` beside the existing `start` script. Leave `scripts/server.mjs` as the solo server.

`listen(options)` merges the options with the environment. The host is `127.0.0.1` when `MATCH_DEV` is `1`, and otherwise `HOST` or `127.0.0.1`. The port is `PORT` or 4173. The snapshot directory is `MATCH_SNAPSHOT_DIR` or `data/matches`. The cap is `options.snapshotCap`, or `MATCH_SNAPSHOT_CAP`, or 300. The mail URL is `options.mailUrl` or `MATCH_MAIL_URL`. Tests pass the directory, port `0`, the cap, and the mail URL. `npm run match` calls `listen()` with no options.

Static files use the same root, extension, and path checks as `scripts/server.mjs`. These routes sit in front of that file server:

| Call | Success | Refusal |
|---|---|---|
| `GET /match/health` | 200 `{ ok: true }` | This route is absent on GitHub Pages. |
| `POST /match` | 201 `MatchCreated` | 400 for a bad body. 503 `{ reason: 'full' }` when `sessionCount()` is already at the cap. |
| `POST /match/join` | 200 `SeatView` | 401 for a bad token. 400 for a bad body. |
| `GET /match/view` | 200 `SeatView` | 401 for a bad token. |
| `POST /match/commands` | 200 `SeatView` | 401, 403 `forbidden`, 409 `stale` or `conflict`, 422 `rejected`. |
| `GET /match/events` | `text/event-stream` | 401 for a bad token. |

The bearer token is the text after `Bearer ` in `Authorization`. A missing header is a bad token. The token is never read from the query string.

Each match id has a queue. `applyCommand` for one id does not start until the previous command for that id finishes. Listeners for one token may be several tabs. A command writes `activity` to the other human seat's listeners before the computer handoff, then writes a `view` event to every connected seat whose faction is in `changed`, and to the other human seat when the turn changed. The HTTP response is the acting seat's `SeatView`. A comment line every 15 seconds keeps the stream open. The first version has no resume cursor. A broken stream is handled by the client calling `fetchView`.

After a newly accepted command, `writeSnapshot` writes `id.json.tmp` and renames it onto `id.json`. Replay does not send mail again. A new notice with `MATCH_MAIL_URL` set fetches that URL with `{ to, round, link }`. `link` is the request origin plus `/#seat=` and that seat's token. A failed fetch leaves the turn in place. The process log records the match id. It records a token or an email address only when `MATCH_DEV` is `1`, and then only the two seat links at creation.

`loadSnapshots` reads the directory at startup. A file that does not parse is skipped. The log says the file name and that it was unreadable, and it does not print the file. Add `/data/` to `.gitignore`.

The server tests create the directory with `mkdtemp`, call `listen`, and close the server in a `finally` block. The cap test passes `snapshotCap: 1`. The age test sets the snapshot mtime 31 days back, listens again on that directory, and reads the view.

### Phase 3 — page

`attachLiveMatch` requests `GET /match/health`. A failed request returns null. The solo boot, including `loadLocal`, continues. A successful health check, or a `#seat=` hash, returns a handle.

`readSeatToken` takes `#seat=` from the hash, writes `sessionStorage`, and replaces the address without the hash. Later requests send `Authorization: Bearer`. `commandId` is `crypto.randomUUID()`. The posted revision is the revision from the last `SeatView`. A 409 fetches the view again and surfaces the refusal. It does not send the command a second time. A second click while a command is open is ignored.

`src/ui/main.ts` keeps the local `game` for the solo lab. The match additions are early returns around the handle:

- `boot` skips `loadLocal` when the handle exists.
- `dispatch` returns after `liveMatch.command` when the handle exists. It does not push an undo snapshot and it does not call `saveLocally`.
- `refresh` paints `liveMatch.status()` when the handle exists. `buildRenderParams` receives that view. `revealSpectatorTerrain` stays false, so `observerTerrain` reads `view.cells` and does not read `game.tiles`.
- The selected unit's route comes from `status.orderPaths`. The page does not call `unitOrderPath`. The existing Order paths checkbox still decides whether those coordinates are drawn.
- `startCampaign` on a handle, with campaign mode `user-vs-computer`, posts `createMatch` using the menu's layout, algorithm, density, seed, grade, `#campaignOpponent`, and `#campaignEmail`. Campaign mode `ai-vs-ai` still calls `makeCampaignMap` locally and remains the spectator lab.
- The U key returns when the handle exists. The N key still means next unit. `#nextRound` sends `{ op: 'endTurn' }` on your turn. Its label reads End turn. While `your-turn` is absent the button is hidden with `visibility`.
- Import, export, the lab list, and the final-game export buttons are covered by the `body.live-match` rules in the test sketch. Copy map seed stays.

The opponent row and the email row are present in the menu on every deployment, so the dialog keeps its shape. On the solo page the opponent control is disabled. Reports and combat text use `view.ownCities` and the cities on `view.cells`.

The node tests for this phase are `tests/match-client.test.mjs` and `tests/match-page.test.mjs`. The browser check is two computers, or `MATCH_DEV=1` with the two printed links: a human opponent, a computer opponent, End turn, a refresh on the same turn, Undo receiving no click, Import and Export absent, and the zoom controls in the same place before and after the turn status changes.

### Phase 4 — public host

Follow the Hosting section. Run the same `listen()` there. Set `MATCH_MAIL_URL`. Leave `MATCH_DEV` unset. Confirm a letter arrives for a human who left an address, and that a blank address still passes the turn. Confirm a restart loads the same revision. The GitHub Pages lab is the same solo build it is now.

A player-visible build of this work bumps the patch version in `package.json`, `public/index.html`, and the README version section together. This planning document does not.

### Review

- The diff for phase 1 is the protocol, the session, and `tests/match-session.test.mjs`.
- The client file does not import the session file.
- A stringified seat view from the server test has no `tiles` and no `rng`.
- `scripts/server.mjs` is untouched.
- The visibility rules for Undo, Next round, and turn status use `visibility`, and the menu hides use `display: none` only inside the dialog.
- No snapshot is removed because of its age.

## Hosting

One always-on Node 24 process and one persistent directory. The process holds the live games in memory and writes each accepted command to `MATCH_SNAPSHOT_DIR`. A restart reads those files back. GitHub Pages keeps serving the solo rules lab. Multiplayer is a second origin, for example `https://play.example/`, and that origin serves both `dist/` and `/match/*`. The page turns multiplayer on only when `GET /match/health` succeeds on the same origin.

### What the process consumes

A saved campaign at round 376 is about 400KB (`tests/fixtures/islands-rim-round-376.json`). Three hundred of those files are about 120MB. A resident game is larger than its file. Plan on about 2MB of RAM per loaded match, about 600MB if the cap of 300 is full, plus Node and one map being generated. Disk traffic is one small rewrite per command. The network is a seat view per command and one quiet server-sent-events connection per open tab.

`makeCampaignMap` and `playAiOpponent` run on the process's one JavaScript thread. A computer handoff pauses every other match's HTTP until it returns. A second vCPU gives the TLS proxy room beside that thread. A second Node process would split memory and write the same snapshot files. The first host runs one process.

### The shape to buy

Buy 2 GB of RAM at the minimum and 4 GB for the first public host. Buy 2 shared vCPUs. Ten gigabytes of disk holds `dist/`, Node, and the snapshot cap with room to copy the directory for a backup. The disk has to survive a reboot and a deploy. The machine stays running. A host that sleeps drops the event streams and can cut off a computer turn.

The first public host is the Lightsail instance named Saren. It is in Virginia, zone A (`us-east-1`), with 2 GB of RAM, 1 vCPU, and 60 GB of disk. That is the United States region and the memory floor from the console on 1 Dec 2026.

The other instance, beachlawllc.com, is in Ohio with 512 MB of RAM. The match process does not go on that instance.

### Proposed instance

The create-instance form reviewed on 1 Dec 2026 is a proposal. The instance does not exist yet.

Create this instance. It is a better host than Saren because the 2 GB and the vCPUs belong to the match process.

Keep these choices. Linux operating system, blueprint Ubuntu 24.04 LTS, one instance named Empirata, general purpose, dual-stack, $12 a month: 2 GB memory, 2 vCPUs, 60 GB SSD, 3 TB transfer. Automatic snapshots on. The count stays at 1. No launch script. The Node.js application blueprint stays unselected, because this process installs Node 24 itself. The $5 and $7 bundles stay unselected.

Use Ohio (`us-east-2`). The create wizard is already on that console, and Ohio is a short path from Indiana. On the region step, leave the selection on Ohio.

Set the snapshot clock to 08:00 UTC, which is 3:00 AM Eastern. The form's 00:00 UTC is 7:00 PM Eastern. A Lightsail snapshot does not stop the instance. The early morning clock keeps the daily copy away from evening play.

Upload this public key in the form's SSH key control, instead of downloading Lightsail's default private key:

```
ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIFRLEhQVbTxW93En504JZdD9CaYeGOBXODvmEuj7tvrh empirata-match
```

The private key stays off the instance and out of the repository. After the instance exists, attach a static IP, allow TCP 22, 80, and 443, and leave 4173 closed. Saren's sites stay on Saren. beachlawllc.com stays as it is.

The address is `empirata.com`, with `www.empirata.com` on the same static IP. Register the name in Lightsail. `funkatron.github.io` stays the solo lab until this host is serving the built page.

`funkatron.com` stays at Gandi through 5 February 2027, 12:00 AM Eastern. `funkatronproductions.com` stays at Amazon Registrar through 1 March 2027, 8:06 PM Eastern. `otacon.org` stays at Gandi through 18 October 2027, 6:46 PM Eastern, and it stays unused while its registry status includes client hold.

The Lightsail screen shows the price for `empirata.com` before it is purchased. A price list checked on 9 November 2026 put the ordinary `.com` rate at $16 a year, privacy included. Turn privacy protection and automatic renewal on.

### What you do, and what you send back

The instance and the domain wait until a local spike has been played. Phases 1 through 3 run on this development machine, with `MATCH_DEV=1` printing both seat links. The purchase proves a public name and a machine that stays on. It does not prove the turns. The steps below stay the purchase steps, and they start after that spike.

These steps stay in the Lightsail console. The agent cannot click that console or spend on the account. Do them in this order.

1. Switch the console to Ohio (`us-east-2`). Upload the public key from the instance section into that region's SSH keys. A key uploaded in Virginia does not appear on the Ohio form.
2. Create the instance with the choices above, and select that key. Leave the launch script empty.
3. Create a static IPv4 named `empirata-ip` and attach it to the instance. In the instance firewall, allow TCP 22, 80, and 443. Leave 4173 closed.
4. Register `empirata.com` under Domains & DNS. Privacy on. Automatic renewal on. Finish any verification mail the registrar sends.
5. In that domain's DNS zone, add an A record for the apex and an A record for `www`. Point both at `empirata-ip`.

Send this back in chat:

- The static IPv4.
- The IPv6, when the instance page shows one.
- The instance name and region.
- The price the domain screen showed before purchase.
- Confirmation that the SSH key on the instance is `empirata-match`.
- Confirmation that both A records point at that static IP.
- Whether the registrar verification mail is finished.

Leave passwords, AWS access keys, and any private key or `.pem` file out of the chat.

When those records answer from here, the machine gets Node 24, Nginx with buffering off, and a certificate for `empirata.com` and `www.empirata.com`. The match program is a later phase. This pass prepares the host for it. `MATCH_DEV` stays unset.

### Where the agent runs

Setup is remote. This agent signs in with the `empirata-match` key, does the install, and disconnects. The match process is systemd. It keeps running with no agent present.

A Cursor worker on the instance (`agent worker start`, My Machines) would run later tool calls on that same box. Cursor's own guidance treats that worker as a devbox: a long-lived outbound session whose shell and file edits happen on the machine. This host's 2 GB belongs to the match process. A worker left running would share that memory, and a session pointed at the machine could rewrite snapshots and restart the service. Leave the Cursor CLI uninstalled.

Later deploys use the same key, when asked: `git pull`, `npm ci`, `npm run build`, and a restart of `empirata-match`. A worker is a maintenance window on some other machine, started for that window and stopped afterward.

### Recommendation

Saren, described below, is the instance that already exists. Use the proposed Empirata instance when it has been created. Until then, Saren can hold the process beside the sites already there. The instance tags include metalcurse, otacon.org, and chemlab.net, plus two more. Add a site for the match hostname. Leave those sites in place. Take a Lightsail snapshot of Saren before the first install, so they can be restored.

Saren is Ubuntu, general purpose, dual-stack, and a static IPv4 address is already attached. The CPU metrics for 18 November through 1 December 2026, in Eastern time, show the sustainable line at 20 percent. The hourly average sits near 10 percent, inside that line. Burst capacity stays at 100 percent except for two Friday spikes, 20 November and 27 November, each about an hour near full CPU, which took the burst balance down to about 82 percent and let it refill the same day. CPU is not the reason to leave this bundle. A computer turn is another short spike of that kind, and the existing Friday jobs already do one. A computer turn during one of those hours shares the single vCPU with that job and with the sites already on the box.

The 2 GB is also shared with those sites. The CPU graphs do not show memory. Before the first public matches, check free memory on Saren. When little is free, move Saren up to the 4 GB bundle. A second process is still the wrong fix.

The Lightsail Linux bundles with a public IPv4 address, from the current pricing page, are $5 for 0.5 GB, $7 for 1 GB, $12 for 2 GB, and $24 for 4 GB. New 2 GB bundles have 2 vCPUs. Saren is the older shape: the same 2 GB and 60 GB disk, with 1 vCPU. The $24 bundle (4 GB, 2 vCPUs, 80 GB) is the comfortable move up from Saren. The $5 and $7 bundles are too small for the resident games. Lightsail can move an instance up to a larger bundle. Those general-purpose bundles are burstable: a computer turn spends burst credits and then the process is idle again. When a turn stays slow after the credits are gone, move up a bundle. A second process is still the wrong fix.

Saren already has its static IP, so a stop and start keeps the address. In the Lightsail networking firewall, allow TCP 80 and 443. Leave 4173 closed. Node listens on `127.0.0.1` only. Point the match hostname's DNS record at the static IP already on the instance.

Use the web server already installed on the instance. A new Nginx `server` block, or a new Apache virtual host, proxies the match hostname to `127.0.0.1:4173` with buffering off, as written below. Install Caddy only when the instance has no web server yet.

A new Fly or Hetzner machine is a later choice, for a host that does nothing except this process. The free tiers that sleep an idle app still do not fit.

GitHub Pages, a request-scoped function, and a Workers isolate do not fit it either. Pages has no process. A function platform freezes memory between requests and limits how long one computer turn may run. A Workers isolate has no durable directory of snapshot files. Durable Objects would be a different design.

### Layout on the machine

| Path | What it holds |
|---|---|
| `/opt/empirata` | The git checkout. `npm ci` and `npm run build` run here. |
| `/var/lib/empirata/matches` | `MATCH_SNAPSHOT_DIR`. One `{id}.json` per match. |
| `/etc/empirata/match.env` | Mode `600`. The environment below. |
| `/etc/systemd/system/empirata-match.service` | Starts the process as a user that can read the checkout and write the snapshot directory. |
| The existing web server's site file | The public HTTPS listener for the match hostname. |

`match.env` contains:

```
HOST=127.0.0.1
PORT=4173
MATCH_SNAPSHOT_DIR=/var/lib/empirata/matches
MATCH_SNAPSHOT_CAP=300
MATCH_MAIL_URL=https://mail.example/empirata-turn
```

`MATCH_DEV` is absent. Node listens on localhost. Caddy is the only public listener. The unit's start command is `node scripts/multiplayer-match-server.mjs` with working directory `/opt/empirata` and `EnvironmentFile=/etc/empirata/match.env`. `Restart=on-failure`.

Caddy proxies `play.example` to `127.0.0.1:4173`. The event-stream path disables response buffering (`flush_interval -1` in Caddy). The first deploy times one Classic DOS grade-2 turn on that host and sets the proxy's read timeout above it. Start that timeout at 120 seconds until the measurement replaces it.

Caddy is a web server in the same role as Nginx or Apache. For this host it only reverse-proxies. It does not run PHP, and it does not serve the game files itself. Node serves `dist/` and `/match/*`. On the Lightsail instance, use the Nginx or Apache site that is already there. The Caddy block is for an instance that has no web server yet.

A Caddy site is the whole configuration. Naming the hostname is what asks Let's Encrypt for the certificate and renews it:

```
play.example {
  reverse_proxy 127.0.0.1:4173 {
    flush_interval -1
    transport http {
      read_timeout 120s
    }
  }
}
```

`reverse_proxy` is Nginx `proxy_pass` and Apache `ProxyPass`. `flush_interval -1` is Nginx `proxy_buffering off`. The event stream has to leave the proxy as each event is written. A buffered response would hold "Red is moving" until the buffer filled. The read timeout is `proxy_read_timeout` in Nginx. It has to stay open for a computer turn.

The same site in Nginx, with the certificate lines filled in by certbot:

```
server {
  listen 443 ssl;
  server_name play.example;
  location / {
    proxy_pass http://127.0.0.1:4173;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header Connection "";
    proxy_buffering off;
    proxy_read_timeout 120s;
  }
}
```

Apache can sit in the same place with `mod_proxy`, `ProxyPass / http://127.0.0.1:4173/`, and `flushpackets=on` so the event stream is not held. Caddy is the one written down here because the certificate is part of the site block. Use Nginx or Apache instead when that is the proxy already on the machine. The Node process and the environment file stay the same.

### Deploy and update

On the Lightsail instance, confirm the region and the bundle in the console, attach a static IP, and open TCP 80 and 443 in the instance firewall. Snapshot the instance. Install Node 24, the version in `package.json` `engines`. The blueprint's packaged Node is likely older. Clone the repository to `/opt/empirata`. Run `npm ci` and `npm run build`. Create the snapshot directory. Install the env file and the systemd unit. Add the match hostname to the web server that is already there, with the certificate you already use on that host. Leave `MATCH_DEV` unset. From another network, `GET https://play.example/match/health` returns `{ ok: true }`.

An update is:

```
cd /opt/empirata
git pull
npm ci
npm run build
systemctl restart empirata-match
```

Then request `/match/health` again and open an existing seat link. The revision is the one from before the restart. The event stream drops during the restart. The client calls `fetchView`.

Each night, copy `/var/lib/empirata/matches/*.json` to a second disk or an object store. Skip `*.tmp`. Those files are the only copy of a game that is in progress. A Hetzner backup add-on, or Fly volume snapshots, can do this. Restoring a file and restarting the process returns that match.

### Mail

The game process sends one HTTPS request per turn to `MATCH_MAIL_URL`. It does not run a mail server. The URL is a small relay that receives `{ to, round, link }` and sends "It is your turn" through Postmark or Resend. One letter per turn is the whole volume, so the smallest plan at either provider is enough. The sending domain gets SPF and DKIM records from that provider. The relay holds the provider API key. The game host holds only the relay URL.

### Phase 4 check

From two computers, using the public name and with `MATCH_DEV` unset: create a human match, play a command, restart the service, and return through the same link to the same revision. End a turn with an email set and receive one letter. End a turn with a blank email and receive none. Create a computer match and let a grade-2 turn finish inside the proxy timeout.

## Build order

Each phase is its own branch. The solo game keeps working after every phase.

### Phase 1 — session, no sockets

Create `src/multiplayer/multiplayer-match-protocol.ts` and `src/multiplayer/multiplayer-match-session.ts`. The session holds a `Game`, a revision, and the seat records. `view(seat)` returns `getPlayerView`. `apply(seat, envelope)` checks the seat and the revision, calls the existing engine function, and returns the new view. `create` accepts the campaign fields, the opponent kind, the grade, and an optional email. An `undo` envelope is rejected and the game is unchanged.

Write the `test()` names in `tests/match-session.test.mjs` from the test sketch. No HTTP and no `main.ts` edits in this phase.

### Phase 2 — the process

Create `scripts/multiplayer-match-server.mjs`. It imports the compiled session, serves `dist/`, and keeps a map of game id to session. It overwrites one snapshot file per game after each accepted command. It does not delete a snapshot because of its age. Add `npm run match`. Leave `scripts/server.mjs` alone.

When a notice is due and `MATCH_MAIL_URL` is set, the process `fetch`es that URL with the address, the round, and the seat link. Write the `test()` names in `tests/match-server.test.mjs` from the test sketch. The listener uses port `0` and closes before the file finishes.

### Phase 3 — the page talks to the process

Create `src/multiplayer/multiplayer-match-client.ts` for the token, the view fetch, the event stream, and posting commands. Create `src/multiplayer/multiplayer-match-page.ts`, which imports that client and exports `attachLiveMatch`. `src/ui/main.ts` calls `attachLiveMatch` once. A returned handle replaces local engine calls for that page load. No match rules are written in `main.ts`. Write the `test()` names in `tests/match-client.test.mjs` and `tests/match-page.test.mjs` from the test sketch.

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
- A second match process, a load balancer, and a database service.
- A mail transfer agent on the game host. Mail is the relay in the Hosting section.
- A version bump. This document does not ship a player-visible build.

## Act

1. Phase 1 branch, following the Implementation section: `src/multiplayer/multiplayer-match-protocol.ts`, `src/multiplayer/multiplayer-match-session.ts`, and the session tests only.
2. Stop until those tests pass. Phases 2 and 3 are separate branches.
3. Play the localhost spike with `MATCH_DEV=1` before any Lightsail purchase. Then put the process on the host in the Hosting section, with mail configured and `MATCH_DEV` unset, and play from two computers.
