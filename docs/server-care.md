# Looking after a server

Most of it happens by itself. Once a month, bring in a new version. All commands belong into the folder `rappenspalter` on the server.

> [!WARNING]
> Does something look like a break-in? Go straight to [After a break-in](break-in.md).

## Is it well?

```
./server/rappen status
```

`./server/rappen logs` shows what the app has written down.

## A new version

Once a month, and at once when GitHub shows a security warning:

```
git pull
./server/rappen update
```

It makes a backup first and stops if that fails. If there is no other way: `./server/rappen update --without-backup`. Keep the server itself up to date too, with `apt upgrade` or automatic updates.

### Why update alone is not enough

The app names Node.js, Caddy and PostgreSQL by their exact content. So your server runs what was tested, and nobody can slip something else in under the same name. The price: **`./server/rappen update` on its own no longer fetches newer ones.** They arrive like this:

1. Once a week, Dependabot on GitHub proposes newer images and packages as pull requests. The checks run on each one.
2. When they are green, you merge it.
3. You bring the new version to the server: `git pull`, then `./server/rappen update`.

If nobody merges, the server grows old without a word. So put a date in your calendar.

## Backups

One a day, encrypted and read back completely, in `server/backups`. After 30 days they go, but the newest 14 always stay. After a failure the next try comes an hour later.

"Login and security" shows both of you when the last good one was made. After 26 hours without one, the app warns on every page and sends one mail.

One more, now: `./server/rappen backup`

### Put a backup back

Copy the key to the server for this only, and delete it afterwards.

```
./server/rappen restore server/backups/NAME.dump.age backup-key.txt
```

What was there before is kept until `./server/rappen forget-before`. Passwords, phones and recovery codes are then those from the day of the backup.

### Backups on another device

A server that is gone takes its backups with it. Let the other device **fetch** them. If the server sent them, whoever breaks into the server could also delete them there. The other device can be a computer at home, a Raspberry Pi or a NAS that is on every day.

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

### Move to a new server

1. Do steps 1 and 2 of [Set up a server](server.md).
2. Put your old `.env` in place of the new one. With another `SESSION_SECRET`, phones and recovery codes would not fit any more.
3. Start it, and put the newest backup back.

## People

| What happened | What to do |
|---|---|
| **Forgotten password, no mail** | `./server/rappen reset-link anna@example.ch` |
| **Phone and recovery codes gone** | `./server/rappen remove-second-step anna@example.ch`. Set up the new phone at once. |
| **A stranger took your partner's place** | `./server/rappen empty-place stranger@example.com`. It says what would go, makes a backup, and asks. Their logins, accounts and private rows go. What you own stays. |
| **Was that login us?** | `./server/rappen events anna@example.ch` prints everything that happened to a login in the last 90 days. |

## New secrets

Every now and then, or when somebody who had access should not have it any more. Each command does it safely. If one breaks off, it says so, and `./server/rappen start` finishes it. Afterwards you put a new copy of `server/.env` in your password manager.

| | |
|---|---|
| `./server/rappen new-secret` | A new `SESSION_SECRET`. Nobody is logged out, and phones go on working. Recovery codes work for now, but the app asks both of you to make new ones. |
| `./server/rappen forget-old-secret` | The end of that, about two weeks later. It says who still has old recovery codes, and asks. Browsers that nobody used meanwhile count as new, which means one mail. |
| `./server/rappen new-db-passwords` | All four passwords of the database |
| `./server/rappen new-backup-key` | Another key for the backups from now on. Keep the old key as long as you keep old backups. |

**A backup belongs to the secret of its time.** Keep the old copy of `.env` as long as you keep backups from before the change. To restore such a backup, put its secret into `SESSION_SECRET_PREVIOUS` first, then restore, then `forget-old-secret`. Without it, phones do not fit, and `remove-second-step` helps.

## Ready-made images

After every change on `main` that went through all checks, GitHub builds the images and publishes them under the exact version (the id of the commit). `start` and `update` take the ones that fit the folder, and the output says so. They build here instead when there are none yet, when files in the folder were changed, or when `IMAGES` in `server/.env` is empty.

**Who you trust with them:** GitHub, and whoever may publish under this name. That is nearly the same as with the code itself, which comes from there too. If you want to run only what was built in front of your eyes, leave `IMAGES` empty.

**A server from before there were any** goes on building until you add this line to `server/.env`: `IMAGES=ghcr.io/lucio-orlando/rappenspalter`

**A folder that was copied and not cloned** has no version, so it builds too. To change that: clone into a new folder next to it, `./server/rappen stop` in the old one, move `server/.env` and `server/backups` over, and `./server/rappen start` in the new one. The database is found again, because Docker keeps it apart from the folder.

**If you publish your own copy:** the first time, GitHub makes the package private. Open it under "Packages" on your profile, then "Package settings", and make it public. Until then servers build themselves.
