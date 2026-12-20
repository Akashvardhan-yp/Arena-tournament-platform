#!/usr/bin/env sh
set -eu

cd "$(dirname "$0")/.."
umask 077
mkdir -p backups
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="backups/arena-league-${STAMP}.sql.gz"

docker compose --env-file .env -f docker-compose.production.yml exec -T mysql \
  sh -c 'exec mysqldump --single-transaction --routines --triggers -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"' \
  | gzip -9 > "$OUT"

test -s "$OUT"
chmod 600 "$OUT"
echo "Database backup created: $OUT"

# Keep a local rolling 14-day set. Copy encrypted backups off this server as well.
find backups -type f -name 'arena-league-*.sql.gz' -mtime +14 -delete
