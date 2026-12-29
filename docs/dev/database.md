# The database

PostgreSQL 18, reached through Prisma. The tables stand in [`schema.prisma`](../../apps/api/prisma/schema.prisma), with a comment wherever a column is not obvious.

## Rules

- **Money is a whole number of Rappen.** Money that goes out is negative. No decimals anywhere.
- **A day is text, `2026-12-10`.** It comes from the bank like this and is never converted, so no time zone can move it.
- **Every booking has at least one part, and the parts add up to it.** A trigger checks this at the end of each transaction, so no program can break it.
- **Everything belongs to a household,** and goes with it when it is deleted.
- **Names of categories are stored in English.** The page translates them, until somebody gives one a name of their own.

## Tables

### People and logins

| Table | What it holds |
|---|---|
| `Household` | The two people and everything they share |
| `User` | A person. Email and password are empty until they have joined. |
| `Session` | A browser that is logged in. Only a fingerprint of its cookie. |
| `RecoveryCode` | Fingerprints of the codes for a lost phone. A used one is deleted. |
| `PasswordReset` | The link for a new password, one for each person |
| `LoginTries` | Wrong tries, to slow guessing down. Names nobody. |
| `LoginEvent` | What happened to a login, for 90 days |

### Bookings

| Table | What it holds |
|---|---|
| `Account` | A bank account, card or savings account. Without an owner it is a joint one. |
| `ImportBatch` | One imported file, so it can be taken back |
| `Transaction` | One booking, as the bank wrote it, with who may see it |
| `Split` | A part of a booking and its category. Most bookings have one. |
| `Merchant` | A shop, by a cleaned name |
| `Category` | Main categories and one level below |
| `Rule` | What the app has learned: this shop, maybe this amount, goes there |
| `Tag` | A name on bookings, across categories |
| `TransactionTag` | Which booking has which tag |

### The month and what comes next

| Table | What it holds |
|---|---|
| `CheckIn` | How far a person is with a month, and their goal |
| `Rating` | Was it worth it: yes, meh or no |
| `RecurringSeries` | What people decided about a regular bill. The bills themselves are found anew each time. |
| `Contract` | When something ends, and how early to cancel |
| `Experiment` | A saving that is being tried |
| `SavingsGoal` | What both save for |
| `Plan` | Other income and a usual month, for the forecast |
| `Scenario` | A saved "what if" |
| `ShareRule` | How the two share costs, from a day on |
| `Settlement` | Money one gave the other to even things out |

### The installation

| Table | What it holds |
|---|---|
| `BackupState` | When the last good backup was made |

## Who may do what

On a server, four roles share the work. If the app is broken into, its role still cannot change tables.

| Role | What it may do |
|---|---|
| `rappen` | Everything. Only `./server/rappen` uses it, inside the container. |
| `rappen_migrate` | Owns the tables and changes them for a new version |
| `rappen_app` | Reads and changes rows |
| `rappen_backup` | Reads everything, and notes when the last good backup was made |

The rights stand in [`roles.sql`](../../server/db/roles.sql), which runs at every start. On your own computer there is one role.

**What the database does not do yet:** keep the two people of a household apart. That is the work of `LedgerReader`. There is [a plan for a second wall](../plan-second-wall.md).

## Looking into it

```
psql "$(node scripts/db.mjs url)"
```

This opens the demo, if you have `psql` on your computer. `node scripts/db.mjs url NAME` gives the address of another database.

## Changing it

[How to add a migration](recipes.md#change-the-database) goes through it. In short: a migration that has run is never edited, it has to work on a full database, and it runs by itself at the next start.
