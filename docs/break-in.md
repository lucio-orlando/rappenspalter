# After a break-in

You see a login that was neither of you, a mail about a wrong code you did not type, or something strange on the server. Take your time after step 1.

> [!TIP]
> **Only one login is affected,** and the server itself is fine? Change the password on "Login and security". That ends every other login of that person. Then set up the phone again and make new recovery codes. That is enough.

If somebody was on the server itself, or you cannot rule it out, do all of this:

## 1. Close it

Nobody gets in, and nothing is deleted:

```
./server/rappen stop
```

## 2. Keep the traces

Do this before anything else. The next start or update throws the logs of the old containers away. Then copy everything to your own computer:

```
./server/rappen logs --tail all --timestamps > traces.txt
```
```
scp -r you@server:rappenspalter ./after-the-break-in
```

## 3. Find out when it began

This prints everything that happened to a login, for each of you, while the app stays closed to the outside:

```
./server/rappen events anna@example.ch
./server/rappen stop
```

Look for the first login, invitation, new password, new phone or new recovery codes that was not you. Compare it with your mails: those cannot be changed on the server. For the server itself look at `last`, `journalctl -u ssh` and the dates in `~/.ssh/authorized_keys`. Whoever had root can have changed all of this, so take the earliest sign, and rather a day more than one less.

## 4. Choose the backup

Take the newest one from before that day, from your copy on the other device and not from the server. If only a login was misused and the numbers are right, the newest one is fine too. What you entered after it has to be imported again.

## 5. Take a new server

One that somebody else controlled cannot be cleaned with certainty. Do steps 1 to 3 of [Set up a server](server.md) there, and copy no program from the old server. It has its own secrets and its own backup key. Do not copy the old `.env`. Then put the backup in place, with the old backup key:

```
./server/rappen restore NAME.dump.age old-backup-key.txt
```

## 6. Make everything old worthless

The backup still holds the old passwords and phones, so this comes after the restore and never before:

```
./server/rappen after-break-in
```

It asks first. Then it ends every login, link and invitation, removes both phones and all recovery codes, replaces `SESSION_SECRET`, the setup code and all passwords of the database, and shows a link for each of you. With it you choose a new password, and then you set up the phone. If a link has run out: `./server/rappen reset-link EMAIL`.

## 7. What no command can do for you

A new password for the mail account in `SMTP_URL`, and for your own mailbox if it could be involved. New ssh keys for the server. New addresses in the DNS. If the old backup key was ever on the old server, treat all old backups as read. Delete the old server only when you no longer need its traces.

## If you have to stay on the same server

Leave out step 5, run `after-break-in`, and then `./server/rappen new-backup-key`. This helps against somebody who had a password or a copy of the settings. It does not help against somebody who still has root.

## What cannot be undone

What somebody has read, they have read. That can be all bookings of both of you, also private ones, your names, emails and account numbers. New secrets protect only from now on. Tell your partner, and your bank if account numbers or payments look wrong.
