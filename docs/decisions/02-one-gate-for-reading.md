# 2. One class decides who sees which booking

## The problem

Two people share totals, but each can hide a purchase, for example a present. The partner must not see it, and must not be able to work it out either: not from a count, a sum, a search or a shop name.

## The decision

Every read of a booking for the screen goes through [`LedgerReader`](../../apps/api/src/ledger/ledger.reader.ts). Whatever it gives back for the screen depends on the person who asks. A lint rule fails the check when other code reads these tables through Prisma. The few files that need to are listed there by name. Raw SQL gets past the rule, so there is little of it.

## What else was possible

- **A check in every endpoint.** One forgotten check is a leak, and nobody notices.
- **Row-level security in PostgreSQL.** A real second wall. It needs a transaction for every request, and the rule in SQL as well as in TypeScript. There is [a plan](../plan-second-wall.md), and it has not been built.

## The price

Today a mistake inside this one class is a leak, with nothing behind it. The class is tested with that in mind, but it stays a single wall.
