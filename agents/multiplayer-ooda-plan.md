# Multiplayer OODA — live turns and play-by-mail

Planning record for a later implementation. This document does not change rules, saves, or the UI.

**Recommendation.** Keep Interstel's sequential turn. Live play and play-by-mail are two deliveries of that same turn. One host holds the only full `Game`. Each seat receives `getPlayerView` for its faction and submits commands. A save file is a personal record, never the authority for a shared game.

## Observe

Facts from the current rules lab. No multiplayer code exists.

| Fact | Evidence |
|---|---|
| The published app is a static site. `scripts/server.mjs` serves files from `dist/`. GitHub Pages publishes the build. Nothing in the repo accepts a connection from a second player. | `scripts/server.mjs`, `DEPLOYMENT.md`, `.github/workflows/verify.yml` |
| A match is one in-memory `Game`. The browser keeps that object, including `tiles`, every unit, every faction's `knowledge`, and `rng`. | `src/ui/main.ts` (`let game`), `src/engine/types.ts` (`Game`) |
| Export writes that whole object as JSON. Import checks shape and ruleset (`schema: 1`, `ruleset: 'interstel-2.05'`, 100×60 terrain, efficiencies fixed at 50). Import does not check that the file is a legal successor of a previous authoritative state. | `exportSave` / `importSave` in `src/engine/save.ts` |
| The lab UI will only load a save whose `active` faction is blue. The engine itself will move whichever faction is `active`. | `src/ui/main.ts` import path; `moveUnit` checks `unit.owner === game.active` in `src/engine/game.ts` |
| Turns are sequential. `endTurn` repairs and settles the active faction, advances `active` through `players`, increments `round` when the sequence wraps, runs `beginTurn`, then `executeStandingOrders`. | `endTurn` in `src/engine/game.ts` |
| Fog is already a separate object. `getPlayerView(game, faction)` returns that faction's chart, its own cities and units, sightings, and events addressed to it or to nobody. It does not include `tiles`, `rng`, or other factions' knowledge. | `getPlayerView` / `buildCells` in `src/engine/knowledge.ts` |
| Each successful move, fight, and assault calls `updateAllKnowledge`, so sightings and sentry wakes update during the active turn, before the next seat acts. | `moveUnit` in `src/engine/game.ts`, `updateAllKnowledge` in `src/engine/knowledge.ts` |
| Computer seats already play through `playAiOpponent`, which is knowledge-limited and then applied by the engine. `labRoundPhases` runs those seats only inside the local process. | `playAiOpponent`, `labRoundPhases` in `src/engine/game.ts` |
| The manual requirement is hot-seat humans and play-by-mail by passing a save around. Empirata has not implemented either. | IMP-090 in `docs/Empirata_Classic_Rules_Specification_v0.1.md` |
| Factions are `blue`, `red`, and `green`. A game's `players` array is the seat list. Green knowledge exists even in two-player labs. | `FactionId`, `Player` in `src/engine/types.ts` |
| Legal mutations a seat needs are already named functions: `moveUnit`, `stayUnit`, `setOrder`, `selectProduction`, `loadShip`, `unloadShip`, `embarkArmy`, `disembarkArmy`, `boardFighter`, `launchFighter`, `endTurn`, and `respondClassicResign`. | `src/engine/game.ts`, `respondClassicResign` in `src/engine/ai/classic-resign.ts` |

## Orient

Constraints that bound the design.

1. **Rules stay sequential.** Interstel 2.05 is one faction acting, then the next. A simultaneous or real-time-strategy resolution would be a different game. "Real time" in this plan means the other human is present while the active seat plays. It does not mean units move on a shared clock.
2. **Fog stays faction knowledge.** IMP-073: hidden live state is not a client API. Multiplayer must not weaken that for convenience.
3. **The rules lab stays local.** Single-player, computer-versus-computer, and JSON saves keep working. Shared games are a new session wrapped around the same engine. Seat secrets and revisions do not go inside `Game`, so schema-1 saves stay valid.
4. **GitHub Pages cannot be the authority.** A static host can ship the client. The full `Game` has to live where neither player can read the response body and edit it.
5. **Classic play-by-mail trusted the file.** Whoever held the save could read every unit and rewrite the JSON into another legal-looking state. Copying that pattern reproduces the hijack. Passing `exportSave` output between players is the failure mode this plan refuses.
6. **A local hot-seat blank is courtesy, not a control.** On one browser the full `Game` is still in memory. Hiding the map between turns matches the manual's table experience. It does not stop the person at the keyboard.
7. **Watching is not a reaction window.** Sentries wake during the opponent's movement, and the woken seat acts on its own later turn. Live updates may show a contact when it enters that seat's chart. They must not accept commands from a seat that is not `active`.
8. **Modern AI strategy stays frozen.** A computer seat, if one is in the match, runs the existing policy on the host. The client never supplies the computer's moves.
9. **One behavior change per later PR.** This document is the map. The first code PR should be the command gate and its tests, with no sockets and no UI.

## Hijack model

A hijack here is any way a person plays a seat they were not given, rewrites accepted history, or learns hidden state. Casual editing of a mailed save is the same class of problem as a stolen session.

| Way in | What is true today | Control |
|---|---|---|
| Read the hidden map | The browser and the save contain `tiles`, every unit, all `knowledge`, and `rng`. | The host stores `Game`. A seat's response is `getPlayerView` for that seat, plus session fields (`revision`, whose turn, outcome). The response has no `tiles`, no `rng`, and no other faction's knowledge. |
| Rewrite a save and upload it | `importSave` accepts any well-formed file. | The host never accepts a `Game` document from a client. Resume is "fetch my view," not "import JSON." |
| Play the other faction | `active` is a field in the file. The lab UI only refuses this for blue. | Every command carries a seat credential. The host applies it only when that credential's faction is `game.active`. `moveUnit` already rejects a unit owned by someone else; the seat check comes first so `endTurn` cannot be called out of turn either. |
| Guess or forward an invite | No invites exist. | The game id is unguessable. The invite is a one-time join code, not the seat secret. Redeeming it returns the seat secret in the response body and burns the code. The secret is not put in a URL, where it would leak through logs, referrers, and screenshots. |
| Steal a seat secret | No secrets exist. | The host stores a hash of a 256-bit secret and compares it in constant time. Rotating the secret invalidates the previous one. The creator's credential authorizes the creator's seat only. There is no "play as" operation. |
| Lose a secret and get locked out | Local autosave is the resume path. | Optional email at join, used for turn mail and a one-time recovery that mints a new secret and burns the old. Recovery codes are shown to the joining player, not retained as a creator master key. A creator who keeps every recovery code can take every seat. |
| Share one seat across two devices | One local game. | One secret authorizes that seat. A second device with the secret is the same seat. Conflicting commands lose on `revision` (below). Rotation is how a player kicks a copy they no longer trust. |
| Roll back or savescum | Re-import an older JSON, or edit `rng`. | History is a revision counter plus an append-only command log. A command names the revision it was built against. A stale revision is rejected and the stored game is unchanged. The client is not given `rng`, so it cannot preview the host's combat draws. |
| Undo after seeing the result | The lab can reload a save. | The first multiplayer slice has no undo. An acknowledged command has happened. A later slice may allow undo only when that command revealed no new chart cell, no new sighting, and drew no random number. Undo after a reveal is a savescum, and a live opponent may already have been pushed the contact. |
| Fork the match | Two browsers can edit two copies. | One host actor applies commands one at a time. Each command has a client `commandId`. The same id and the same body return the stored result. The same id and a different body is a conflict. |
| Inject the computer's moves | `playAiOpponent` is a local function. | The client command list has no "run the AI" operation. After a legal `endTurn`, the host runs computer seats itself until the next human seat or the match ends. |
| Learn that something happened in the fog | A full save shows every move. | The host does not tell a waiting seat that `revision` increased when that seat's view is unchanged. That notice would be an activity oracle. Async mail goes out when it becomes that seat's turn. Live presence ("Blue is moving") is allowed only because both players opted into live delivery. |
| Watch both charts at once | `mergeSpectatorPlayerViews` unions two factions for the computer-versus-computer lab. | That union is a lab spectator. A shared match does not send it. A referee view, if it ever exists, is a separate opted-in seat, not the default. |
| Read someone else's combat log | `getPlayerView` keeps events whose `recipient` is that faction or `null`. | Phase 1 audits every `log` call. An event a seat must not know gets a specific recipient. A `null` recipient is public to every seat and has to be safe for all of them. |
| Brute-force a join code | — | Join codes are long and random, single use, and rate-limited. Game ids are not sequential. |
| Sit on the host's disk or logs | — | The host does not log full `Game` JSON. Command logs store the operation and a state hash, not a second copy of the hidden map pasted into an access log. |

Offline cryptographic mail — a sealed blob the players pass around with no host at adjudication time — does not work for this game. Re-sealing the next state requires the private key. Whoever has that key can open the hidden map. The trusted party that applies commands and re-seals is the host. Mail is how a player is told it is their turn.

## Decide

### Session, not a new ruleset

A shared match is a `Session` beside the engine:

- `gameId`, `revision`, `stateHash`
- `delivery`: `live` or `async`
- `seats`: for each faction actually in `players`, `human` or `computer`, plus the secret hash
- `game`: the engine `Game`, host memory only
- `log`: accepted commands

`delivery` changes notification and presence. It does not change `endTurn`, standing orders, fog, combat, or production. A player may close the laptop in a live match and finish the same turn later. Commands already acknowledged stay acknowledged.

### Command gate

The client sends an envelope:

- `commandId`: unique per attempt
- `revision`: the revision the client last saw
- `command`: one of `moveUnit`, `stayUnit`, `setOrder`, `selectProduction`, `loadShip`, `unloadShip`, `embarkArmy`, `disembarkArmy`, `boardFighter`, `launchFighter`, `respondResign`, `endTurn`

The host checks the credential, checks the seat is the one allowed to act, checks `revision`, applies the existing engine function, appends the log, and increments `revision`. `respondResign` is legal for the human named by `classicResignPending`, which is the one current exception to "only `active` may act," and only while a resignation offer is blocking.

Unknown operations are rejected. There is no command that replaces `units`, `cities`, `tiles`, `knowledge`, or `rng`.

### What a seat is allowed to see while waiting

During the opponent's turn the waiting seat cannot act. In a live match, if a move changes that seat's chart, the host pushes the new view. In an async match, the seat hears nothing until `active` becomes them. Opening the game then shows every contact the opponent's turn already wrote into their knowledge, which is the same information classic play would show at the start of their turn.

### Host

Phases 1 does not choose a vendor. The host needs a single writer per game, private storage for the `Game`, and a way to push a view to a connected live seat. A per-game actor (for example a Cloudflare Durable Object) fits that shape. A small locked Node service also fits. GitHub Pages stays the static client.

Transport sketch, once a host exists:

- `POST /games` creates a match and returns the creator's seat secret once.
- `POST /games/:id/join` redeems a join code and returns that seat's secret once.
- `POST /games/:id/commands` with the secret as a bearer token applies one envelope.
- `GET /games/:id/view` returns the caller's `PlayerView` and `revision`.
- Live matches also open a stream that pushes a new view when that seat's chart changes, and presence while the opponent is in a live turn.

CORS is limited to the Pages origin. Secrets travel in the `Authorization` header.

### Build order

Each phase is independently reviewable. Later phases are not started by this document.

| Phase | Ships | Does not ship |
|---|---|---|
| 0, this record | The decision and the hijack list. | Engine or UI edits. |
| 1, command gate | A pure function that applies one envelope to a `Game` plus a session revision, with tests: wrong seat, other faction's unit id, stale revision, idempotent replay, conflicting replay, and a view-leak check that the returned JSON has no hidden terrain, no foreign unit that is not a sighting, no `rng`, and no other knowledge object. Computer seats run only as a consequence of `endTurn`. | Network, accounts, UI. |
| 2, live host | The host above, seat secrets, join codes, and a client that plays from the view instead of from a local `Game`. Reconnect fetches the view; the turn is still there. | Email, clocks, matchmaking. |
| 3, async delivery | The same host with `delivery: 'async'`, turn notification, and optional recovery email. No forfeit clock. A stall is a social problem until a later explicit rule says otherwise. | Sealed offline save files. |
| Later, only if asked | Blind undo. A stall timer that ends a turn through the real `endTurn` (standing orders still run). A local hot-seat curtain for the manual's same-machine game, documented as courtesy. A referee view. | Simultaneous movement. Client-authoritative saves. |

### Out of scope

- Replacing the rules lab or changing schema-1 import for single-player saves.
- Matchmaking, ratings, chat, and accounts as a requirement for the first host.
- Any change to classic DOS AI decisions.
- Teaching the client the combat random sequence.

### Defaults worth challenging before phase 1

These are the choices phase 1 will assume if nobody objects.

1. Live play is sequential and fogged, not a shared clock.
2. Play-by-mail is an async turn on the host. The message contains a link, not a save.
3. The first code is the in-process command gate, not a server and not a hot-seat screen.
4. Acknowledged commands do not undo.
5. The protocol allows two or three human seats. The first UI can be two.
6. No stall clock.
7. Version numbers stay put until a player-visible build ships. This record is not one.

## Act

1. Review this record, especially the defaults above.
2. Phase 1 branch: add the command gate and the tests in the table, calling the existing engine functions, without a new rules path.
3. Add a view-leak fixture that places an enemy unit outside detection and asserts it is absent from the serialized seat response.
4. Keep host, mail, and UI work off that branch.
