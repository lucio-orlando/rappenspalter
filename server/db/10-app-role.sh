#!/bin/sh
# At the first start: a role for the app that can read and change rows, and nothing else.
set -eu
psql -v ON_ERROR_STOP=1 -v password="$APP_PASSWORD" -U "$POSTGRES_USER" -d "$POSTGRES_DB" <<'SQL'
create role rappen_app login nosuperuser nocreatedb nocreaterole password :'password';
SQL
sh /docker-entrypoint-initdb.d/grants.sh "$POSTGRES_DB"
