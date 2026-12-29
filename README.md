# Rappenspalter

[![Check](https://github.com/lucio-orlando/rappenspalter/actions/workflows/check.yml/badge.svg)](https://github.com/lucio-orlando/rappenspalter/actions/workflows/check.yml)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-2f6b4f)](LICENSE)

**Ten minutes a month, and you know what to change.** A private web app for two people who share a household. You import your bank files, sort what is new, and agree on one thing to change.

### [Read the documentation](https://lucio-orlando.github.io/rappenspalter/)

| Use it | Run a server | Develop |
|---|---|---|
| [Start at home](docs/using.md) | [Set up a server](docs/server.md) | [Getting started](docs/dev/start.md) |
| [What it does](docs/tour.md) | [Looking after it](docs/server-care.md) | [Settings](docs/dev/configuration.md) and [commands](docs/dev/commands.md) |
| [Help](docs/help.md) | [A public demo](docs/demo.md) | [Api](docs/dev/api.md) and [database](docs/dev/database.md) |

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screens/overview-dark.png">
  <img alt="The month: what was kept, where the money went, and what changed" src="docs/screens/overview.png">
</picture>

It runs on your own computer or your own server. There is no bank connection and no account anywhere, and your data goes to nobody. The name is Swiss German for somebody who splits every cent.

<!-- When the demo is online: **[Try the live demo](https://demo.example.ch)**: two invented people, and a copy that is yours alone. -->

## What it does

| | |
|---|---|
| <img alt="Review: one question per shop" src="docs/screens/review.png"> | **Sorts itself.** It reads camt.053 and CSV files, recognises Swiss shops, and asks once about the rest. It finds transfers between your accounts, card bills, and charges that came twice. |
| <img alt="Trends: twelve months at a glance" src="docs/screens/trends.png"> | **Shows what changed.** Month, trends, year, regular bills, and a forecast. Small changes count as noise and stay out of the way. |
| <img alt="Check-in: was it worth it?" src="docs/screens/check-in.png"> | **Leads to a decision.** Once a month both say what was worth it, without seeing the other's answer first. Then you try one change for three months, and the app shows what it saved. |

Each of you can keep a purchase private, for example a present. You choose: the other sees it only as part of a total, once the month is closed, or not at all.

<img alt="On a phone" src="docs/screens/phone.png" width="260">

## What is interesting inside

- **Sharing totals without leaking what is hidden.** Leaving out a row is easy. The card bill, the search, a learned rule and the error message give it away too. [How it works](docs/architecture.md#1-sharing-totals-without-giving-away-what-is-hidden)
- **Importing the same file twice.** Overlapping files, reused bank references, and two identical coffees that are both real. [How it works](docs/architecture.md#2-the-same-file-twice-and-no-booking-twice)
- **A login that survives a stolen password.** Sessions that can be ended one by one, a required second step, and limits that slow strangers down without locking the owner out. [How it works](docs/architecture.md#3-a-login-that-survives-a-stolen-password)
- **Tests that look for gaps by themselves.** A new route that changes something fails the tests until somebody writes down who may use it. The server package is put together in Docker, updated from an old version, broken into and restored.

TypeScript throughout: React, NestJS, Prisma, PostgreSQL. Vitest and Playwright. Docker Compose and Caddy on a server.

**Read on:** [Architecture](docs/architecture.md) · [Decisions, and what they cost](docs/decisions/README.md) · [Threat model](docs/threat-model.md)

## Try it

You need [Docker](https://docs.docker.com/get-started/get-docker/) and Git, nothing else. The first start takes a few minutes.

```
git clone https://github.com/lucio-orlando/rappenspalter.git
cd rappenspalter
docker compose -f compose.demo.yaml up -d
```

Then open http://rappenspalter.localhost:4730 and look around as Lea or Marco, two invented people with 14 months of invented money.

**Your own household:** `docker compose up -d`, then http://rappenspalter.localhost:4720. A setup leads you through the rest.

**Without Docker,** on a Mac or Linux with [Node.js](https://nodejs.org) 22.12 or newer. The database comes along by itself:

```
npm install -g pnpm
pnpm install
pnpm demo
```

[Start at home](docs/using.md) goes on from here. `pnpm site` shows the whole documentation on your computer.

## State

Made for one household. It knows Swiss banks and shops best, counts in Swiss francs only, and is for exactly two people. It has not been checked by an outside security company, and the [threat model](docs/threat-model.md) says where its protection ends.

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md) · [MIT licence](LICENSE)
