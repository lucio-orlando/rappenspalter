# Plan: a second wall in the database

**Not built. This is a plan to decide on.** Today only the app decides who sees what (`LedgerReader` and the guards). If one query forgets the question, nothing behind it asks again. PostgreSQL can: with row-level security it leaves out rows the viewer may not see, whatever the query says.

**What it helps against:** a mistake in the app, now or in a later version. **What it does not help against:** somebody who can run their own code in the api. The api tells the database who is looking, so such a person could say anything. Nor against root on the server.

## Which tables

| Step | Tables | Rule |
|---|---|---|
| 1. Households apart | All with a `householdId` (Household, Account, Transaction, Category, Merchant, Rule, Tag, Contract …), and those that hang on one (Split, TransactionTag, Rating) | Only the household of the viewer |
| 2. The two apart | Transaction, Split, TransactionTag, Rating | Own accounts, and what both can see. The same rule as `SHOWN_TO_BOTH`, written once as a function in SQL |
| | Rule, ImportBatch, Account, CheckIn | Private rules, imports and account numbers of the other person. For CheckIn first decide what the partner sees before both are done |

Left out: Session, LoginEvent, LoginTries, RecoveryCode, PasswordReset, BackupState and User. A login happens before there is a viewer. They stay behind the app.

## How the viewer reaches the database

- Each piece of work runs in a transaction that begins with `select set_config('rappen.viewer', $1, true)`. The `true` means: only for this transaction. When the connection goes back to the pool, nothing of it is left, so the next person never inherits it.
- Without a viewer the rules show **nothing**. A forgotten place then shows an empty page and never too much.
- One class hands out the database for a viewer. The plain client is only allowed for the login and the timers, and lint refuses it elsewhere, as it does today for transactions.
- `exclusively` already opens a transaction, so writing needs one more line there. Reading is the larger part: 39 files use the database.

## What must go on working

- **Shared totals.** "Only you, total shared" needs the sum of rows the partner may not see. That becomes one small function in the database with more rights, which gives back sums per month and never rows. The same goes for an import that finds the other half of a transfer in a private account, and for the check whether an account number exists already. These functions are the holes in the wall, so there must be few, and each needs a test of its own.
- **Migrations** run as `rappen_migrate`, which owns the tables. The rules do not apply to an owner.
- **Backups** run as `rappen_backup`. It needs the right to pass the rules (`bypassrls`). Without it `pg_dump` stops with an error, so a backup with holes cannot happen unnoticed.
- **A restore** runs as the start account and brings the rules along, because they are part of the backup. Old backups get them from the migration.
- **On your own computer** the app uses the owner of the tables today, so nothing would apply there. It would need the small role too, also in the tests.

## The price

- One more round trip to the database for each request, and queries that run side by side today would run one after the other. For two people I expect that not to be felt, but it has to be measured on the year and trend pages with five years of rows.
- The rule exists twice, in TypeScript and in SQL. A change to one without the other hides too much, which is annoying but safe, or is caught by the tests.
- Errors become quieter: a missing row instead of a clear message.

## How to test it

1. Take the filter out of `LedgerReader` in a test. The partner's hidden rows must still not appear. This is the test that proves the wall.
2. For every table and both people: the rows of the app and the rows of the database are compared, on the demo household and on the household of extremes.
3. Two people at once on a pool with one connection, a thousand times: nobody sees the other's rows.
4. A new table with a `householdId` and without a rule makes a test fail.
5. The existing tests for privacy, plus update, backup and restore from an old version with `pnpm check:server`.

## Suggestion

Build step 1 and step 2 one after the other, each as a branch of its own, and not before the server has run quietly for some weeks. Step 1 is simple and has almost no holes. Step 2 is what protects the two of you from each other, and it is the harder part.

If you want only one of them, take step 2 for Transaction, Split and TransactionTag. That is where the hidden rows are.
