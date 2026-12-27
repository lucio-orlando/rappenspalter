# 5. One change per household at a time

## The problem

Most changes read first and then decide. Two people, or one double click, could both decide on the same old state. In a test, six simultaneous imports of one file stored every booking six times.

## The decision

An interceptor in front of every changing request makes it wait for the one before it in the same household: a line in memory, and a row lock in the database in case there is a second process. Reading never waits.

## What else was possible

- **Unique indexes and retries in each place.** Works where somebody thought of it.
- **Serializable transactions.** Correct, but every change needs a retry, and the errors surface far from their cause.

## The price

Changes in one household never run side by side. For two people nobody notices. For a product with large teams it would be the wrong choice.
