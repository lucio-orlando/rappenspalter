# 4. A frozen key recognises a booking

## The problem

Files overlap: people download "the last three months" every month. Known bookings must not come twice. But two identical coffees on one day are two real bookings.

## The decision

Every booking gets a key from account, day, amount, currency and the cleaned shop name. The import **counts** keys: three in the file and two in the database means that one is new. A reference from the bank goes first, together with its day and amount.

The code that cleans the name for this key is a [frozen copy](../../packages/core/src/booking-key.ts). It may never change, mistakes included. The code that people see the result of can improve freely.

## What else was possible

- **A unique index on the key.** Would swallow the second coffee.
- **Only the bank's reference.** CSV files have none, and banks use the same one every month for standing orders.
- **One shared cleaning function.** Every improvement would change old keys, and old bookings would come back as new ones.

## The price

Some code exists twice on purpose, and one copy looks worse every year. A comment and tests keep people from tidying it up.
