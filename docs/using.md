# Using it

For your own computer. For a server see [server.md](server.md).

## The first start

There are two ways, and each has its own data. Choose one and stay with it:

| | With Docker | With Node.js |
|---|---|---|
| Start | `docker compose up -d` | `pnpm install`, then `pnpm start` |
| Open | http://rappenspalter.localhost:4720 | http://rappenspalter.localhost:4700 |
| Stop | `docker compose stop` | Ctrl+C |
| After a restart of the computer | starts together with Docker | start it again |

Docker Compose has to be 2.24 or newer. The way with Docker is tested on Mac and Linux. It should also work on Windows, but nobody has tried it yet.

The first time, the app leads you through the setup, step by step:

1. **You:** name, email, and a password
2. **Partner:** their name. They join later with a code and choose their own password.
3. **Accounts:** which ones you want to import, and whose they are
4. **Settings:** what your partner can see, light or dark
5. **First file:** where to find it in your e-banking, and the import itself
6. **Salary:** what you earn and what a usual month costs, for the forecast
7. **Ready:** the code for your partner, and how a month works

Everything but the first two can wait, and the setup goes on where you left it. You can open it again under Household.

With `pnpm start`, the next free address is shown if this one is taken. With Docker you choose another one yourself: `RAPPEN_PORT=4721 docker compose up -d`.

## What it does

- **Month:** what you kept, where it went, and what changed.
- **Import and Review:** files from the bank, most shops sorted by themselves, the rest asked once per shop. A single row can get another category, and rows can get tags.
- **Check-in:** what was worth it, and one goal for next month.
- **Trends** (under Spending): what came in and went out over 6, 12 or 24 months, each category with what changed, down to subcategories and shops. Point at any graph, or tap it, for the numbers of a month.
- **Tags** (under Spending): what a holiday cost in all, across categories, also tagged afterwards.
- **Limits** (on Month): a monthly amount for flexible costs, mentioned only when it gets tight.
- **Goals** (under Ahead): what to put aside each month for something, and whether the forecast has room for it.
- **Between you** (under Spending): who paid what for both, half each or by salary, and who owes whom.
- **Year in review** (from Month): what you kept, what changed, and what was worth it.
- **Savings and Bills:** ideas to try for three months, and what to put aside for yearly bills.
- **Forecast and What if** (under Ahead): the next 12 months, and what a change would do to them.

## A new version

1. Make a backup (see below).
2. Get the new files with `git pull`.
3. With Docker: `docker compose up -d`. With Node.js: stop the app with Ctrl+C, then `pnpm install` and `pnpm start`.

Your data stays. The start builds the app and brings the database up to date by itself.

## With Docker: backup, moving, a forgotten password

A backup is one file. It is not encrypted, so keep it in a safe place:

```
docker compose run --rm -T backup > my-household.dump
```

Put one in place. What was there before is kept inside the database as `before_restore`, until the next time:

```
docker compose run --rm -T restore < my-household.dump
```
```
docker compose up -d
```

In Windows PowerShell these two do not work, because it changes files that go through `>` and `<`. Use the Command Prompt or WSL there.

**From `pnpm start` to Docker:** `pnpm move-out` writes the same kind of file. Start the app with Docker once, then put the file in place as above. **To a server:** take the file along, see [server.md](server.md). Whoever had set up a phone does it again after a move.

**A forgotten password:** `docker compose exec api reset-password you@example.ch` prints a link for a new one.

**Delete everything, for good:** `docker compose down -v`. Without `-v` your data stays.

The app knows many more shops now. For bookings from before, open Review or Categories once: if a line says that rows can go to a better place, choose "See where" and then "Sort them". What you chose or taught yourselves stays, and there is an Undo.

## Good to know

- **English, German, Italian, Spanish or French:** each person picks a language under Household, and it follows the account. What you write yourselves (your own categories, goals, account names) stays as you wrote it.
- **Categories are yours to change,** under Household. There are 29 with 182 subcategories from the start, such as Travel: Hotel, in five languages. Add your own, rename them, or hide what you never need. Money for an ETF or pillar 3a goes to "Invested": it is not spent, so it stays part of what you kept.
- **Without activity you are logged out after 15 minutes.** "Stay logged in" on the login page keeps you in for 14 days. Only use it if nobody else uses the computer.
- **Use your own account on the computer.** The database has its own random password, but whoever can open your files can read `.data/`, and with it everything in the app, hidden rows too.
- **The address is `rappenspalter.localhost`,** so that other apps on this computer never get your login. `localhost` leads there. Should an older Safari not find it, use Chrome, Edge or Firefox.
- **A forgotten password with `pnpm start`:** `pnpm reset-password you@example.ch` on this computer prints a link for a new one, while the app runs. A server sends the link by mail.
- **Login and security** (in the menu) shows where you are logged in and what happened. There you can also add your phone as a second key. On a server that is required.
- **After the update of 24 December everybody logs in once more,** and a code for your partner that was not used yet has to be made again.
- **Your data is in `.data/` in this folder** (or in Docker, if you use the way with Docker, or if Docker was running at the first `pnpm start`). It is not encrypted, so use an encrypted disk.
- **If you delete this folder,** a database in Docker stays, and a new copy of the app finds it again. What was in `.data/` is gone.
- **Backup without Docker:** stop the app, run `pnpm db:stop`, and copy the whole folder `.data`. The database does not open without the file `db-password` in it.
- **Both ways are meant for one computer.** For the internet there is a package of its own: [server.md](server.md).

## Commands with Node.js

| Command | What it does |
|---|---|
| `pnpm start` | Your own household |
| `pnpm demo`, `pnpm demo:reset` | The demo, and the demo from the beginning |
| `pnpm reset-password EMAIL` | A link for a new password |
| `pnpm move-out` | Your household in one file, to take it to a server |
| `pnpm db:stop` | Stops the database |
| `pnpm clean` | Deletes demo and test data. Your household stays. |
| `pnpm clean --everything` | Deletes everything, your household too |
| `pnpm check` | All tests |
| `pnpm check:server` | Puts the server package together with Docker and tests it |
