# Getting started

From an empty folder to a change you can see, in about ten minutes.

## What you need

- A Mac or Linux, and [Node.js](https://nodejs.org) 22.12 or newer. The checks on GitHub use Node.js 24.
- pnpm: `npm install -g pnpm`
- Docker only for `pnpm check:server`. The database comes along without it.

## Install and look around

```
git clone https://github.com/lucio-orlando/rappenspalter.git
cd rappenspalter
pnpm install
RAPPEN_DB=local pnpm demo
```

Open http://rappenspalter.localhost:4710 and log in with one click as Lea or Marco. They have 14 months of invented money, so every screen has something in it. `RAPPEN_DB=local` keeps the database inside this folder. You need it only the first time, the app remembers it.

Files to import lie in `samples/` after the first start.

## Change something

`pnpm demo` builds once and does not watch your files. While you work on the page, let the demo run and start Vite next to it, in a second terminal:

```
cd apps/web
RAPPEN_API_PORT=4711 RAPPEN_WEB_PORT=4790 pnpm dev
```

http://rappenspalter.localhost:4790 now shows every change to the page at once, with the api and the data of the demo. After a change in `apps/api` or `packages/core`, stop the demo with Ctrl+C and start it again.

## What runs where

| Port | What |
|---|---|
| 4700, 4701 | Page and api of `pnpm start` |
| 4710, 4711 | Page and api of `pnpm demo` |
| 4712 | The database |
| 4720 | `docker compose up` |
| 4730 | The demo with Docker |
| 4740 | This documentation, with `pnpm site` |
| 4750 to 4767 | Browser tests |

The scripts take the next free port if one is taken. The way with Docker does not: there you [choose another one](configuration.md#with-docker-on-your-computer).

## Where your data is

Everything of the scripts lies in `.data/` at the top of the folder: the database, its password, the session secret, and files for tests. The demo and your own household are two databases next to each other, `rappenspalter` and `rappenspalter_home`.

`pnpm demo:reset` begins the demo anew. `pnpm clean` deletes everything but your own household.

## Before you send something

```
RAPPEN_DB=local pnpm check
```

It takes a while, because it goes through whole evenings in a real browser. For quick answers in between, see [One test only](testing.md#one-test-only). What else is expected stands in [Contributing](../../CONTRIBUTING.md).

## Where to go next

- [How the code is laid out](structure.md), and the way of a request through it
- [How to add something](recipes.md): a shop, a language, a route, a setting
- [Architecture](../architecture.md): the three hard problems and how they are solved
