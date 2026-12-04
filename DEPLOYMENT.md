# Publish Empirata on GitHub Pages

**Expected address:** `https://funkatron.github.io/empirata/` after GitHub Pages is configured.

1. Create a **public** GitHub repository named `empirata` under `funkatron`. Initialize with a README, leaving the default branch as `main`.
2. Commit the contents of this project repository (source files and `.github/workflows/pages.yml`) to `main`.
3. Under GitHub **Settings → Pages**, choose **Source: GitHub Actions**.
4. Open the **Actions** tab and check the **Test and publish Empirata** workflow. Use **Run workflow** if the earlier automatic run failed before Pages was enabled.
5. Open `https://funkatron.github.io/empirata/`.

No local server is needed. The workflow builds and publishes changes whenever `main` is updated.

## One-file alternative for iPad-only setup

The accompanying `empirata-v0.2-single-file.html` is self-contained. In an empty repo, upload it as `index.html` through **Add file → Upload files**, commit, then enable Pages at **Settings → Pages → Deploy from a branch → main → /(root)**. This path requires no GitHub Actions or Node.js setup. Don't use both publishing methods for the same repository.

**Note:** The static app's test scenarios are incomplete and must be clearly labeled as such.

## Verification scope

CI selects verification from the complete base-to-tested-commit diff for PRs and main pushes. Known display-only changes (UI, public assets, unit naming, selected naming/smoke tests, and documentation) run TypeScript, focused naming/result tests, standalone build, and all bundle/observer smoke checks. The same `verify` job gates deployment in both modes.

Engine files, including `presentation.ts` because it contains victory logic, dependency files, workflows, build scripts, unknown paths, and mixed changes require the full engine suite and coverage gates. Manual runs, empty diffs, missing history, and initial pushes also default to full. Renames include both source and destination paths. The job summary records which mode ran. Docs-only main pushes retain the existing workflow exclusion.

## Match server on AWS Lightsail (empirata.com)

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
