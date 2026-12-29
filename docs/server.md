# Set up a server

At the end, both of you open `https://money.example.ch` anywhere, log in with a password and a code from your phone, and nobody else gets in. It takes about half an hour.

You need:

- **A Linux server** with Git, [Docker](https://docs.docker.com/engine/install/) 27 or newer, and 2 GB of memory
- **A name that leads to it,** for example `money.example.ch` (an A record, and AAAA if the server has IPv6)
- **Ports 80 and 443 open.** If another web server already uses them, see [Behind another proxy](#behind-another-proxy).
- **An SMTP access for mail,** for example from your mail provider. Without it the app works, but a forgotten password needs a command on the server.

## 1. Get the app

On the server:

```
git clone https://github.com/lucio-orlando/rappenspalter.git
```

## 2. Settings

```
cd rappenspalter
./server/rappen setup money.example.ch
```

This writes `server/.env` with new random secrets and shows your **setup code**. It also makes `server/backup-key.txt`, the only key that opens your backups.

- Copy `backup-key.txt` and `.env` to your password manager. Then delete `backup-key.txt` on the server.
- Open `server/.env` and fill in `SMTP_URL` and `MAIL_FROM`.

## 3. Start

```
./server/rappen check
```

It says what is missing: Docker, memory, ports, whether the name leads here, and mail. `NO` has to be solved first, `LOOK` is worth a thought. Then:

```
./server/rappen start
```

The https certificate comes by itself. If GitHub has ready-made images of this version, the server takes them, otherwise it builds the app itself, which takes a few minutes. If anything in the settings is unsafe, the app does not start: `./server/rappen logs api` says why.

## 4. Move in

### With what you have on your computer

On your computer, with Docker running:

```
pnpm move-out
scp my-household.dump you@server:rappenspalter/
```

On the server:

```
./server/rappen restore my-household.dump
rm my-household.dump
```

Delete the file on your computer too: it is not encrypted. Then open the address and log in with your usual password. If it is too easy for the internet, the app says so, and "Forgot your password?" leads to a new one. After that the app shows a picture for your authenticator app. 

> [!WARNING]
> Both of you should set up the phone right away. Until then, the password or the mailbox alone is enough to get in.

### Or from the beginning

Open the address, type the setup code, and follow the setup. Your partner joins with a code you give them.

> [!TIP]
> Keep the recovery codes with your important papers. They are for the day the phone is gone.

## 5. Try it once

- `./server/rappen test-mail you@example.ch`: does a mail arrive? If not, it says why. After a change in `server/.env` it works at once, and the app itself takes the change with `./server/rappen start`.
- "Forgot your password?" on the login page
- `./server/rappen backup`, and then a restore of that file. A backup nobody has tried is a hope.

That is all. What comes up later stands in [Looking after a server](server-care.md). Do one thing soon: get the backups [onto another device](server-care.md#backups-on-another-device).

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

`X-Forwarded-For` matters: without it, everybody looks like one visitor, and one stranger who guesses passwords could make you wait on a new browser.

## Good to know

- Docker opens its ports past `ufw`. Only 80 and 443 are open here, and the database has no port at all.
- If Docker cannot do IPv6 on your server, add `IPV6=false` to `server/.env`, and do not set an AAAA record.
- Whoever has root on the server can read everything. The data is encrypted on its way and in backups, not on the disk of the server.
- Several wrong logins stand in the log as `wrong-password from ADDRESS`, for tools like fail2ban. A stranger only slows down their own network.

## What protects you

- **On the way:** https only.
- **At the login:** a password that is hard to guess, and a code from your phone that works once. After wrong tries the waiting time grows, but you are not locked out on a browser you have used before.
- **When something happens:** a mail when a new browser logs in, when somebody has your password but not your phone, or when your partner's place is taken. "Login and security" shows every open login.
- **Inside:** the app runs without root in a container that cannot change itself. Its database role cannot touch the tables themselves, and backups have a role that can only read.

Not there yet: passkeys, and a [second wall in the database](plan-second-wall.md) between the two of you. The [threat model](threat-model.md) says what else this does not protect from.
