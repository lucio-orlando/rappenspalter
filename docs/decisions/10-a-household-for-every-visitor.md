# 10. The demo gives every visitor a household of their own

## The problem

A public demo with one shared login has problems: a visitor reads what the last one typed, and one "Log out" ends the visit of all the others. Forbidding things would mean showing a different app.

## The decision

The first click on the login page makes a new household with 14 months of invented bookings, through the same import as real files. It belongs to that browser and is deleted after a day. The app refuses to start as a demo and as a real server at once.

## What else was possible

- **One household, reset every night.** Simple, but broken from the first bad joke until midnight.
- **Read only.** Safe, but the import, the review and the check-in are the app.

## The price

Each first visit costs about a second of work. A limit per network and a maximum number keep that in bounds.
