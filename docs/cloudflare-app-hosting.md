# The game on Cloudflare (app.empirata.com)

Status: **live at https://app.empirata.com and https://empirata-app.funkatron.workers.dev since 30 December 2026.** https://empirata.com has served the public site since the same day. The old Lightsail box still runs, but no address leads to it ([`DEPLOYMENT.md`](../DEPLOYMENT.md)).

| Address | What it serves | Repository |
| --- | --- | --- |
| https://app.empirata.com | The game and its match server: the Worker `empirata-app` in `workers/match/` | this one |
| https://empirata.com | The public site: the Worker `empirata-site` | `meadestreet/empirata-site` |

## Email

| Direction | How it works |
| --- | --- |
| Out | The Worker sends seat links from `turns@empirata.com` through its `EMAIL` binding (Cloudflare Email Sending). Limits per 24 hours: 90 in total, 5 to one address |
| In | Cloudflare Email Routing forwards `help@`, `info@` and every other `empirata.com` address to Edward's inbox |

An address a player enters is stored with their match. The directory also lists it, to count the daily limit; entries older than a day are deleted when the next email is requested. The privacy note is on https://empirata.com, in `meadestreet/empirata-site`: change it when this changes.

## How it is built

| Part | What it does |
| --- | --- |
| `workers/match/src/index.ts` | Answers `/match` and `/match/*`. Everything else is a static file |
| `MatchObject` | One Durable Object per match: the game, the last eight accepted commands, 200 diagnostic lines per seat, and live updates |
| `DirectoryObject` | One object for all matches: which match a seat belongs to, the limit of 300 matches, and the daily mail limits. It stores a hash of each seat token, never the token |
| `scripts/stage-worker.mjs` | Copies `dist/` to `workers/match/site/`, marks the game page and puts it at the root, sends `/play/` to the root, and points the game's website link at empirata.com |

`npm run match` still runs the Node server for local play. Both must answer the match routes the same way: `tests/match-server.test.mjs` and `tests/match-worker.test.mjs` hold the same cases. A change to one server needs the same change in the other.

## Commands

| Command | What it does |
| --- | --- |
| `npm run check:worker` | Builds, then checks the Worker's types |
| `node --test tests/match-worker.test.mjs` | Tests the Worker locally. Run `npm run build` first |
| `node --test smoke/match-worker.mjs` | Two browser windows play three rounds. Run `npm run build` first |
| `npm run stage:worker && npx wrangler dev --config workers/match/wrangler.jsonc` | Runs the Worker on this machine |
| `npx wrangler deploy --dry-run --config workers/match/wrangler.jsonc` | Checks that it would deploy, without deploying |

## One-time setup

Done on 30 December 2026. Kept for the next time a token is needed.

1. In Cloudflare, open **My Profile → API Tokens → Create Token** and use the template **Edit Cloudflare Workers**, limited to the account.
2. In this repository, open **Settings → Secrets and variables → Actions**. Add the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
3. On the **Variables** tab, add `CLOUDFLARE_APP_DEPLOY` with the value `on`.
4. Run the **Verify and build Empirata** workflow on `main`. The first deploy creates the Worker at its `workers.dev` address only.
5. For email, the account needs the Workers Paid plan, and `empirata.com` must be added under **Compute → Email Service → Email Sending**. The Worker needs no mail key.

**Done when** a full test match works at the `workers.dev` address.

## The address

`routes` in `workers/match/wrangler.jsonc` attaches `app.empirata.com`. The deploy token needs **Zone > Workers Routes > Write** for `empirata.com` to change it. Attach `empirata.com` to the public site only while `https://app.empirata.com/match/health` answers.

## What to know first

- **Games saved in a browser do not carry over.** Browsers keep saves per address, so `app.empirata.com` starts empty. Export a save from the old address and import it at the new one.
- **Matches on the Lightsail box are not imported** (Edward, 30 December 2026).
- **GitHub Pages keeps publishing** the game without multiplayer, at https://meadestreet.github.io/empirata/.

## How a deploy runs

The `cloudflare` job in `.github/workflows/verify.yml` runs on every push to `main` after `verify` and `browser-smoke` pass. A failed check stops the deploy. Pushes that change only `docs/` do not run it.

## Turning it off

Delete the variable `CLOUDFLARE_APP_DEPLOY` to stop deploys. Deleting the Worker `empirata-app` in Cloudflare also deletes every match it holds.
