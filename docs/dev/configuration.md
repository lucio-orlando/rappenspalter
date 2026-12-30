# Configuration

Everything you can set, where it belongs, and what happens if you leave it out. The check `pnpm check` compares this page with the code, so a setting that is missing here fails the tests.

**You need none of this to try the app.** Every way to start it has sensible defaults.

| How you run it | Where settings go |
|---|---|
| `docker compose up -d` | In front of the command, or in a file `.env` at the top of the folder |
| `pnpm start`, `pnpm demo` | In front of the command |
| `./server/rappen start` | `server/.env`, written by `./server/rappen setup` |
| `./server/demo/run start` | `server/demo/.env`, written by the first start |

After a change, run the same start command again. All files called `.env` stay out of Git.

## With Docker on your computer

```
RAPPEN_PORT=4721 docker compose up -d
```

| Setting | Default | What it does |
|---|---|---|
| `RAPPEN_PORT` | `4720` | The port of your own household. It only listens on this computer. |
| `RAPPEN_DEMO_PORT` | `4730` | The port of the demo, with `-f compose.demo.yaml` |
| `TZ` | `Europe/Zurich` | The time zone. It decides when a new day begins. |

There is no password to choose. A small first container makes two random secrets, one for the database and one for sessions, and keeps them in a volume next to the database.

## With Node.js on your computer

```
RAPPEN_DB=local pnpm demo
```

| Setting | Default | What it does |
|---|---|---|
| `RAPPEN_WEB_PORT` | `4700` for `pnpm start`, `4710` for `pnpm demo` | The port of the page. If it is taken, the next free one is used and shown. |
| `RAPPEN_API_PORT` | One more than the default port of the page | The port of the api |
| `RAPPEN_DB` | What was used before, otherwise Docker if it answers | `docker` or `local`. With `local`, PostgreSQL runs from `node_modules`, without Docker. |
| `RAPPEN_DB_PORT` | `4712` | The port of the database, or the next free one |
| `ALLOWED_HOSTS` | Empty | More names, separated by commas, under which the api answers. For talking to it directly. |

**`docker` and `local` are two separate databases.** If your data is in one, the other starts empty.

## On a server

`./server/rappen setup money.example.ch` writes `server/.env` with new random secrets. Three things are for you to fill in or decide: mail, the proxy, and how long backups stay. [The guide for a server](../server.md) goes through it step by step.

| Setting | Default | What it does |
|---|---|---|
| `PUBLIC_URL` | From `setup` | The address, `https://` and the name, nothing behind it. Turns the server mode on. |
| `SETUP_CODE` | Random | Asked once, when the household is set up. At least 12 characters. |
| `SMTP_URL` | Empty | The mail server, `smtps://name:password@mail.example.ch:465` or `smtp://…:587`. Special characters in name and password are written `%40` and so on. |
| `MAIL_FROM` | Empty | The sender, `Rappenspalter <rappenspalter@example.ch>`. Mail needs both. |
| `BEHIND_PROXY` | `no` | `yes` when nginx, Traefik or Caddy already does https on this server |
| `APP_PORT` | `8080` | Where the app then listens, on `127.0.0.1` only |
| `KEEP_DAYS` | `30` | So many days a backup stays. The newest 14 always stay, however old they are. |
| `IMAGES` | `ghcr.io/lucio-orlando/rappenspalter` | Where ready-made images come from. Empty: always build on the server. |

Not in the file, but you can add them:

| Setting | Default | What it does |
|---|---|---|
| `HTTP_PORT` | `80` | The port for http, which leads to https |
| `HTTPS_PORT` | `443` | The port for https. With another one, `PUBLIC_URL` has to name it too. |
| `IPV6` | `true` | `false` if Docker cannot do IPv6 on this server |
| `PROJECT` | `rappenspalter-server` | The name Docker gives to containers and volumes. **Another name means another, empty database.** |

Made for this server. Never change them by hand, because the database and the phones would stop fitting. There is a [command](commands.md#new-secrets) for each:

| Setting | What it is | Command |
|---|---|---|
| `SESSION_SECRET` | Seals sessions, recovery codes and the keys of the phones | `new-secret` |
| `SESSION_SECRET_PREVIOUS` | The one from before, during a planned change | `forget-old-secret` empties it |
| `DB_OWNER_PASSWORD` | The start account of the database, used only by `./server/rappen` | `new-db-passwords` |
| `DB_MIGRATE_PASSWORD` | May change the tables | `new-db-passwords` |
| `DB_APP_PASSWORD` | May read and change rows, used by the app | `new-db-passwords` |
| `DB_BACKUP_PASSWORD` | May only read, used by the backups | `new-db-passwords` |
| `BACKUP_TO` | The public half of the backup key. The secret half does not belong on the server. | `new-backup-key` |
| `OWNER` | Which user and group the backup files belong to | |

## A demo for everybody

`server/demo/.env` has a `PROJECT`, `HTTP_PORT`, `HTTPS_PORT`, `IPV6`, `BEHIND_PROXY`, `SESSION_SECRET` and database passwords of its own, with the same meaning. Two things differ: `APP_PORT` is `8081`, and instead of `PUBLIC_URL` there is this one:

| Setting | Default | What it does |
|---|---|---|
| `DEMO_URL` | From the first start | The address of the demo. Every visitor gets an invented household of their own, for a day. |

See [A demo for everybody](../demo.md).

## The api on its own

The start commands above set all of this. You need it only if you start `apps/api/dist/main.js` yourself, or pack the app differently.

| Setting | Default | What it does |
|---|---|---|
| `DATABASE_URL` | None, required | `postgresql://name:password@host:port/database` |
| `PORT` | `4711` | The port it listens on |
| `LISTEN` | `127.0.0.1` | The address it listens on. `0.0.0.0` inside a container. |
| `DEMO_MODE` | Off | `true` lets everybody log in as an invented person, without a password |
| `COOKIE_NAME` | `rappen_session` | Browsers share cookies between ports. Two installations on one computer need two names. |
| `APP_TODAY` | The real day | Pins the date, `2026-12-10`. For tests and screenshots only. |

### Three modes

| Mode | Turned on by | What is different |
|---|---|---|
| Your computer | Neither address is set | Plain http, passwords from 10 characters, the phone as second step is optional |
| Server | `PUBLIC_URL` | https only, passwords from 12 characters, the second step is required, setup needs the code |
| Public demo | `DEMO_URL` and `DEMO_MODE=true` | https only, a household for every visitor, smaller files, no setup and no mail |

### When it refuses to start

Unsafe settings stop the api at the start. The log names the setting, never its value:

- `SESSION_SECRET` is shorter than 32 characters. On a server also if it does not look random.
- `PUBLIC_URL` or `DEMO_URL` is not https, or has something behind the name
- `PUBLIC_URL` together with `DEMO_MODE` or `DEMO_URL`: a demo and a real household never share an installation
- `SETUP_CODE` is shorter than 12 characters on a server
- `SMTP_URL` is set, but does not begin with `smtp://` or `smtps://`, or `MAIL_FROM` is no address
- `SESSION_SECRET_PREVIOUS` is weak, or the same as the current one

## In the app itself

Everything about money and people is set in the app, not in a file. Both people see the same household. Only what is marked "own" differs between them.

| What | Where |
|---|---|
| Categories and subcategories: add, rename, hide | Household |
| Monthly limits for flexible categories | Month |
| What the app has learned about shops | Household |
| Accounts to import | Household |
| How the two share costs: half each, or by salary | Spending, Shared costs |
| Salary and a usual month, for the forecast | Ahead |
| Savings goals | Ahead, Goals |
| What the partner sees of a purchase: everything, the total only, or nothing | Import, Review, and each purchase (own) |
| Language: English, German, Italian, Spanish, French | Household (own) |
| Light, dark, or like the computer | Household (own, for this browser) |
| Second step, recovery codes, open logins | Security (own) |

## Fixed numbers

These are decided in the code and cannot be set. To change one in your own copy, this is where it stands.

### Logins

| What | Value | Where |
|---|---|---|
| Shortest password on your computer | 10 characters | `PASSWORD_MINIMUM` in `packages/core/src/dto.ts` |
| Shortest password on a server | 12 characters | `PASSWORD_MINIMUM_SERVER` in `packages/core/src/dto.ts` |
| Logged out without activity after | 15 minutes | `IDLE_MINUTES` in `apps/api/src/auth/sessions.ts` |
| Logged out in any case after | 12 hours | `LONGEST_HOURS` in `apps/api/src/auth/sessions.ts` |
| "Stay logged in" lasts | 14 days | `SESSION_DAYS` in `apps/api/src/auth/cookies.ts` |
| Wrong passwords inside the app that end the session | 5 | `MOST_WRONG` in `apps/api/src/auth/password-proof.ts` |
| A link for a new password works for | 30 minutes | `MINUTES` in `apps/api/src/auth/password-reset.service.ts` |
| An invitation for the partner works for | 7 days | `INVITE_DAYS` in `apps/api/src/setup/setup.service.ts` |
| Recovery codes | 10 | `RECOVERY_CODES` in `apps/api/src/auth/second-step.service.ts` |
| What happened to a login is kept for | 90 days | `DAYS` in `apps/api/src/auth/login-log.ts` |
| A mail when no good backup was made for | 26 hours | `LATE_HOURS` in `apps/api/src/common/backup-watch.ts` |

How long somebody waits after wrong tries stands in `apps/api/src/auth/rate-limit.ts`. [Decision 7](../decisions/07-slow-down-instead-of-locking-out.md) says why nobody is locked out.

### Importing

| What | Value | Where |
|---|---|---|
| Largest file | 10 MB | `MAX_FILE_BYTES` in `apps/api/src/imports/import.service.ts` |
| Largest upload, all files together | 40 MB | `MAX_UPLOAD_BYTES` in `apps/api/src/imports/import.controller.ts` |
| Most bookings in one file | 30,000 | `MAX_ROWS` in `apps/api/src/imports/import.service.ts` |
| Largest upload in the public demo | 2 MB | `MAX_DEMO_BYTES` in `apps/api/src/imports/import.controller.ts` |
| Most bookings of one demo household | 5,000 | `MAX_DEMO_ROWS` in `apps/api/src/imports/import.service.ts` |

### Counting and suggesting

| What | Value | Where |
|---|---|---|
| Two halves of a transfer lie at most apart | 5 days | `TRANSFER_WINDOW_DAYS` in `packages/core/src/transfers.ts` |
| "Was this charged twice?" looks within | 3 days | `DOUBLE_WITHIN_DAYS` in `packages/core/src/doubles.ts` |
| and asks from | CHF 20 | `DOUBLE_MINIMUM` in `packages/core/src/doubles.ts` |
| Purchases to rate in a check-in | 10 | `RATING_COUNT` in `packages/core/src/ratings.ts` |
| and only from | CHF 10 | `RATING_MINIMUM_AMOUNT` in `packages/core/src/ratings.ts` |
| A limit is worth a word from | 80 % | `TIGHT_FROM` in `packages/core/src/limits.ts` |
| A regular bill counts as late after | 7 days | `LATE_AFTER_DAYS` in `packages/core/src/recurring.ts` |
| Months that say what is usual, for the forecast | 6 | `USUAL_MONTHS` in `packages/core/src/forecast.ts` |
| A declined suggestion stays away for | 6 months | `DECLINED_FOR_MONTHS` in `packages/core/src/suggestions.ts` |

## For tests

| Setting | Default | What it does |
|---|---|---|
| `RAPPEN_TEST_DB` | `rappenspalter_test` | The database of the api tests. With a name each, two runs do not disturb each other. |
| `RAPPEN_SCREENS_DIR` | `.data/screens` | Where `pnpm screens` puts its pictures |
| `RAPPEN_KEEP` | Off | With any value, a failed `pnpm check:server` shows the whole error instead of the logs |
| `CI` | Set by GitHub | More patience, because those machines are slower. Nothing is checked less. |
