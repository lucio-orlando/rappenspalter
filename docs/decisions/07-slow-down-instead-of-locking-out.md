# 7. Slow down instead of locking out

## The problem

Guessing passwords has to be hopeless. But a lock after five wrong tries is a gift to strangers: with an email address alone, they can keep its owner out.

## The decision

Wrong tries make the next one wait, per email and network. A browser that has logged in before has a count of its own, so strangers cannot slow it down. Codes from the phone have one count for all unknown browsers of a person, whatever network they are in, because there are only a million of them.

## What else was possible

- **Locking the account.** See above.
- **Counting per address only.** Somebody with many addresses could go on for ever.
- **A captcha.** Another company, and a nuisance for the right people.

## The price

Somebody with many networks can still delay a login from a *new* browser. That is accepted: a count that nobody can use up would be no limit.
