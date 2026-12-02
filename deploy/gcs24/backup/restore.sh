#!/bin/bash
# Restores one backup into a database you name (create it empty first) and unpacks the
# uploads beside it. Usage: restore.sh <backup-file-name> <target-database> <uploads-dir>
set -euo pipefail

: "${PGHOST:?}" "${PGUSER:?}" "${PGPASSWORD:?}" "${BACKUP_PASSPHRASE:?}" "${BACKUP_DEST:?}"
name=${1:?backup file name} database=${2:?target database} uploads=${3:?uploads directory}

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
rclone copyto "$BACKUP_DEST/$name" "$work/archive"
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -pass env:BACKUP_PASSPHRASE -in "$work/archive" | tar -C "$work" -xf -
pg_restore --no-owner --no-privileges --exit-on-error --dbname "$database" "$work/db.dump"
mkdir -p "$uploads"
cp -a "$work/uploads/." "$uploads/"
echo "restored $name into $database; uploads: $(find "$uploads" -type f | wc -l) files"
