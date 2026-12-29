# Rappenspalter on your own server

At the end, both of you open `https://money.example.ch` anywhere, log in with a password and a code from your phone, and nobody else gets in. It takes about half an hour.

You need:
- A Linux server with Git, [Docker](https://docs.docker.com/engine/install/) (version 27 or newer) and 2 GB of memory
- A name that leads to it, for example `money.example.ch` (an A record, and AAAA if the server has IPv6)
- Ports 80 and 443 open. If another web server already uses them, see "Behind another proxy".
- An SMTP access for mail, for example from your mail provider. Without it the app works, but a forgotten password needs a command on the server.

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

- `./server/rappen test-mail you@example.ch`: does a mail arrive? If not, it says why. After a change in `server/.env` it works at once, and the app itself takes the change with `./server/rappen start`.
- "Forgot your password?" on the login page
- `./server/rappen backup`, and then a restore of that file. A backup nobody has tried is a hope.

## Every day after

| | |
|---|---|
| **Backups** | One a day, encrypted and read back completely, in `server/backups`. Those older than 30 days go, but the newest 14 always stay. After a failure the next try comes an hour later. "Login and security" shows both of you when the last good one was made. After 26 hours without one, the app warns on every page and sends one mail. |
| **A copy elsewhere** | See "Backups on another device". Do this: a server that is gone takes its backups with it. |
| **Restore** | `./server/rappen restore server/backups/NAME.dump.age backup-key.txt`. What was there before is kept until `./server/rappen forget-before`. Passwords, phones and recovery codes are then those from the day of the backup. Copy the key here for this only, and delete it afterwards. |
| **A new version** | `git pull`, then `./server/rappen update`. It makes a backup first and stops if that fails. If there is no other way: `./server/rappen update --without-backup`. |
| **Security updates** | They come with a new version of the app, see "Security updates" below. `update` alone brings none. Keep the server itself up to date too. |
| **Forgotten password, no mail** | `./server/rappen reset-link anna@example.ch` |
| **Phone and recovery codes gone** | `./server/rappen remove-second-step anna@example.ch`. Set up the new phone at once. |
| **A stranger took your partner's place** | `./server/rappen empty-place stranger@example.com`. It first says what would go, makes a backup, and asks. Their logins, accounts and private rows go. What you own stays, and the place is free for a new code. |
| **Something looks wrong** | `./server/rappen events anna@example.ch` prints everything that happened to a login in the last 90 days. If it was a stranger, see "After a break-in". |
| **Is it well?** | `./server/rappen status` and `./server/rappen logs` |

A new server: do steps 1 and 2, put your old `.env` in place of the new one, start, and restore the newest backup. With another `SESSION_SECRET`, phones and recovery codes would not fit any more, and `remove-second-step` helps.

## Security updates

The app names Node.js, Caddy and PostgreSQL by their exact content. So your server runs what was tested, and nobody can slip something else in under the same name. The price: **`./server/rappen update` on its own no longer fetches newer ones.** They arrive like this:

1. Once a week, Dependabot on GitHub proposes newer images and packages as pull requests. The checks run on each one.
2. When they are green, you merge it.
3. You bring the new version to the server: `git pull`, then `./server/rappen update`.

Do this once a month, and at once when GitHub shows a security warning. If nobody merges, the server grows old without a word, so put a date in your calendar. For Docker and the system: `apt upgrade`, or automatic updates of your distribution.

## Ready-made images

After every change on `main` that went through all checks, GitHub builds the images and publishes them under the exact version (the id of the commit). `start` and `update` take the ones that fit the folder, and the output says so. They build here instead when there are none yet, when files in the folder were changed, or when `IMAGES` in `server/.env` is empty.

**Who you trust with them:** GitHub, and whoever may publish under this name. That is nearly the same as with the code itself, which comes from there too. If you want to run only what was built in front of your eyes, leave `IMAGES` empty.

**A server from before there were any** goes on building until you add this line to `server/.env`: `IMAGES=ghcr.io/lucio-orlando/rappenspalter`

**A folder that was copied and not cloned** has no version, so it builds too. To change that: clone into a new folder next to it, `./server/rappen stop` in the old one, move `server/.env` and `server/backups` over, and `./server/rappen start` in the new one. The database is found again, because Docker keeps it apart from the folder.

**If you publish your own copy:** the first time, GitHub makes the package private. Open it under "Packages" on your profile, then "Package settings", and make it public. Until then servers build themselves.

## Backups on another device

Let the other device **fetch** them. If the server sent them, whoever breaks into the server could also delete them there. The other device can be a computer at home, a Raspberry Pi or a NAS that is on every day.

1. On the other device, make a key only for this: `ssh-keygen -t ed25519 -f ~/.ssh/rappen-backup -N ''`
2. On the server, install `rsync` and `python3` (`rrsync` needs it), and add one line to `~/.ssh/authorized_keys`. This key can then read that one folder, and nothing else:

```
restrict,command="rrsync -ro /home/you/rappenspalter/server/backups" ssh-ed25519 AAAA… backup
```

3. On the other device, once a day with `crontab -e`:

```
15 5 * * * rsync -a --ignore-existing --exclude '.*' -e 'ssh -i ~/.ssh/rappen-backup' you@server:/ ~/rappenspalter-backups/
```

`--ignore-existing` matters: a file that was changed on the server later does not replace your good copy. There is no `--delete`, so nothing disappears here when it disappears there. Tidy up by hand once a year. The files are encrypted, so the other device cannot read them either. Look now and then whether new ones arrive.

## New secrets

Every now and then, or when somebody who had access should not have it any more. Each command does it safely. If one breaks off, it says so, and `./server/rappen start` finishes it. Afterwards you put a new copy of `server/.env` in your password manager.

| | |
|---|---|
| `./server/rappen new-secret` | A new `SESSION_SECRET`. Nobody is logged out, and phones go on working. Recovery codes work for now, but the app asks both of you to make new ones. |
| `./server/rappen forget-old-secret` | The end of that, about two weeks later. It says who still has old recovery codes, and asks. Browsers that nobody used meanwhile count as new, which means one mail. |
| `./server/rappen new-db-passwords` | All four passwords of the database |
| `./server/rappen new-backup-key` | Another key for the backups from now on. Keep the old key as long as you keep old backups. |

**A backup belongs to the secret of its time.** Keep the old copy of `.env` as long as you keep backups from before the change. To restore such a backup, put its secret into `SESSION_SECRET_PREVIOUS` first, then restore, then `forget-old-secret`. Without it, phones do not fit, and `remove-second-step` helps.

## After a break-in

You see a login that was neither of you, a mail about a wrong code you did not type, or something strange on the server. Take your time after step 1.

**Only one login is affected** (somebody knows a password or had an open screen, and the server itself is fine): change the password on "Login and security". That ends every other login of that person. Set up the phone again and make new recovery codes. That is enough.

**Somebody was on the server itself, or you cannot rule it out:** do all of this.

1. **Close it.** Nobody gets in, and nothing is deleted:

```
./server/rappen stop
```

2. **Keep the traces, before anything else.** The next start or update throws the logs of the old containers away. Then copy everything to your own computer:

```
./server/rappen logs --tail all --timestamps > traces.txt
```
```
scp -r you@server:rappenspalter ./after-the-break-in
```

3. **Find out when it began.** This prints everything that happened to a login, for each of you, while the app stays closed to the outside:

```
./server/rappen events anna@example.ch
./server/rappen stop
```

Look for the first login, invitation, new password, new phone or new recovery codes that was not you. Compare it with your mails: those cannot be changed on the server. For the server itself look at `last`, `journalctl -u ssh` and the dates in `~/.ssh/authorized_keys`. Whoever had root can have changed all of this, so take the earliest sign, and rather a day more than one less.

4. **Choose the backup.** Take the newest one from before that day, from your copy on the other device and not from the server. If only a login was misused and the numbers are right, the newest one is fine too. What you entered after it has to be imported again.

5. **Take a new server.** One that somebody else controlled cannot be cleaned with certainty. Do steps 1 to 3 at the top there, and copy no program from the old server. It has its own secrets and its own backup key. Do not copy the old `.env`. Then put the backup in place, with the old backup key:

```
./server/rappen restore NAME.dump.age old-backup-key.txt
```

6. **Make everything old worthless.** The backup still holds the old passwords and phones, so this comes after the restore and never before:

```
./server/rappen after-break-in
```

It asks first. Then it ends every login, link and invitation, removes both phones and all recovery codes, replaces `SESSION_SECRET`, the setup code and all passwords of the database, and shows a link for each of you. With it you choose a new password, and then you set up the phone. If a link has run out: `./server/rappen reset-link EMAIL`.

7. **What no command can do for you:** a new password for the mail account in `SMTP_URL`, and for your own mailbox if it could be involved. New ssh keys for the server. New addresses in the DNS. If the old backup key was ever on the old server, treat all old backups as read. Delete the old server only when you no longer need its traces.

**If you have to stay on the same server,** leave out step 5, run `after-break-in`, and then `./server/rappen new-backup-key`. This helps against somebody who had a password or a copy of the settings. It does not help against somebody who still has root.

**What cannot be undone:** what somebody has read, they have read. That can be all bookings of both of you, also private ones, your names, emails and account numbers. New secrets protect only from now on. Tell your partner, and your bank if account numbers or payments look wrong.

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

https only; a password that is hard to guess; a code from your phone that works once; growing waiting times after wrong tries, which do not lock you out on a browser you have used before; a mail when a new browser logs in, when somebody has your password but not your phone, when an open login turns up in another browser, or when your partner's place is taken; and a page, "Login and security", with every open login and what happened. The app runs without root in a container that cannot change itself, and its database role cannot touch the tables themselves. Backups have a role that can only read.

Not there yet: passkeys, and a second wall in the database between the two of you (today the app alone guards what is private, see [the plan](plan-second-wall.md)).
