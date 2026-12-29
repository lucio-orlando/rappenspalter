# Commands

Every command there is, by where you run it. Start in the folder of the app.

## With Docker, on your computer

| Command | What it does |
|---|---|
| `docker compose up -d` | Starts your household, builds it if needed, and brings the database up to date. Also after `git pull`. |
| `docker compose stop` | Stops it. Everything stays. |
| `docker compose logs api` | What the api has written down |
| `docker compose run --rm -T backup > my-household.dump` | A backup in one file, not encrypted |
| `docker compose run --rm -T restore < my-household.dump` | Puts a backup in place. Then `docker compose up -d`. |
| `docker compose exec api reset-password you@example.ch` | A link for a new password |
| `docker compose down -v` | **Deletes everything, for good.** Without `-v` the data stays. |

For the demo, put `-f compose.demo.yaml` behind `docker compose`.

## With Node.js

### Use it

| Command | What it does |
|---|---|
| `pnpm start` | Builds and starts your own household, http://rappenspalter.localhost:4700 |
| `pnpm demo` | Builds and starts the demo with Lea and Marco, http://rappenspalter.localhost:4710 |
| `pnpm demo:reset` | The same, from the beginning |
| `pnpm reset-password you@example.ch` | A link for a new password, while the app runs |
| `pnpm move-out` | Your household in one file, `my-household.dump`, to take it to Docker or a server. Needs Docker. |
| `pnpm db:stop` | Stops the database |
| `pnpm clean` | Deletes demo and test data. Your household stays. |
| `pnpm clean --everything` | **Deletes everything, your household too** |

### Work on it

| Command | What it does |
|---|---|
| `pnpm build` | Builds core, api and page |
| `pnpm check` | Types, lint, docs and all tests, then one summary. Before every commit that matters. |
| `pnpm check:server` | Puts real servers together with Docker and tests them |
| `pnpm coverage` | Which lines the tests of core and api reach |
| `pnpm screens` | Takes pictures of every screen |
| `pnpm site` | Builds this documentation and shows it on http://127.0.0.1:4740 |

How to run a single test stands in [Tests](testing.md#one-test-only).

## On a server

`./server/rappen` without anything behind it lists them all.

### Every day

| Command | What it does |
|---|---|
| `./server/rappen setup money.example.ch` | Makes the settings, once |
| `./server/rappen check` | Says what is missing. `NO` cannot work, `LOOK` is worth a thought. Changes nothing. |
| `./server/rappen start` | Starts everything. If the database will change, it makes a backup first. |
| `./server/rappen update` | Makes a backup, then puts the version in this folder in place. After `git pull`. |
| `./server/rappen stop` | Stops everything. Nothing is deleted. |
| `./server/rappen status` | Which containers run |
| `./server/rappen logs api` | The last 200 lines, of one container or of all |
| `./server/rappen test-mail you@example.ch` | Sends one mail, or says why it cannot |

`start` and `update` take `--without-backup`, for the day when no backup can be made and there is no other way.

### Backups

| Command | What it does |
|---|---|
| `./server/rappen backup` | Makes one now. One is made every day anyway. |
| `./server/rappen restore FILE KEY` | Puts one in place, and keeps what was there before. A `.dump` from your computer needs no key. |
| `./server/rappen forget-before` | Deletes what a restore has kept |

### People

| Command | What it does |
|---|---|
| `./server/rappen reset-link EMAIL` | A link for a new password, when there is no mail |
| `./server/rappen remove-second-step EMAIL` | When the phone and the recovery codes are gone |
| `./server/rappen events EMAIL` | What happened to a login in the last 90 days |
| `./server/rappen empty-place EMAIL` | When a stranger has joined in place of your partner. Asks first. |

### New secrets

| Command | What it does |
|---|---|
| `./server/rappen new-secret` | Replaces `SESSION_SECRET`. Nobody is logged out. |
| `./server/rappen forget-old-secret` | The end of that change, about two weeks later. Asks first. |
| `./server/rappen new-db-passwords` | Replaces all passwords of the database |
| `./server/rappen new-backup-key` | From now on, another key opens the backups |
| `./server/rappen after-break-in` | Nothing old opens anything any more. Asks first. Read [After a break-in](../server.md#after-a-break-in) before. |

## For a public demo

| Command | What it does |
|---|---|
| `./server/demo/run start demo.example.ch` | Makes the settings the first time, builds and starts it. Later without the name. |
| `./server/demo/run settings demo.example.ch` | Only makes the settings, for a server with another proxy |
| `./server/demo/run stop` | Stops it |
| `./server/demo/run logs` | What it has written down |
| `./server/demo/run delete` | Deletes the demo with its database and settings |
