# 6. Sessions in the database, no JWT

## The problem

A login must end when somebody says so: one lost phone, all devices, or everything after a new password.

## The decision

The cookie holds a random number that means nothing by itself. The database holds only its fingerprint, with device and time. Each request looks it up.

## What else was possible

- **JWT.** Saves the lookup, which is not a problem here. To end one early, a list in the database is needed anyway.
- **A login service.** Good ones exist, but it would be one more company or one more server to look after, for two people.
- **A signed cookie with a version number.** This is how it began. It could only end all logins at once.

## The price

One small query per request, and own code in a place where own code is risky. That is why there are tests with stolen cookies, stolen passwords and a curious partner, see the [threat model](../threat-model.md).
