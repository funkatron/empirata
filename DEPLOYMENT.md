# Deploying Empirata

| Address | What it serves | How it deploys |
| --- | --- | --- |
| https://app.empirata.com | The game, with multiplayer | Cloudflare, on a merge to `main`: [`docs/cloudflare-app-hosting.md`](docs/cloudflare-app-hosting.md) |
| https://empirata.com | The public site | Its own repository, `meadestreet/empirata-site` |
| https://meadestreet.github.io/empirata/ | The game without multiplayer | GitHub Pages, below |

## GitHub Pages

**Expected address:** `https://meadestreet.github.io/empirata/` after GitHub Pages is configured.

1. Create a **public** GitHub repository named `empirata` under `meadestreet`. Initialize with a README, leaving the default branch as `main`.
2. Commit the contents of this project repository (source files and `.github/workflows/pages.yml`) to `main`.
3. Under GitHub **Settings → Pages**, choose **Source: GitHub Actions**.
4. Open the **Actions** tab and check the **Test and publish Empirata** workflow. Use **Run workflow** if the earlier automatic run failed before Pages was enabled.
5. Open `https://meadestreet.github.io/empirata/`.

No local server is needed. The workflow builds and publishes changes whenever `main` is updated.

## One-file alternative for iPad-only setup

The accompanying `empirata-v0.2-single-file.html` is self-contained. In an empty repo, upload it as `index.html` through **Add file → Upload files**, commit, then enable Pages at **Settings → Pages → Deploy from a branch → main → /(root)**. This path requires no GitHub Actions or Node.js setup. Don't use both publishing methods for the same repository.

**Note:** The static app's test scenarios are incomplete and must be clearly labeled as such.

## Verification scope

CI selects verification from the complete base-to-tested-commit diff for PRs and main pushes. Known display-only changes (UI, public assets, unit naming, selected naming/smoke tests, and documentation) and multiplayer changes (`src/multiplayer/`, the Cloudflare Worker, the match server, how the site is staged, and their tests) run TypeScript, focused naming/result and match tests, standalone build, and all bundle/observer smoke checks. The same `verify` job gates deployment in both modes.

Engine files, including `presentation.ts` because it contains victory logic, dependency files, workflows, build scripts, unknown paths, and mixed changes require the full engine suite and coverage gates. Manual runs, empty diffs, missing history, and initial pushes also default to full. Renames include both source and destination paths. The job summary records which mode ran. Docs-only main pushes retain the existing workflow exclusion.

## The game on Cloudflare (app.empirata.com)

Live since 30 December 2026. See [`docs/cloudflare-app-hosting.md`](docs/cloudflare-app-hosting.md).

## Match server on AWS Lightsail (retired path)

**No address leads here since 30 December 2026.** The box still runs, as a way back, and still updates itself from `main`. The email steps below are for this box only: the live game sends and receives through Cloudflare. Remove this section once the box is gone.

Ubuntu 24.04 with Caddy installed. Allow ports 80 and 443 in the Lightsail firewall and attach a static IP.

Run `sudo bash deploy/setup.sh` once. It installs Node 24, builds `main`, runs the match server as a service behind Caddy, and checks for a new `main` every five minutes. A release that fails to build or start is not kept. The check does not wait for GitHub CI.

- Server log: `sudo journalctl -u empirata -n 50`
- Event diagnostics: `sudo journalctl -u empirata --since "1 hour ago" --no-pager | grep diag`
- From a browser: **Game → Copy diagnostics** (that seat only; server entries reset when the server restarts)
- Whole seat links and emails appear only with `MATCH_DEV=1`; otherwise only the first and last three characters
- Every seat line ends in `key=abc...xyz`. One seat's lines: `sudo journalctl -u empirata --no-pager | grep -F 'key=abc...xyz'`
- Deploy log: `sudo journalctl -u empirata-update -n 50`
- Deploy now: `sudo empirata-update --force`
- Saved matches: `/var/lib/empirata/matches`

Changes to the update script or service files need `deploy/setup.sh` to be run again.

### Email (Resend)

Players who enter an address get their seat link when they create a match or save the address. No other email is sent.

1. Create a [Resend](https://resend.com) account.
2. [Verify the domain](https://resend.com/docs/dashboard/domains/introduction) `empirata.com` by adding the DNS records Resend shows.
3. Create an API key with sending access only.
4. Run `sudo bash deploy/setup.sh` again from a current copy of the script.
5. Save the key on the server. Paste this line, then paste the key at the prompt (it is not shown):

```
read -rsp 'Resend key: ' K; echo; printf 'RESEND_API_KEY=%s\nMAIL_FROM="Empirata <turns@empirata.com>"\n' "$K" | sudo install -m 600 /dev/stdin /etc/empirata/mail.env; unset K; sudo systemctl restart empirata
```

Limits per 24 hours: 90 emails in total, and 5 to one address. The counts reset when the server restarts. Results appear in the server log as `seat mail ...`.

### Receiving mail (Resend)

Mail sent to any address at `empirata.com` is forwarded to one inbox. Resend receives it and calls `https://empirata.com/mail/inbound`. The server checks the webhook signature and forwards the message with its attachments. Forwards count toward the same Resend plan as seat link emails, so they are capped at 40 per 24 hours. Only forwards that go through count, and the count resets on restart.

1. In Resend, add the domain `empirata.com` itself, turn on **Enable receiving**, and add the records it shows, including the MX record on the main domain.
2. In Resend, go to **Webhooks → Add Webhook**. Use `https://empirata.com/mail/inbound` and the event `email.received`. Copy the signing secret.
3. Run `sudo bash deploy/setup.sh` again if it has not been run since the email step, then save the secret and the inbox. Paste this line, then paste the secret at the prompt (it is not shown):

```
read -rsp 'Webhook secret: ' W; echo; printf 'RESEND_WEBHOOK_SECRET=%s\nMAIL_FORWARD_TO=coj@funkatron.com\nMAIL_FORWARD_FROM="Empirata <forward@empirata.com>"\n' "$W" | sudo tee -a /etc/empirata/mail.env >/dev/null; unset W; sudo systemctl restart empirata
```

4. Send a test message to `hello@empirata.com`. Check the log with `sudo journalctl -u empirata --since "10 minutes ago" --no-pager | grep inbound`.

If a forward fails, the server answers with an error and Resend retries. Anyone can email the domain, so a flood stops at the daily cap instead of using up seat link emails.
