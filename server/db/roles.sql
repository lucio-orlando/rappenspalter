-- Who may do what in this database. ./server/rappen runs it at every start, before a backup and after a restore.
-- It can be repeated, and brings a server from an older version to the same state. All of it, or nothing.
--   rappen          the start account of PostgreSQL. No program uses it any more, only ./server/rappen inside the container.
--   rappen_migrate  owns the tables and changes them for a new version
--   rappen_app      reads and changes rows
--   rappen_backup   reads everything, and writes down when the last good backup was made
begin;
set local lock_timeout = '20s';
set local client_min_messages = warning;
select format('create role %I', name) from unnest(array['rappen_migrate', 'rappen_app', 'rappen_backup']) name
where not exists (select from pg_roles where rolname = name) \gexec
alter role rappen password :'owner';
alter role rappen_migrate login nosuperuser nocreatedb nocreaterole noreplication nobypassrls password :'migrate';
alter role rappen_app login nosuperuser nocreatedb nocreaterole noreplication nobypassrls password :'app';
alter role rappen_backup login nosuperuser nocreatedb nocreaterole noreplication nobypassrls password :'backup';
grant pg_read_all_data to rappen_backup;

-- Tables take their own sequences along.
select format('alter table public.%I owner to rappen_migrate', relname) from pg_class
where relnamespace = 'public'::regnamespace and relkind in ('r', 'p', 'v', 'm') and relowner <> 'rappen_migrate'::regrole \gexec
select format('alter type public.%I owner to rappen_migrate', typname) from pg_type
where typnamespace = 'public'::regnamespace and typtype in ('e', 'd') and typowner <> 'rappen_migrate'::regrole \gexec
select format('alter routine %s owner to rappen_migrate', oid::regprocedure) from pg_proc
where pronamespace = 'public'::regnamespace and proowner <> 'rappen_migrate'::regrole \gexec

revoke all on schema public from public;
-- The first migration asks for the schema, and PostgreSQL wants this right even when the schema is there.
select format('grant create on database %I to rappen_migrate', current_database()) \gexec
grant usage, create on schema public to rappen_migrate;
grant usage on schema public to rappen_app;
grant select, insert, update, delete on all tables in schema public to rappen_app;
grant usage, select on all sequences in schema public to rappen_app;
alter default privileges for role rappen_migrate in schema public grant select, insert, update, delete on tables to rappen_app;
alter default privileges for role rappen_migrate in schema public grant usage, select on sequences to rappen_app;
-- After a large import the app has the rows counted anew. Without this right that is left to PostgreSQL, which takes its time.
select format('grant maintain on public.%I to rappen_app', name) from unnest(array['Transaction', 'Split']) name where to_regclass(format('public.%I', name)) is not null \gexec
select 'grant update ("lastGood") on public."BackupState" to rappen_backup' where to_regclass('public."BackupState"') is not null \gexec
commit;
