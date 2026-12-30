# Changelog

What changes for somebody who uses the app. Versions follow [Semantic Versioning](https://semver.org).

## Unreleased

### On your own computer
- `docker compose up -d` starts everything, with nothing but Docker. `docker compose -f compose.demo.yaml up -d` does the same with the demo.
- After deleting the folder, a new copy finds the database in Docker again, instead of stopping with "password authentication failed".

### For a server
- The way there begins with `git clone`, and a new version comes with `git pull` and `./server/rappen update`
- Ready-made images for every version that went through all checks, so that a small server has nothing to build. A server from before goes on building until you choose otherwise.
- `./server/rappen check` says what is missing before the start, and `./server/rappen test-mail` tries the mail settings

### Documentation
- A website with everything in one place, in three parts: use it, run a server, develop
- A search that knows every setting, command and route, and understands questions like "how do I reset my password"
- `pnpm check` compares it with the code, so it cannot quietly grow old

### Fixed
- `pnpm demo` lets you in with one click as Lea or Marco again
- The first start with a database in Docker no longer fails on a slow computer
- After a larger import the app could be slow for about a minute
- Escape closes a window also after the server refused something
- The page no longer jumps when the font comes late

## 1.0.0

The first version meant for others to read and run.

### For the household
- Import of camt.053 and CSV files, with a preview and an undo
- Review of new bookings, shops that sort themselves, categories with subcategories, tags
- Month, trends, year in review, forecast, savings goals, limits
- Regular bills, contracts with their notice, letters to cancel, charges that came twice
- "Between you": who paid what for both
- A monthly check-in for two, and experiments that show what a change was worth
- Purchases that stay private
- English, German, Italian, Spanish, French

### For a server
- A package with https, daily encrypted backups, restore, and commands for new secrets and after a break-in
- A code from the phone as a required second step, a new password by mail, and a page with every open login
- A public demo in which every visitor gets a household of their own
