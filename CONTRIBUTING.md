# Contributing

This is a private project that is open to read. Bug reports and small fixes are welcome. For something larger, please open an issue first, so that nobody works for nothing. For a security problem, see [SECURITY.md](SECURITY.md).

## Start

You need a Mac or Linux and Node.js 22.12 or newer. Docker is only needed for `pnpm check:server`.

```
npm install -g pnpm
pnpm install
pnpm demo
```

The database comes along. With `RAPPEN_DB=local` in front of the first command it does not use Docker.

## Before you send something

- `pnpm check` passes: types, lint, and all tests. If you touched `server/`, also `pnpm check:server`.
- A bug fix begins with a test that fails without it.
- **Never use real bank data**, not in a test, a screenshot or an issue. Shorten nothing real, invent it.
- New texts exist in all five languages: English, German, Italian, Spanish, French. Short, plain words. German with "ss".
- A new package needs a reason.
- Commits look like `fix(import): keep the second coffee`, one short phrase.

## Rules the code relies on

- Bookings are read through `LedgerReader` only. Lint checks it for Prisma, not for raw SQL.
- `packages/core` knows no clock, no database and no network. Lint refuses `Date`, `process`, `fetch` and `Math.random` there.
- `packages/core/src/booking-key.ts` never changes, see [why](docs/decisions/04-a-frozen-key-for-bookings.md).
- A migration that has run is never edited.
- What somebody may not see answers 404, never 403.
- No text of a booking in a log.

[How to add something](docs/dev/recipes.md) shows the way through the code for the most common changes, and [Tests and checks](docs/dev/testing.md) how to run a single one. A new setting, command, route or table also belongs in `docs/dev`, and the checks ask for it.

The [architecture](docs/architecture.md) and the [decisions](docs/decisions/README.md) explain the rest.
