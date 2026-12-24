#!/bin/sh
# In the backup container.   daily: now and every day   once: now   open KEY < file.age > dump: opens one   new-key: makes a key
set -eu
set -o pipefail
umask 077
once() {
  name="rappenspalter-$(date +%Y-%m-%d-%H%M%S).dump.age"
  # Written under another name first, so that half a backup never looks like a whole one.
  if pg_dump --format=custom | age -r "$BACKUP_TO" > "/backups/.$name" && [ -s "/backups/.$name" ]; then
    mv "/backups/.$name" "/backups/$name"
    echo "Backup: $name"
  else
    rm -f "/backups/.$name"
    echo "Backup FAILED" >&2
    return 1
  fi
  # Old ones go only after a new one is there.
  find /backups -maxdepth 1 -name 'rappenspalter-*.dump.age' -mtime "+$KEEP_DAYS" -delete
}
case ${1:-} in
  daily) trap 'exit 0' TERM INT; while :; do once || true; sleep 86400 & wait $!; done ;;
  once) once ;;
  open) age -d -i "$2" ;;
  new-key) age-keygen 2>/dev/null ;;
  *) echo "daily | once | open KEY | new-key" >&2; exit 1 ;;
esac
