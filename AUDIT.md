# Audit

Written on 23 December 2026 before any change, from reading all code, running the demo, and probing the api with throwaway tests. "Seen" means it was reproduced; "read" means it follows from the code.

Status is updated as findings are fixed. Severity: **critical** (data exposed or lost for sure), **high** (wrong money, or an easy attack), **medium** (wrong in a plausible situation), **low** (rough edge).

## Security

| # | Severity | Where | What, and how to reproduce | Plan | Status |
|---|---|---|---|---|---|
| S1 | High | `core/merchant.ts` `stripNoise` | One row of text such as 60 × `X` followed by `!` freezes the api: the pattern for masked card numbers backtracks exponentially. 38 letters take 0.5 s, every 10 more about 100 times as long. Seen | Linear pattern, cap text length | fixed |
| S2 | High | `auth/auth.service.ts` | The login limit counts failures after the slow password check. 25 wrong logins sent at once all get 401, none 429. Seen | Count the attempt before checking | fixed |
| S3 | Medium | `household/accounts.service.ts`, `ledger.writer.ts` | A rule made on a hidden row is shown to the partner when both know the shop, with its amount range: "Migros, CHF 360 to 540". That gives away a hidden purchase. It also sorts the partner's imports. Seen | Rules from non-shared rows stay with their author | fixed |
| S4 | Medium | all inputs, imports | A NUL character in a search, a name, or a CSV cell gives a 500. Seen | Refuse it in requests, remove it in files | fixed |
| S5 | Medium | dependencies | `pnpm audit`: 2 high advisories, `effect` and `mysql2`, both only inside the Prisma command line, never loaded by the running api. Seen | Override to patched versions | fixed |
| S6 | Low | `ledger.writer.ts` `setVisibility` | Check and change are separate steps, so a row can become hidden and a transfer at the same moment. Read | Do both under one lock | fixed |
| S7 | Low | `auth/session.ts` | Without `SESSION_SECRET` the api starts and fails at the first login. Read | Refuse to start | fixed |
| S8 | Low | `auth/rate-limit.ts` | Behind the proxy every visitor has the same address, so 30 failures block everybody for 15 minutes. Old entries are never removed. Read | Remove old entries. The address needs a decision about the proxy at deployment | fixed |
| S9 | Low | `accounts.service.ts` `create` | Adding an IBAN the partner has privately is refused, which confirms that it exists in the household. Read | Accepted: needs the exact IBAN, and allowing it would count money twice | accepted |
| S10 | Low | `import.controller.ts` | 20 files × 10 MB are held in memory at once. Read | Limit the whole request | fixed |

Checked and fine: argon2 with equal time for unknown emails; HttpOnly and SameSite=Strict cookie, signed and compared in constant time; logout ends all sessions; custom header against forged requests; household and viewer checks on every route; 404 for foreign ids; DTDs refused in XML; no text in logs; CSP without foreign sources or inline scripts; host check of the server; body and file limits; secrets created per checkout with mode 600 and ignored by git.

## Bugs

| # | Severity | Where | What, and how to reproduce | Plan | Status |
|---|---|---|---|---|---|
| B1 | High | `core/camt.ts` | A camt.053 amount with three decimals, `12.500`, is read as CHF 12’500. The format allows it. Seen | Read XML amounts strictly as decimals | fixed |
| B2 | High | `core/dedupe.ts` | Banks reuse references (standing orders, QR bills). February imported first, then January to March: January is taken for February, so January is missing and February is there twice. Seen | The date is part of the comparison | fixed |
| B3 | High | `imports/import.service.ts` | Two people import the same camt file for the joint account at the same time: both see an empty account. CSV is protected by accident. Read, then seen while fixing: six imports at once stored every row six times | One change per household at a time | fixed |
| B4 | Medium | `core/csv.ts` `readCsv` | One opening quote without an end swallows the rest of the file; the preview says "1 line left out". Seen | Treat a quote without an end as an ordinary character | fixed |
| B5 | Medium | `core/csv.ts`, `camt.ts` | Rows in EUR are imported and added up as if they were CHF. Seen in code | Leave them out and say so | fixed |
| B6 | Medium | `core/camt.ts`, `import.service.ts` | camt files in ISO-8859-1 lose their umlauts; `B&#228;ckerei` stays as it is. Seen | Read the declared encoding, decode number entities | fixed |
| B7 | Medium | `core/transfers.ts` `cardForBill` | Card imported for January and December only: the March bill counts as covered although no purchase is there, so spending is missing. Read | Look for purchases in the weeks before the bill | fixed |
| B8 | Medium | `ledger.writer.ts` `notTransfer` | A card bill marked as a transfer and back is never linked to its card again, so bill and purchases both count. Read | Card bills go back to automatic matching | fixed |
| B9 | Medium | bills, savings, check-in services | Double clicks and two people at once: the same bill is confirmed three times, two experiments run in one category, both pick their own list to rate, a second account gives a 500. Partly seen | One change per household at a time | fixed |
| B10 | Medium | `household.tsx` | "Forget" is offered for the partner's rules and then always fails. Read | Offer it for own rules only | fixed |
| B11 | Medium | `use-keys.ts` | Holding Enter in the review accepts group after group; holding 1 rates everything. Read | Ignore repeated keys except arrows | fixed |
| B12 | Medium | `row-dialog.tsx`, `review.tsx` | Whether a row is the partner's is guessed from the account name. An account called "Salary" is described as "an account you both use". Read | The api says whose it is | fixed |
| B13 | Low | `core/money.ts` | `5.-` is read as minus 5, `5.--` not at all. Seen | Handle the Swiss way of writing | fixed |
| B14 | Low | `core/dates.ts` | Year 0026 or 9999 is a valid date and moves the first month. Read | Accept 1970 to 2099 | fixed |
| B15 | Low | `bills.service.ts` `answerWorth` | "Still worth it?" can be answered for any bill and would overwrite a finished check-in answer. Read | Subscriptions only | fixed |
| B16 | Low | ledger | Splits may have mixed signs or be zero, a rule may have min above max. Seen | Refuse | fixed |
| B17 | Low | `core/simulate.ts` | A saved scenario with the bill id `__proto__` breaks What if for both. Read | Only own keys | fixed |
| B18 | Low | import undo | Undoing the first of two overlapping imports also removes rows the second file contained. Read | Accepted: importing the second file again brings them back. Say so in the dialog | fixed |

## Code quality and speed

| # | Severity | Where | What | Plan | Status |
|---|---|---|---|---|---|
| Q1 | Medium | `bills.service.ts` `contracts` | Quadratic search: 5.6 s for the bills page with 20’000 rows, everything else below 0.5 s. Seen | Look up once | fixed |
| Q2 | Low | several | Lists per key are built by copying them for every row (`[...old, row]`), in six places | One helper | fixed |
| Q3 | Low | `savings.tsx`, `core/categories.ts` | "Where the money may go" exists twice, with different contents | Use the one in core | fixed |
| Q4 | Low | `review.service.ts` | One method builds suggestions, questions, and groups | Split into steps | fixed |
| Q5 | Low | `strings.ts` | Words and helpers nobody uses | Remove | fixed |

## Interface

| # | Severity | Where | What | Plan | Status |
|---|---|---|---|---|---|
| U1 | High | What if, 1024 px | The main number is cut off and the page scrolls sideways by 31 px | Size the number by its column | open |
| U2 | Medium | Rows, dialogs, 360 px | Long shop names are cut in the list without another way to read them at a glance | Wrap to two lines | open |
| U3 | Medium | Review, phone | Three rows show the same start of the bank text, `TWINT ZAHLUNG HO…`; the part that differs is cut off | Show the end, or wrap | open |
| U4 | Low | Bills, all sizes | "No" is 41 px wide; the "Look" switch is 42 px high inside its border | 44 px | open |
| U5 | Medium | What if | Emptying an amount field keeps the old amount in the result | Treat empty as not entered and say so | fixed |
| U6 | Low | Import | A statement IBAN is not remembered when an existing account without IBAN is picked, so the question returns every month | Save it | fixed |

More interface findings are added in step 6, where every screen gets its own list.
