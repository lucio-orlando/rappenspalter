# Threat model

What is protected, from whom, and where it ends. The mails need a mail server in the settings. Without one, all of this stands only on the page "Login and security". All of it was thought through and tried within this project. No outside company has checked it.

## What is worth protecting

1. Everything two people earn and spend
2. What one of them hides from the other, such as a present
3. The logins, and the way back to a lost one
4. The backups, which hold all of it

## Who might want it

| Who | What they can do | What stands in the way |
|---|---|---|
| **A stranger on the internet** | Reach the login page and try things | https only. Passwords that are hard to guess, checked against word lists. A code from the phone. Waiting times that grow. The same answer for an unknown email as for a wrong password. A code for the first setup |
| **Somebody with a leaked password** | Get past the first step | The phone. Few tries at its code. A mail to the owner |
| **Somebody in the mailbox** | Ask for a new password | Still the phone. The link works once, and its secret is behind the `#`, where no log sees it |
| **Somebody at an open screen** | Read what is on it | 15 minutes without activity end the login, unless somebody chose "Stay logged in". A new password, a new phone or an invitation needs the password and the phone again |
| **Somebody with a copied cookie** | Use that login | The cookie cannot be read by scripts. Another browser or system is reported, at most once a day. Each login can be ended alone, and none lasts longer than 14 days |
| **Another website** | Make the browser send requests | SameSite cookies, a header that other sites cannot send, a check of the origin, strict rules for what the page may load |
| **The partner** | Everything a member of the household can | One class decides what each person sees, in rows, sums, searches, files and errors |
| **Somebody inside the app's container** | Use the rights of the app | No root, no writing to the container, a database role that cannot change tables. **They can still read every booking** |
| **Somebody who steals the backups** | Copy the files | They are encrypted, and the key is not on the server, once its owner has moved it away as the guide says |
| **A hijacked package** | Run code while building or in the app | A lock file, no package younger than a day, images named by their content, weekly checks |
| **A ready-made image that is not what the code says** | Run something else on servers that take it | Only the last job of a run in which every check went well may publish, under the id of that commit. Whoever can push to the repository could still replace one. Leave `IMAGES` empty to build on the server |

## What it does not protect from

- **Whoever has root on the server** can read everything. The database is not encrypted on the disk.
- **A mistake in the one class that guards what is private.** Nothing behind it asks again. A [second wall in the database](plan-second-wall.md) is planned and not built.
- **A thief with the same kind of browser and system** as the owner gets no mail. The login is only visible in the list.
- **Malware on the phone or the computer of the owner.**
- **A phishing page that passes the code on at once.** Passkeys would stop that. They are not built.
- **A partner who already knows an account number** can find out whether it is in the app as a private one, because the same account cannot be added twice.
- **A card bill on the joint account** shows whether its card was imported, even when every purchase on it is hidden. A card for surprises is better paid from one's own account.
- **A partner who guesses the exact name of a shop** and imports an invented file can see from the spelling that a hidden booking knows it.
- **Until somebody has set up their phone,** the password or the mailbox alone is enough.
- **A flood of requests** from many networks. That needs help from the hoster.
- **On your own computer:** programs that run under your user can read the files of the app.

## What was tried

The app was attacked on purpose before it was allowed near the internet: as a stranger, with a stolen session, with a known password, and as a curious partner. That gave 12 findings, 11 fixed and one accepted. The accepted one is the account number above.

Not tried: a real mail provider, a certificate from Let's Encrypt, IPv6 from outside, and a test by a professional.

Found something? [SECURITY.md](../SECURITY.md) says how to tell.
