# Help

Short answers for everyday questions. If you run it on a server, more stands in [Looking after a server](server-care.md).

## Login

### I forgot my password

| How you run it | What to do |
|---|---|
| With Docker | `docker compose exec api reset-password you@example.ch` |
| With Node.js | `pnpm reset-password you@example.ch`, while the app runs |
| On a server | "Forgot your password?" on the login page sends a mail. Without mail: `./server/rappen reset-link you@example.ch` |

The commands print a link for a new password.

### My phone is gone

Log in with one of your recovery codes instead of the code from the phone. If they are gone too, on the server: `./server/rappen remove-second-step you@example.ch`. Set up the new phone at once.

### Why am I logged out all the time?

After 15 minutes without activity the app logs you out. "Stay logged in" on the login page keeps you in for 14 days. Only use it if nobody else uses the computer.

### Was that login me?

"Login and security" in the menu shows where you are logged in and what happened. A new password ends all other logins. If somebody was on your server, go to [After a break-in](break-in.md).

## Your data

### How do I make a backup?

| How you run it | What to do |
|---|---|
| With Docker | `docker compose run --rm -T backup > my-household.dump` |
| With Node.js | Stop the app, run `pnpm db:stop`, and copy the whole folder `.data` |
| On a server | Happens every day. One more now: `./server/rappen backup` |

> [!WARNING]
> On your own computer a backup is not encrypted. Keep it in a safe place.

### How do I put a backup back?

With Docker:

```
docker compose run --rm -T restore < my-household.dump
docker compose up -d
```

What was there before is kept inside the database as `before_restore`, until the next time. On a server see [Looking after a server](server-care.md#put-a-backup-back).

In Windows PowerShell, `<` and `>` change the file. Use the Command Prompt or WSL there.

### How do I move to another computer or a server?

1. **Take everything along in one file.** With Docker that is a backup, as above. With Node.js it is `pnpm move-out`, which needs Docker.
2. **Start the app once** in the new place.
3. **Put the file back** there, as above. For a server, [step 4](server.md#4-move-in) shows how.

Whoever had set up a phone does it again after a move.

### Where is my data?

With Docker, in Docker. With `pnpm start`, in the folder `.data`, or in Docker if that was running at the first start. It is not encrypted on your computer, so use an encrypted disk and your own user account.

If you delete the folder of the app, a database in Docker stays, and a new copy of the app finds it again. What was in `.data` is gone.

### How do I delete everything?

> [!WARNING]
> This cannot be undone.

| How you run it | What to do |
|---|---|
| With Docker | `docker compose down -v` |
| With Node.js | `pnpm clean --everything` |

## The app

### How do I get a new version?

1. Make a backup.
2. Run `git pull`.
3. With Docker: `docker compose up -d`. With Node.js: Ctrl+C, then `pnpm install` and `pnpm start`. On a server: `./server/rappen update`, which makes the backup by itself.

Your data stays.

### The address does not open

- **Is it running?** `docker compose ps` shows it. `docker compose logs api` says what is wrong.
- **An older Safari** may not find `rappenspalter.localhost`. Use Chrome, Edge or Firefox.
- **Is the port taken?** Choose another one: `RAPPEN_PORT=4721 docker compose up -d`. With `pnpm start` the next free one is used and shown.

### Old bookings are in the wrong category

After an update the app knows more shops. Open Review or Categories: if a line says that rows can go to a better place, choose "See where" and then "Sort them". What you chose yourselves stays, and there is an Undo.

### Can I use it on my phone?

At home it runs on your computer only. For the phone, and for both of you anywhere, [put it on a server](server.md).

### Something else

Ask or report it on [GitHub](https://github.com/lucio-orlando/rappenspalter/issues). Never send real bank data. For a security hole see [SECURITY.md](../SECURITY.md).
