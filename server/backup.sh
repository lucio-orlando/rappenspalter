#!/bin/sh
# In the backup container.   daily: now and every day   once: now   open KEY < file.age > dump: opens one   new-key: makes a key
set -eu
set -o pipefail
umask 077
# So many always stay, however old they are.
KEEP_AT_LEAST=14
NAMES='rappenspalter-[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]-[0-9][0-9][0-9][0-9][0-9][0-9].dump.age'

# Dumps, encrypts, and reads the whole dump back at the same time. It only passes through memory: nothing readable is ever written to a disk.
dump_to() {
  pipe=$(mktemp -u /tmp/check.XXXXXX)
  mkfifo "$pipe"
  pg_restore --file=/dev/null < "$pipe" &
  reader=$! good=yes
  pg_dump --format=custom | tee "$pipe" | age -r "$BACKUP_TO" > "$1" || good=no
  wait "$reader" || good=no
  rm -f "$pipe"
  [ "$good" = yes ] && [ -s "$1" ]
}

# So that the app can say when the last good one was made. An older app has no place for it.
tell_app() {
  psql -qAt -v ON_ERROR_STOP=1 > /dev/null <<'SQL'
select to_regclass('public."BackupState"') is not null as there \gset
\if :there
update "BackupState" set "lastGood" = now() where "id" = 1;
\endif
SQL
}

# By the day in the name: the time of a file changes when somebody copies it.
forget_old() {
  case $KEEP_DAYS in '' | *[!0-9]*) echo "KEEP_DAYS is not a number, so nothing old is deleted" >&2; return 0 ;; esac
  limit=$(date -d "@$(($(date +%s) - KEEP_DAYS * 86400))" +%Y-%m-%d)
  find /backups -maxdepth 1 -type f -name "$NAMES" | sort -r | tail -n "+$((KEEP_AT_LEAST + 1))" | while read -r file; do
    day=${file#/backups/rappenspalter-}; day=${day%-??????.dump.age}
    if expr "$day" '<' "$limit" > /dev/null; then rm -f "$file"; fi
  done
}

once() {
  # What an interrupted one has left.
  find /backups -maxdepth 1 -type f -name ".$NAMES" -mmin +120 -delete
  name="rappenspalter-$(date +%Y-%m-%d-%H%M%S).dump.age"
  # Written under another name first, so that half a backup never looks like a whole one.
  if dump_to "/backups/.$name"; then
    mv "/backups/.$name" "/backups/$name"
    echo "Backup: $name"
  else
    rm -f "/backups/.$name"
    echo "Backup FAILED" >&2
    return 1
  fi
  tell_app || echo "The app was not told about this backup" >&2
  # Old ones go only after a new one is there.
  forget_old
}
case ${1:-} in
  # After a failure every hour, until it works.
  daily) trap 'exit 0' TERM INT; while :; do if once; then pause=86400; else pause=3600; fi; sleep "$pause" & wait $!; done ;;
  once) once ;;
  open) age -d -i "$2" ;;
  new-key) age-keygen 2>/dev/null ;;
  *) echo "daily | once | open KEY | new-key" >&2; exit 1 ;;
esac
