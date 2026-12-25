#!/usr/bin/env sh
set -eu

cd "$(dirname "$0")/.."
umask 077
mkdir -p backups
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="backups/arena-league-${STAMP}.sql.gz"
MEDIA_OUT="backups/arena-media-${STAMP}.tar.gz"

docker compose --env-file .env -f docker-compose.production.yml exec -T mysql \
  sh -c 'exec mysqldump --single-transaction --routines --triggers -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"' \
  | gzip -9 > "$OUT"

docker compose --env-file .env -f docker-compose.production.yml exec -T api \
  tar -czf - -C /var/www/arena/writable uploads > "$MEDIA_OUT"

test -s "$OUT"
test -s "$MEDIA_OUT"
chmod 600 "$OUT" "$MEDIA_OUT"
echo "Database backup created: $OUT"
echo "Media backup created: $MEDIA_OUT"

# Keep a local rolling 14-day set. Copy encrypted backups off this server as well.
find backups -type f \( -name 'arena-league-*.sql.gz' -o -name 'arena-media-*.tar.gz' \) -mtime +14 -delete
