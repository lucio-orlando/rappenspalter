# A demo for everybody

The same app, open to strangers, with two invented people and 14 months of invented money. It is an installation of its own and never shares anything with a real household: the app refuses to start when both are switched on.

**Every visitor gets a household of their own.** They can change, import, hide and delete what they like, and nobody else sees it. Logging out ends nothing for others. A copy is deleted after a day, or up to an hour later, so there is nothing to reset at night.

## Start it

You need a server with Docker, and a name such as `demo.example.ch` that points to it.

```
./server/demo/run start demo.example.ch
```

It makes its own passwords in `server/demo/.env`, gets a certificate, and starts. After an update of the files, run `./server/demo/run start` again.

| Command | What it does |
|---|---|
| `./server/demo/run start` | Builds and starts it |
| `./server/demo/run stop` | Stops it |
| `./server/demo/run logs` | What it has written down |
| `./server/demo/run delete` | Deletes the demo with its database and settings |

## On the same server as something else

Only one program can have the ports 80 and 443. If nginx, Traefik or another proxy has them already:

```
./server/demo/run settings demo.example.ch
```

Then set `BEHIND_PROXY=yes` in `server/demo/.env`, run `./server/demo/run start`, and let the proxy send `demo.example.ch` to `127.0.0.1:8081`. It has to pass on `Host` and `X-Forwarded-For`, see [docs/server.md](server.md#behind-another-proxy).

Better is another machine than the one with your real household. Then a hole in the demo leads nowhere.

## What keeps it in bounds

- One network can make five households. After that there is a wait of a minute, which grows to 15 minutes. From everywhere together it is 60 at once, and then one a minute.
- At most 150 households exist at once. Then the oldest one goes, also before its day is over.
- Files up to 2 MB, and 5,000 bookings in one household.
- New ones are made one after the other. If more than eight people wait, the next is asked to try again later.
- Search engines are asked to stay away, as on a real server.
- There is no setup, no mail and no backup.

**What it does not do:** stop somebody from importing their own bank file. The login page asks them not to, and the copy is gone after a day.
