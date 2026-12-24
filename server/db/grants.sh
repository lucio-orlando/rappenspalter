#!/bin/sh
# What the role of the app may do in a database: with the tables there, and with those of later migrations.
# Runs at the first start (without a name, for the standard database) and after a restore.
set -eu
psql -v ON_ERROR_STOP=1 -U "${POSTGRES_USER:-rappen}" -d "${1:-$POSTGRES_DB}" <<'SQL'
revoke all on schema public from public;
grant usage on schema public to rappen_app;
grant select, insert, update, delete on all tables in schema public to rappen_app;
grant usage, select on all sequences in schema public to rappen_app;
alter default privileges in schema public grant select, insert, update, delete on tables to rappen_app;
alter default privileges in schema public grant usage, select on sequences to rappen_app;
SQL
