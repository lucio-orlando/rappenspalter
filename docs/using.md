# Start at home

For your own computer. It takes about ten minutes until you see your first month.

> [!TIP]
> Only want to look around? `docker compose -f compose.demo.yaml up -d` starts a demo with invented people at http://rappenspalter.localhost:4730.

## 1. Get the app

You need [Docker](https://docs.docker.com/get-started/get-docker/) with Compose 2.24 or newer, and Git.

```
git clone https://github.com/lucio-orlando/rappenspalter.git
cd rappenspalter
```

## 2. Start it

```
docker compose up -d
```

The first start takes a few minutes. Then open http://rappenspalter.localhost:4720.

## 3. Follow the setup

The app leads you through it. Only the first two steps have to be done now, and you can go on later where you left it.

1. **You:** name, email, and a password
2. **Partner:** their name. They join later with a code and choose their own password.
3. **Accounts:** which ones you want to import, and whose they are
4. **Settings:** what your partner can see, light or dark
5. **First file:** where to find it in your e-banking, and the import itself
6. **Salary:** what you earn and what a usual month costs, for the forecast
7. **Ready:** the code for your partner, and how a month works

What comes next stands in [What it does](tour.md). If something does not work, look at [Help](help.md).

## Stop and start

| What you want | Command |
|---|---|
| Stop it. Everything stays. | `docker compose stop` |
| Start it again | `docker compose up -d` |

After a restart of the computer it starts together with Docker.

## Without Docker

With [Node.js](https://nodejs.org) 22.12 or newer and `npm install -g pnpm`:

```
pnpm install
pnpm start
```

Then open http://rappenspalter.localhost:4700. Ctrl+C stops it.

> [!NOTE]
> The two ways have separate data. Choose one and stay with it, or [move over](help.md#how-do-i-move-to-another-computer-or-a-server).

The way with Docker is tested on Mac and Linux. It should also work on Windows, but nobody has tried it yet.
