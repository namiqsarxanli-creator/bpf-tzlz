#!/usr/bin/env bash
# Database dump (cron: /etc/cron.d/bpf - nightly, and every 30 min on the event day).
# Keeps 14 days in /srv/bpf-backups. A dump counts only when pg_dump exited 0 AND the file ends
# with pg_dump's own "dump complete" line; otherwise nothing is published and the exit code is 1.
set -euo pipefail
cd /srv/bpf
DIR=/srv/bpf-backups
mkdir -p "$DIR"
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
OUT="$DIR/bpf-$STAMP.sql.gz"
TMP="$OUT.tmp"
trap 'rm -f "$TMP"' EXIT

# pipefail: a failing pg_dump fails the whole line even though gzip itself succeeds
docker compose -f docker-compose.prod.yml exec -T db pg_dump -U bpf -d bpf --no-owner | gzip > "$TMP"

# the archive is whole, and pg_dump wrote its closing line (a cut-off dump has neither)
gzip -t "$TMP"
if ! gzip -dc "$TMP" | tail -n 5 | grep -q "PostgreSQL database dump complete"; then
  echo "backup incomplete: no end-of-dump marker" >&2
  exit 1
fi

mv "$TMP" "$OUT"
chmod 600 "$OUT"
find "$DIR" -name 'bpf-*.sql.gz' -mtime +14 -delete
echo "$OUT"
