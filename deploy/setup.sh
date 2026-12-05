#!/usr/bin/env bash
# One-time (safe to re-run) setup of Empirata on Ubuntu 24.04 with Caddy.
# Usage: sudo bash setup.sh
set -euo pipefail

DOMAIN="${DOMAIN:-empirata.com}"
[ "$(id -u)" -eq 0 ] || { echo "Run with sudo." >&2; exit 1; }
command -v caddy >/dev/null || { echo "Caddy is not installed." >&2; exit 1; }
umask 022

echo "== Packages and Node 24"
apt-get update -q
apt-get install -y -q ca-certificates curl git gnupg
if ! node -v 2>/dev/null | grep -q '^v24\.'; then
  install -d -m 755 /etc/apt/keyrings
  curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key \
    | gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg
  echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_24.x nodistro main" \
    > /etc/apt/sources.list.d/nodesource.list
  apt-get update -q
  apt-get install -y -q nodejs
fi

echo "== Users and folders"
# empirata-build compiles the code; empirata runs it and cannot change it.
id empirata >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin empirata
id empirata-build >/dev/null 2>&1 || useradd --system --create-home --home-dir /var/lib/empirata-build --shell /usr/sbin/nologin empirata-build
install -d -m 755 /opt/empirata
install -d -m 755 -o empirata-build -g empirata-build /opt/empirata/releases
install -d -m 750 -o empirata -g empirata /var/lib/empirata /var/lib/empirata/matches

echo "== Update script"
# Installed once as root; later commits to main do not change what runs as root.
cat > /usr/local/sbin/empirata-update <<'UPDATE'
#!/usr/bin/env bash
# Build and switch to the newest commit on main. Roll back if it fails to start.
set -euo pipefail
umask 022
REPO=https://github.com/funkatron/empirata.git
BASE=/opt/empirata
exec 9>/run/empirata-update.lock
flock -n 9 || exit 0

sha=$(git ls-remote "$REPO" refs/heads/main | cut -f1)
[ -n "$sha" ] || { echo "Cannot read main." >&2; exit 1; }
previous=$(readlink -f "$BASE/current" || true)
[ "$previous" = "$BASE/releases/$sha" ] && exit 0
if [ "$(cat "$BASE/failed" 2>/dev/null || true)" = "$sha" ] && [ "${1:-}" != "--force" ]; then
  exit 0
fi

dir="$BASE/releases/$sha"
rm -rf "$dir"
if ! runuser -u empirata-build -- env HOME=/var/lib/empirata-build bash -c '
  set -e
  git init -q "$1"
  cd "$1"
  git fetch -q --depth 1 "$2" "$3"
  git checkout -q FETCH_HEAD
  npm ci --no-audit --no-fund
  npm run build
' _ "$dir" "$REPO" "$sha"; then
  echo "$sha" > "$BASE/failed"
  rm -rf "$dir"
  echo "Build failed for $sha." >&2
  exit 1
fi

ln -sfn "$dir" "$BASE/current"
healthy=no
if systemctl restart empirata; then
  for _ in $(seq 1 30); do
    if curl -fsS -m 2 http://127.0.0.1:4173/match/health >/dev/null 2>&1; then healthy=yes; break; fi
    sleep 1
  done
fi
if [ "$healthy" = no ]; then
  echo "$sha" > "$BASE/failed"
  if [ -n "$previous" ] && [ -d "$previous" ]; then
    ln -sfn "$previous" "$BASE/current"
    systemctl restart empirata
  else
    rm -f "$BASE/current"
  fi
  rm -rf "$dir"
  echo "Release $sha did not start." >&2
  exit 1
fi
rm -f "$BASE/failed"
echo "Deployed $sha."
# Keep the three newest releases.
ls -1dt "$BASE"/releases/* | tail -n +4 | xargs -r rm -rf
UPDATE
chmod 755 /usr/local/sbin/empirata-update

echo "== Services"
# The mail key is added by hand (see DEPLOYMENT.md). Only root can read it.
install -d -m 700 /etc/empirata
cat > /etc/systemd/system/empirata.service <<UNIT
[Unit]
Description=Empirata match server
After=network.target

[Service]
User=empirata
Group=empirata
WorkingDirectory=/opt/empirata/current
Environment=HOST=127.0.0.1 PORT=4173 MATCH_SNAPSHOT_DIR=/var/lib/empirata/matches
Environment=MATCH_PUBLIC_URL=https://$DOMAIN
EnvironmentFile=-/etc/empirata/mail.env
ExecStart=/usr/bin/node scripts/multiplayer-match-server.mjs
Restart=on-failure
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true
ProtectHome=true
ProtectSystem=strict
ReadWritePaths=/var/lib/empirata

[Install]
WantedBy=multi-user.target
UNIT
cat > /etc/systemd/system/empirata-update.service <<'UNIT'
[Unit]
Description=Deploy the newest Empirata main
Wants=network-online.target
After=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/empirata-update
UNIT
cat > /etc/systemd/system/empirata-update.timer <<'UNIT'
[Unit]
Description=Check for a new Empirata main every 5 minutes

[Timer]
OnBootSec=2min
OnUnitActiveSec=5min

[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable empirata

echo "== First deploy (a few minutes)"
/usr/local/sbin/empirata-update --force
systemctl restart empirata
systemctl enable --now empirata-update.timer

echo "== Caddy"
new=$(mktemp)
cat > "$new" <<CADDY
$DOMAIN {
	reverse_proxy 127.0.0.1:4173
}
CADDY
caddy validate --adapter caddyfile --config "$new"
if [ -f /etc/caddy/Caddyfile ] && ! cmp -s "$new" /etc/caddy/Caddyfile; then
  cp /etc/caddy/Caddyfile "/etc/caddy/Caddyfile.bak.$(date +%Y%m%d%H%M%S)"
fi
install -m 644 "$new" /etc/caddy/Caddyfile
rm -f "$new"
systemctl enable caddy
systemctl reload-or-restart caddy

echo
echo "Done. Open https://$DOMAIN/ (the certificate can take a minute)."
