#!/bin/bash
# One backup at start-up (so every deploy proves the chain works) and one every day
# at BACKUP_RUN_AT_UTC. Each run: dump the database, copy the uploads, pack, encrypt,
# upload, check the uploaded size, then delete old copies. /tmp/last_ok is touched only
# on full success; the container healthcheck watches it. Only names and sizes are logged.
set -euo pipefail

: "${PGHOST:?}" "${PGUSER:?}" "${PGPASSWORD:?}" "${PGDATABASE:?}"
: "${BACKUP_PASSPHRASE:?}" "${BACKUP_DEST:?}" "${UPLOADS_SOURCE:?}"

KEEP_DAYS="${BACKUP_KEEP_DAYS:-30}"
RUN_AT="${BACKUP_RUN_AT_UTC:-02:00}"
RETRY_SECONDS="${BACKUP_RETRY_SECONDS:-900}"
MAX_ATTEMPTS="${BACKUP_MAX_ATTEMPTS:-4}"
WORK=/tmp/backup

log() { echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) backup: $*"; }

# Each step ends with "|| return 1": set -e is off inside a function used as a condition.
backup_once() {
  local name local_size remote_size
  name="gcs24-portal-$(date -u +%Y%m%d-%H%M%S).tar.enc"
  rm -rf "$WORK" && mkdir -p "$WORK/data/uploads" || return 1

  pg_dump --format=custom --no-owner --no-privileges --no-password "$PGDATABASE" > "$WORK/data/db.dump" || return 1
  pg_restore --list "$WORK/data/db.dump" > /dev/null || return 1
  rclone copy "$UPLOADS_SOURCE" "$WORK/data/uploads" || return 1

  tar -C "$WORK/data" -cf - db.dump uploads |
    openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass env:BACKUP_PASSPHRASE -out "$WORK/$name" || return 1
  local_size=$(stat -c %s "$WORK/$name") || return 1

  rclone copyto "$WORK/$name" "$BACKUP_DEST/$name" || return 1
  remote_size=$(rclone lsl "$BACKUP_DEST/$name" | awk '{print $1; exit}') || return 1
  if [ "$remote_size" != "$local_size" ]; then
    log "upload size mismatch (local $local_size, remote ${remote_size:-none})"
    return 1
  fi

  # Old copies go only after the new one is confirmed.
  rclone delete "$BACKUP_DEST" --min-age "${KEEP_DAYS}d" --include "gcs24-portal-*.tar.enc" || return 1

  rm -rf "$WORK"
  date +%s > /tmp/last_ok
  log "ok $name ($local_size bytes)"
}

backup_with_retries() {
  local attempt
  for attempt in $(seq 1 "$MAX_ATTEMPTS"); do
    backup_once && return 0
    log "attempt $attempt of $MAX_ATTEMPTS failed"
    [ "$attempt" -lt "$MAX_ATTEMPTS" ] && sleep "$RETRY_SECONDS"
  done
  log "giving up until the next scheduled run"
  return 1
}

seconds_until_next_run() {
  local hour=${RUN_AT%%:*} minute=${RUN_AT##*:} now target
  now=$(date -u +%s)
  target=$((now - now % 86400 + 10#$hour * 3600 + 10#$minute * 60))
  [ "$target" -le "$now" ] && target=$((target + 86400))
  echo $((target - now))
}

if [ "${BACKUP_RUN_ONCE:-0}" = "1" ]; then
  backup_once
  exit
fi

backup_with_retries || true
while true; do
  sleep "$(seconds_until_next_run)"
  backup_with_retries || true
done
