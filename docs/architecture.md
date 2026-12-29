# Architecture

A web app for two people. One api, one database, one page, and a core of plain functions that does the thinking.

```mermaid
flowchart LR
  browser["Browser<br/>React"] -->|https| proxy["Caddy<br/>certificate, page, rules"]
  proxy -->|/api| guard
  subgraph api["api (NestJS)"]
    guard["Login, limits,<br/>one change at a time"] --> services["Services<br/>import, review, bills, check-in …"]
    services --> reader["LedgerReader<br/>who may see what"]
    services --> writer["Import and<br/>LedgerWriter"]
  end
  services --> core["core<br/>plain functions,<br/>no clock, no database"]
  reader --> db[("PostgreSQL")]
  writer --> db
  db --> backup["Daily backup<br/>encrypted"]
```

| Folder | What is in it |
|---|---|
| `packages/core` | Reading bank files, recognising shops, transfers, regular bills, trends, forecast. Nothing here knows what day it is |
| `apps/api` | Logins, who may see what, storing. NestJS, Prisma, PostgreSQL |
| `apps/web` | The page. React, TanStack Router and Query, Tailwind |
| `server` | The package for a server: Docker Compose, Caddy, backups, one command for everything |
| `scripts` | Start, demo, tests, and the checks that put a real server together |

On your own computer there are two ways. `docker compose up` starts the same images with Caddy, but without https and only for this computer. `pnpm start` needs no Docker: one small Node server delivers the page and passes `/api` on.

## Three hard problems

### 1. Sharing totals without giving away what is hidden

Each person can hide a purchase, or show only its total. Leaving out the row is the easy part. The hard part is everything that gives it away indirectly:

- **The card bill.** The bill, minus the purchases one can see, is the hidden sum. So the partner does not see the bill of a private card, on whatever account it was paid. One case stays open: until the file of the card is imported, the app cannot know, and a bill on the joint account shows.
- **The transfer.** A transfer has two halves. If one were hidden, the other would point at it. So only shared rows are matched, and a transfer cannot be hidden.
- **The monthly private total.** For purchases marked "total only". It appears when both have finished the month. Before that, watching it change would show each hidden purchase as it arrives.
- **Learned rules.** "Migros, CHF 360 to 540" is a rule that gives a purchase away. A rule from a hidden row stays with its author. If it sorted a row that both see, that looks like a choice made by hand.
- **Errors.** Something that belongs to the partner answers 404, exactly like something that does not exist.

All of it sits in one class, [`LedgerReader`](../apps/api/src/ledger/ledger.reader.ts). A lint rule stops other code from reading bookings through Prisma. The few places that need to are named, and raw SQL is for the eye of whoever reads the change. The tests log in as one partner and look for the other's hidden rows in every answer. See [decision 2](decisions/02-one-gate-for-reading.md).

### 2. The same file twice, and no booking twice

People download overlapping files. Banks repeat references, or give none. The same booking looks different in CSV and in camt.053. And two identical coffees on one day are both real.

- The import counts instead of looking up: what the file has more of than the database is new.
- A bank reference counts only together with its day and amount, because standing orders repeat it every month.
- The key that recognises a booking comes from a frozen copy of the code, so that better names for shops never bring old bookings back.
- The preview is the real import, rolled back. It cannot promise something else than what happens.
- Changes in one household wait for each other, so two people importing the same file at once is no special case.

See [`dedupe.ts`](../packages/core/src/dedupe.ts) and decisions [3](decisions/03-the-preview-is-the-import.md), [4](decisions/04-a-frozen-key-for-bookings.md) and [5](decisions/05-one-change-at-a-time.md).

### 3. A login that survives a stolen password

On a server, the password is only the first half. The second is a code from the phone, and it is required.

- **Somebody has the password:** they still need the phone. The owner gets a mail, if a mail server is set up, and there are few tries at the code.
- **Somebody has the mailbox:** a new password does not open the app either, and gives no new tries at the code beyond one round a day.
- **Somebody found an open screen:** a new password needs the old one and the phone. Five wrong passwords end that session.
- **Somebody copied the cookie:** another browser or system is reported by mail. One click ends the login, because it is a row in the database.
- **Somebody only wants to annoy:** wrong tries slow down their own network, not the browser that the owner uses every day.

See decisions [6](decisions/06-sessions-in-the-database.md) and [7](decisions/07-slow-down-instead-of-locking-out.md), and the [threat model](threat-model.md) for what this does **not** stop.

## How it is tested

| Tests | What they are for |
|---|---|
| Core, with Vitest | Every rule about money, without a database |
| Api, with a real PostgreSQL | Privacy, logins, imports, two people at once. The list of routes comes from the router: a new one that changes something fails the tests until somebody writes down who may use it |
| Browser, with Playwright | Whole evenings on a phone and on a desktop, five languages, sizes from 360 to 1440 pixels, and automatic checks for accessibility |
| `pnpm check:server`, with Docker | Puts real servers together: certificate, backup and restore, an update from an older version, new secrets, what to do after a break-in, and the demo |

`pnpm coverage` shows which lines the first two kinds reach: on 27 December 2026, 97 % in the core and 93 % in the api.
