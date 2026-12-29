# Tests and checks

The app counts other people's money, so nearly everything has a test. A bug fix begins with a test that fails.

| What | How many | Needs |
|---|---|---|
| Core, `packages/core/test` | More than 1,200 | Nothing |
| Api, `apps/api/test` | More than 460 | A real PostgreSQL, started by itself |
| Browser, `apps/web/e2e` | More than 180 | Chromium |
| Server package, `scripts/check-*.mjs` | About 60 steps | Docker |

## Everything

```
RAPPEN_DB=local pnpm check
```

Types, lint, docs, core, api and browser, one after the other. It stops at the first part that fails. The first time, the browser is missing:

```
cd apps/web
pnpm exec playwright install chromium
```

If you touched `server/`, a Compose file or a script for it, also run this with Docker running:

```
pnpm check:server
```

## One test only

Build once before, and after every change in the core or api that the tests should see: `pnpm build`.

```
cd packages/core
pnpm test recognise
```
```
cd apps/api
RAPPEN_DB=local pnpm test privacy
```
```
cd apps/web
RAPPEN_DB=local pnpm test e2e/3-review.spec.ts
```

The word at the end is a part of the file name. Add `-t "a coffee"` in core and api, or `-g "a coffee"` in the browser, to pick tests by their name.

Two runs of the api tests at the same time need two databases: `RAPPEN_TEST_DB=other_test`.

## What helps you write one

- **Today is 10 December 2026,** in every test. `APP_TODAY` pins it, so nothing breaks on New Year's Eve.
- **`startWorld()`** in `apps/api/test/world.ts` starts a real api with Lea and Marco. `emptyHousehold(world)` gives two people without bookings, and functions to import some.
- **`world.as('marco@example.com')`** looks at the same thing as the partner. For everything about privacy, test both.
- **`apps/web/e2e/people.ts`** opens a page as `lea` or `marco`. An error or warning in the browser console fails the test by itself.
- **Only invented data.** Never a real booking, also not a shortened one.

## Tests that watch over the others

These fail when something new was forgotten:

- **A new route that changes something** needs a case that tries it as the partner, or a written reason. The list comes from the router, see `apps/api/test/routes.ts`.
- **A new text** has to exist in all five languages, or it does not compile.
- **A new setting, command, route or table** has to stand in this documentation, see `scripts/check-docs.mjs`.
- **Reading bookings past `LedgerReader`,** or a clock in the core, fails the linter.

## On GitHub

| Workflow | When | What |
|---|---|---|
| Check | Every push to `main`, every pull request, every Monday | `pnpm check`, `pnpm check:server`, and known holes in packages |
| CodeQL | The same | Looks for weak spots in the code |
| Docs | Every push to `main` | Builds and publishes this documentation |

After a green check of `main`, the images for servers are built for two kinds of processors and published under the id of the commit. See [Ready-made images](../server-care.md#ready-made-images). Nothing else publishes anything, and there are no secrets in the repository.

Newer packages come as pull requests from Dependabot once a week. pnpm refuses a package that is younger than a day, because bad ones are mostly found on the first.
