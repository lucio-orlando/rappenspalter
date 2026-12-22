# Decisions

One line each: what, then why. The newest ideas are at the end of each block.

## Stack
- **TypeScript 6, not 7.** typescript-eslint does not support 7 yet, and linting matters more here than compile speed.
- **Playwright pinned to 1.65.2.** It matches a browser build that was already on this machine, so tests need no download.
- **Packages younger than one day are refused** (`minimumReleaseAge`). Cheap protection against a hijacked release.
- **PostgreSQL in Docker Compose, with a fallback.** If Docker does not answer, the same PostgreSQL 18 runs from `node_modules` inside `.data/`. Docker did not answer on the build night, and restarting it would have touched another project.
- **Ports 4710 (web), 4711 (api), 4712 (database).** Rarely used; the next free one is taken if one is busy.
- **`pnpm demo` serves the production build.** It is what a user would get, and it starts faster than a dev server.
- **Stateless signed session cookie with a version number per user.** No session table, and logging out still ends every session.

## Data and logic
- **The import preview is a real import that is rolled back.** The preview can therefore never disagree with the import.
- **A card bill counts as covered generously.** If the card was imported for the billed time, the bill is never counted, because counting twice is worse than counting late.
- **Shops from the built-in list are never matched as transfers.** Otherwise a CHF 50 refund could pair up with a CHF 50 gift.
- **Two payments with varying amounts are not proposed as a bill in flexible categories.** Two visits to Ikea half a year apart are not a contract.
- **Small changes are noise.** "What changed" starts at CHF 40, a category suggestion at CHF 50 above usual.
- **Income has its own category kind**, next to the brief's fixed and flexible, so that salaries need no special case.
- **An excluded month extends the experiment by one month**, so a run always has three real ones.

## Privacy
- **Joint accounts are always shared.** The partner has the same bank statement anyway.
- **Transfers cannot be hidden and only shared rows are matched as transfers.** Otherwise the visible half would give away the hidden one.
- **The partner's own card bills are not shown.** Bill minus visible purchases would reveal the hidden sum.
- **The partner's accounts are not listed** in the household screen, and their imports neither.
- **The private total appears when both have finished rating.** That moment is what "closed" means in the brief.
- **Household numbers come from shared rows plus closed private totals.** Both people always see the same number.

## Check-in and savings
- **The "Still worth it?" question sits with the subscriptions.** The check-in only picks flexible purchases, and the suggestion "both rate no" needs an answer from somewhere.
- **A declined idea is stored as a declined experiment.** One table less.
- **One goal per month for both.** Whoever writes last replaces the earlier one.
- **Answers are final after "Finish rating".** Otherwise someone could change them after seeing the other side.
- **In the demo, Marco has already rated November,** so one login can reach the results.

## Design
- **The idea: squared paper from Swiss school notebooks.** Charts are squares filled in by hand, one square is a round amount, and the review fills one square per row.
- **Familjen Grotesk for everything.** Characterful, open, self-hosted, and with tabular figures.
- **Text navigation without icons.** Five words are quicker to read than five symbols.
- **On a phone, Import and Household sit at the top.** They are used once a month; the thumb zone belongs to the five main screens.
- **"Not a bill" hides behind one switch per list.** Ten small links would shout louder than the bills.
