# Rappenspalter

Ten minutes a month, and you know what to change. A private web app for two people who share a household: import your bank files, sort what is new, and agree on one thing to change.

It runs on your own computer, or [on your own server](docs/server.md). There is no bank connection, no account anywhere, and nothing is sent out. Only a server sends mail, about your login and never about money.

## Install

You need [Node.js](https://nodejs.org) 22.12 or newer. The database comes along by itself.

```
corepack enable pnpm
pnpm install
pnpm start
```

Then open http://rappenspalter.localhost:4700. The first time, it leads you through the setup, step by step:

1. **You:** name, email, and a password
2. **Partner:** their name. They join later with a code and choose their own password.
3. **Accounts:** which ones you want to import, and whose they are
4. **Settings:** what your partner can see, light or dark
5. **First file:** where to find it in your e-banking, and the import itself
6. **Salary:** what you earn and what a usual month costs, for the forecast
7. **Ready:** the code for your partner, and how a month works

Everything but the first two can wait, and the setup goes on where you left it. You can open it again under Household.

Stop with Ctrl+C, start again with `pnpm start`. If the address is taken, the next free one is shown.

## A new version

1. Stop the app with Ctrl+C, and make a backup (see below).
2. Get the new files into this folder, then run `pnpm install` and `pnpm start`.

Your data stays. `pnpm start` builds the app and brings the database up to date by itself.

The app knows many more shops now. For bookings from before, open Review or Categories once: if a line says that rows can go to a better place, choose "See where" and then "Sort them". What you chose or taught yourselves stays, and there is an Undo.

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

## Just looking around

`pnpm demo` opens a second, separate copy with two invented people and 14 months of invented money.

## Good to know

- **English, German, Italian, Spanish or French:** each person picks a language under Household, and it follows the account. What you write yourselves (your own categories, goals, account names) stays as you wrote it.
- **Categories are yours to change,** under Household. There are 29 with 182 subcategories from the start, such as Travel: Hotel, in five languages. Add your own, rename them, or hide what you never need. Money for an ETF or pillar 3a goes to "Invested": it is not spent, so it stays part of what you kept.
- **Without activity you are logged out after 15 minutes.** "Stay logged in" on the login page keeps you in for 14 days. Only use it if nobody else uses the computer.
- **Use your own account on the computer.** The database has its own random password, but whoever can open your files can read `.data/`, and with it everything in the app, hidden rows too.
- **The address is `rappenspalter.localhost`,** so that other apps on this computer never get your login. `localhost` leads there. Should an older Safari not find it, use Chrome, Edge or Firefox.
- **A forgotten password:** `pnpm reset-password you@example.ch` on this computer prints a link for a new one, while the app runs. A server sends the link by mail.
- **Login and security** (under Household) shows where you are logged in and what happened. There you can also add your phone as a second key. On a server that is required.
- **After the update of 24 December everybody logs in once more,** and a code for your partner that was not used yet has to be made again.
- **Your data is in `.data/` in this folder** (or in Docker, if Docker was running at the first start). It is not encrypted, so use an encrypted disk.
- **Backup without Docker:** stop the app, run `pnpm db:stop`, and copy the whole folder `.data`. The database does not open without the file `db-password` in it.
- **`pnpm start` is meant for one computer.** For the internet there is a package of its own: [docs/server.md](docs/server.md).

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
