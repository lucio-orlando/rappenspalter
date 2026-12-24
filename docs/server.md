# Rappenspalter on your own server

At the end, both of you open `https://money.example.ch` anywhere, log in with a password and a code from your phone, and nobody else gets in. It takes about half an hour.

You need:
- A Linux server with [Docker](https://docs.docker.com/engine/install/) (version 27 or newer) and 2 GB of memory
- A name that leads to it, for example `money.example.ch` (an A record, and AAAA if the server has IPv6)
- Ports 80 and 443 open. If another web server already uses them, see "Behind another proxy".
- An SMTP access for mail, for example from your mail provider. Without it the app works, but a forgotten password needs a command on the server.

## 1. Copy the app to the server

On your computer, in this folder. This sends only the program, never `.data` with your household:

```
git archive HEAD | ssh you@server 'mkdir -p rappenspalter && tar x -C rappenspalter'
```

## 2. Settings

On the server:

```
cd rappenspalter
./server/rappen setup money.example.ch
```

This writes `server/.env` with new random secrets and shows your **setup code**. It also makes `server/backup-key.txt`, the only key that opens your backups.

- Copy `backup-key.txt` and `.env` to your password manager. Then delete `backup-key.txt` on the server.
- Open `server/.env` and fill in `SMTP_URL` and `MAIL_FROM`.

## 3. Start

```
./server/rappen start
```

The first time takes a few minutes. The https certificate comes by itself. If anything in the settings is unsafe, the app does not start: `./server/rappen logs api` says why.

## 4. Move in

**With what you have on your computer.** On your computer, with Docker running:

```
pnpm move-out
scp my-household.dump you@server:rappenspalter/
```

On the server:

```
./server/rappen restore my-household.dump
rm my-household.dump
```

Delete the file on your computer too: it is not encrypted. Then open the address and log in with your usual password. If it is too easy for the internet, the app says so, and "Forgot your password?" leads to a new one. After that the app shows a picture for your authenticator app. **Both of you should do this right away:** until somebody has set up their phone, their password or their mailbox alone is enough to get in.

**Or from the beginning.** Open the address, type the setup code, and follow the setup. Your partner joins with a code you give them.

Keep the recovery codes with your important papers. They are for the day the phone is gone.

## 5. Try it once

- "Forgot your password?" on the login page: does the mail arrive?
- `./server/rappen backup`, and then a restore of that file. A backup nobody has tried is a hope.

## Every day after

| | |
|---|---|
| **Backups** | One a day, encrypted, 30 days, in `server/backups`. They are on the same server, so fetch them now and then: `scp 'you@server:rappenspalter/server/backups/*' .` |
| **Restore** | `./server/rappen restore server/backups/NAME.dump.age backup-key.txt`. What was there before is kept until `./server/rappen forget-before`. Copy the key here for this only, and delete it afterwards. |
| **A new version** | `./server/rappen backup`, then step 1 again and `./server/rappen update` |
| **Security updates** | `./server/rappen update` once a month, also without a new version. Keep the server itself up to date too. |
| **Forgotten password, no mail** | `./server/rappen reset-link anna@example.ch` |
| **Phone and recovery codes gone** | `./server/rappen remove-second-step anna@example.ch`. Set up the new phone at once. |
| **Is it well?** | `./server/rappen status` and `./server/rappen logs` |

A new server: do steps 1 and 2, put your old `.env` in place of the new one, start, and restore the newest backup. With another `SESSION_SECRET`, phones and recovery codes would not fit any more, and `remove-second-step` helps.

## Behind another proxy

If nginx, Traefik or Caddy already does https on this server, set `BEHIND_PROXY=yes` in `server/.env`. The app then listens on `127.0.0.1:8080` only (`APP_PORT`). For nginx:

```
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $http_host;
    proxy_set_header X-Forwarded-For $remote_addr;
    client_max_body_size 45m;
}
```

`X-Forwarded-For` matters: without it, everybody looks like one visitor, and one stranger who guesses passwords could make you wait.

## Good to know

- Docker opens its ports past `ufw`. Only 80 and 443 are open here, and the database has no port at all.
- If Docker cannot do IPv6 on your server, add `IPV6=false` to `server/.env`, and do not set an AAAA record.
- Whoever has root on the server can read everything. The data is encrypted on its way and in backups, not on the disk of the server.
- Several wrong logins stand in the log as `wrong-password from ADDRESS`, for tools like fail2ban.

## What protects you

https only; a password that is hard to guess; a code from your phone that works once; growing waiting times after wrong tries, which do not lock you out on a browser you have used before; a mail when a new browser logs in, or somebody has your password but not your phone; and a page, "Login and security", with every open login and what happened. The app runs without root in a container that cannot change itself, and its database role cannot touch the tables themselves.

Not there yet: passkeys, and a second wall in the database between the two of you (today the app alone guards what is private).
