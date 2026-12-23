# Rappenspalter

Ten minutes a month, and you know what to change. A private web app for two people who share a household: import your bank files, sort what is new, and agree on one thing to change.

It runs on your own computer. There is no bank connection, no account anywhere, and nothing is sent out.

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

## Just looking around

`pnpm demo` opens a second, separate copy with two invented people and 14 months of invented money.

## Good to know

- **English, German, Italian, Spanish or French:** each person picks a language under Household, and it follows the account. What you write yourselves (your own categories, goals, account names) stays as you wrote it.
- **Categories are yours to change,** under Household. There are 29 with 182 subcategories from the start, such as Travel: Hotel, in five languages. Add your own, rename them, or hide what you never need. Money for an ETF or pillar 3a goes to "Invested": it is not spent, so it stays part of what you kept.
- **Without activity you are logged out after 15 minutes.** "Stay logged in" on the login page keeps you in for 14 days. Only use it if nobody else uses the computer.
- **Use your own account on the computer.** The database has its own random password, but whoever can open your files can read `.data/`, and with it everything in the app, hidden rows too.
- **The address is `rappenspalter.localhost`,** so that other apps on this computer never get your login. `localhost` leads there. Should an older Safari not find it, use Chrome, Edge or Firefox.
- **A forgotten password cannot be reset.** Keep it in a safe place. You can change it under Household while you still know it.
- **Your data is in `.data/` in this folder** (or in Docker, if Docker was running at the first start). It is not encrypted, so use an encrypted disk.
- **Backup without Docker:** stop the app, run `pnpm db:stop`, and copy the whole folder `.data`. The database does not open without the file `db-password` in it.
- **This is meant for one computer, not for the internet.** What a server would need first is listed in `PROGRESS.md`.

| Command | What it does |
|---|---|
| `pnpm start` | Your own household |
| `pnpm demo`, `pnpm demo:reset` | The demo, and the demo from the beginning |
| `pnpm db:stop` | Stops the database |
| `pnpm clean` | Deletes demo and test data. Your household stays. |
| `pnpm clean --everything` | Deletes everything, your household too |
| `pnpm check` | All tests |
