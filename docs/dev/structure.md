# How the code is laid out

One repository with three packages. They depend on each other in one direction only: the page and the api use the core, and the core uses nothing.

| Folder | What is in it |
|---|---|
| `packages/core` | All thinking about money, as plain functions |
| `apps/api` | Logins, rights, storing. NestJS, Prisma, PostgreSQL |
| `apps/web` | The page. React, TanStack Router and Query, Tailwind |
| `server` | The package for a server, and the parts for Docker on your computer |
| `scripts` | Start, demo, tests and checks, in plain JavaScript |
| `site` | This documentation: its look, and the small program that builds it |
| `docs` | The texts of this documentation |

## The core

Functions that get everything they need and give back an answer. They know no clock, no database and no network, and [the linter makes sure of it](../decisions/09-the-core-knows-no-clock.md). Whoever needs "today" passes it in.

| Files in `packages/core/src` | What they do |
|---|---|
| `camt.ts`, `csv.ts`, `parsed.ts` | Read bank files |
| `dedupe.ts`, `booking-key.ts` | Recognise a booking that is already there. `booking-key.ts` is frozen and [never changes](../decisions/04-a-frozen-key-for-bookings.md). |
| `recognise/` | From the text of a booking to the shop and its category. The shops stand in `recognise/catalogue/`. |
| `merchant.ts`, `categorise.ts`, `categories.ts` | Names of shops, which category wins, the tree of categories |
| `transfers.ts`, `doubles.ts` | Own transfers and card bills, things charged twice |
| `recurring.ts`, `contracts.ts`, `reserve.ts` | Regular bills, when to cancel, what to put aside |
| `overview.ts`, `trends.ts`, `year.ts`, `usual.ts` | What a month, a trend or a year says |
| `forecast.ts`, `simulate.ts`, `goals.ts`, `limits.ts` | Looking ahead |
| `ratings.ts`, `savings.ts`, `suggestions.ts` | The check-in, and what to try next |
| `shared-costs.ts` | Who owes whom |
| `language.ts`, `category-names.ts`, `category-search.ts` | Names in five languages |
| `money.ts`, `dates.ts`, `iban.ts`, `random.ts` | The basics. Money is a whole number of Rappen, a date is a plain `YYYY-MM-DD`. |
| `dto.ts` | The contract between api and page. Data and reasons only, never a sentence. |

## The api

One folder for each area, each with a controller that checks what comes in and a service that does the work.

| Folder in `apps/api/src` | What it does |
|---|---|
| `common` | Settings, errors, the clock, the database, and what every route goes through |
| `auth` | Logins, sessions, the second step, waiting times, new passwords |
| `setup` | The first household, and inviting the partner |
| `ledger` | Bookings. `ledger.reader.ts` decides who sees what, `ledger.writer.ts` changes them. |
| `imports`, `review` | Files coming in, and what still needs an answer |
| `household`, `tags` | Accounts, categories, rules, tags |
| `overview`, `checkins` | The month, the year, trends, the check-in |
| `bills`, `savings`, `goals`, `forecast`, `simulator`, `shared-costs` | Planning |
| `mail` | Sending, and the texts in five languages |
| `demo` | Lea and Marco, and the public demo |

### The way of a request

1. **Known name?** `app.ts` answers only under its own address. Otherwise another website could point its name at this computer.
2. **Login.** `AuthGuard` runs before every route. A route is open to strangers only if it says `@Public()`. A change also needs the header `x-rappen: 1`, which another website cannot send.
3. **Yours to see?** Routes with an id carry `@UseGuards(Exists('…'))`. What is missing and what is not yours both answer 404.
4. **What came in.** A `ZodPipe` checks the body and the query. Nothing unchecked reaches a service.
5. **One at a time.** `OneAtATime` lets changes in the same household wait for each other. Reading never waits. See [decision 5](../decisions/05-one-change-at-a-time.md).
6. **The service** reads bookings through `LedgerReader`, lets the core think, and writes.
7. **If something fails,** `ErrorFilter` answers with a code from [the list](api.md#errors). The log gets the route and the kind of error, never what somebody bought.

## The page

| Folder in `apps/web/src` | What it does |
|---|---|
| `screens` | One file or folder for each screen |
| `ui` | What screens are made of: buttons, dialogs, graphs, the category picker |
| `lib` | Talking to the api, the session, language and theme |
| `strings` | Every word, one file for each language |
| `router.tsx` | Which address shows which screen |
| `tokens.css` | Colours, sizes and the font. Components use these names and nothing else. |

- **The server owns the data.** TanStack Query holds the answers. There is no other store.
- **Changes go through `useAction`.** It asks for the numbers again, says what happened, and offers the way back.
- **The filter lives in the address,** so a list can be bookmarked and the back button works.
- **No word stands in a component.** It comes from `strings`.

## The server package

| File in `server` | What it does |
|---|---|
| `rappen` | One shell script for everything on a server |
| `Dockerfile` | All images. Each names its base by its exact content. |
| `compose.yaml` | The containers, their rights and networks |
| `compose.behind-proxy.yaml`, `compose.ready.yaml` | What changes behind another proxy, and with ready-made images |
| `Caddyfile`, `app.caddy` | Certificate, headers, and the way to the api |
| `db/roles.sql` | Who may do what in the database |
| `backup.sh` | Makes, checks, encrypts and tidies up backups |
| `demo/` | The public demo, an installation of its own |
| `local/` | What `docker compose up` on your computer needs besides |
