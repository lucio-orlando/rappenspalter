# 3. The preview is the real import, rolled back

## The problem

Before an import, people want to see what will happen: how many bookings are new, how many are known, where they go.

## The decision

The preview runs the complete import in a transaction and rolls it back at the end. There is one piece of code and one parameter, see [`ImportService.run`](../../apps/api/src/imports/import.service.ts).

## What else was possible

- **A second function that predicts the result.** Faster, but it would drift away from the import with every change, and be wrong exactly when it matters.
- **No preview, only an undo.** There is an undo too, but nobody wants to need it.

## The price

A preview costs as much as an import and makes other changes of the same household wait.
