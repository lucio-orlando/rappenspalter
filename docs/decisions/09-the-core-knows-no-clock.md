# 9. The core knows no clock and no database

## The problem

Finding double charges, regular bills, transfers and trends is where most of the thinking is, and where a mistake means wrong money.

## The decision

All of that lives in [`packages/core`](../../packages/core/src) as plain functions: data in, result out. Today's date and random numbers are passed in. Lint refuses `Date`, `process`, `fetch` and `Math.random` there.

## What else was possible

- **Logic in the services, next to the queries.** Fewer files, but every test needs a database.
- **Logic in SQL.** Fast, but hard to read and to test for rules such as "compare the middle of three months with the six before".

## The price

The api loads more rows than a clever query would. With 10,000 bookings the heaviest pages took about 0.2 seconds, so that is fine for a household.
