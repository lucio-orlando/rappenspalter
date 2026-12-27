# Audit

What was found by looking for it, and what became of it. Paths are those of that day.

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
| U1 | High | What if, 1024 px | The main number is cut off and the page scrolls sideways by 31 px | Size the number by its column | fixed |
| U2 | Medium | Rows, dialogs, 360 px | Long shop names are cut in the list without another way to read them at a glance | Wrap to two lines | fixed |
| U3 | Medium | Review, phone | Three rows show the same start of the bank text, `TWINT ZAHLUNG HO…`; the part that differs is cut off | Show the end, or wrap | fixed |
| U4 | Low | Bills, all sizes | "No" is 41 px wide; the "Look" switch is 42 px high inside its border | 44 px | fixed |
| U5 | Medium | What if | Emptying an amount field keeps the old amount in the result | Treat empty as not entered and say so | fixed |
| U6 | Low | Import | A statement IBAN is not remembered when an existing account without IBAN is picked, so the question returns every month | Save it | fixed |

### Every screen, two rounds

Looked at 360, 390, 768, 1024, and 1440 px, light and dark, at 200 % zoom, with the normal demo, a household where every name and amount is as long as it gets, and an empty one. The weakest points per screen, the fix, and what I left. A dash means that I looked and left it.

| Screen | Weakest points | Now |
|---|---|---|
| Month | Chart flat on a phone. "On 10 November and 11 November". Two links under the list squeezed. Focused link hidden behind the bottom bar. Seven-digit amounts push the page | All fixed |
| Rows | Long names cut (U2). Only the first 100 rows were added up. Name column too narrow on a desktop. No way to look at a year. Focus hidden behind the bottom bar | All fixed |
| Row and contract dialogs | Long account names push the content out. Close button far from the thumb. Long shop names in buttons. Contract cost squeezes the name. Notice and unit in two fields | First, third, and fourth fixed; second and fifth – |
| Review | Bank text cut (U3). Long shop name fills the screen. On a phone on its side the button bar covers the categories. Empty state led nowhere. The scrolling list shows half a row, which says that there is more | Four fixed, last – |
| Savings | Values at zero drawn over the month names. "That is a good sign" with no data at all. No way to import from there. Pages get long with many experiments. Long category names in the sum wrap | First three fixed, the others – |
| Bills | Numbers over the neighbouring column on a phone. "No" too small (U4). Names used half of the row although the rest was empty. Two empty messages at once. Cost and name collide with long names | All fixed |
| What if | Number cut off at 1024 px (U1). Bar at the bottom in four lines at 360 px, and in the way on a low window. Chart flat on a phone. Empty state led nowhere. Buttons for scenarios narrower than 44 px | All fixed |
| Import | With no account yet, "A new account" had to be opened first. File names cut. Column menus cut at 360 and 768 px. Sample rows cut. A heading level skipped | All fixed |
| Household | Jumps while loading (shift 0.19). Account name squeezed by its date. Empty list without a word. Switch below 44 px (U4). Rules and accounts loaded one after the other | All fixed |
| Check-in | Account name squeezed by its state. Last goal had to be remembered. Long shop name fills the screen. Focus hidden behind the bar in the sorting step. "Finish without a goal" next to "Back" looks alike | Four fixed, last – |
| Login | Fits everywhere. Email and password come after the demo buttons, only in demo mode | – |
| Letter (new) | Languages broken in the middle of a word at 360 px, caused by my own fix for long names. Text area taller than a small window. Placeholders easy to miss: hint below the letter. Copy needed an answer. Printing printed the page around it | All fixed |

The checks stay in the browser tests (`7-extremes.spec.ts`): every screen at seven sizes for three households, nothing cut, no short word broken, nothing below 44 px, no words over each other in pictures, no jumps while loading, and a walk with Tab through every control. `8-first-evening.spec.ts` plays a first evening on a phone.

## Final review of my own changes

Read as a stranger would, from the first commit of the day to the last.

| # | Severity | Where | What, and how to reproduce | Status |
|---|---|---|---|---|
| R1 | Medium | `ledger.controller.ts` export | With a category chosen, a split purchase also exported its parts in other categories, so the file did not add up to the total on the screen. Seen | fixed |
| R2 | Medium | `overview.service.ts` | A claimed double charge was shown only in its own month, so the refund was forgotten a month later. Seen | fixed |
| R3 | Low | `zod.pipe.ts` | A request with 300’000 nested brackets gave a 500: my check for unstorable text also walked through fields that nobody reads. Seen | fixed |
| R4 | Low | `toast.tsx`, `check-in.tsx` | "Undo" in a message was 40 px wide; the finished check-in jumped while loading. Found by the new checks | fixed |

A second, separate review of the same changes found six more, none critical or high:

| # | Severity | Where | What, and how to reproduce | Status |
|---|---|---|---|---|
| R5 | Medium | `ledger.writer.ts`, `import.service.ts` | "Always" on a hidden row also sorted the partner's own rows and joint rows, and the api named the rule as the reason. Seen | fixed |
| R6 | Medium | `import.service.ts` | A camt file put into the wrong account by mistake taught that account its IBAN. Undo did not take that back, so every later file went there too. Seen | fixed |
| R7 | Low | `ledger.writer.ts` | Undo of a category, clicked late, showed a row again that was hidden in between; undo of "shared" left a rule with amounts visible. Seen | fixed |
| R8 | Low | `prisma.service.ts` | Ten or more households changing something at the same moment used up all database connections. Seen with 14 | fixed |
| R9 | Low | `core/doubles.ts` | A double charge that was refunded silenced that shop and amount for good. Seen | fixed |
| R10 | Low | `relink.ts` | The joint account pays a partner's card, and all purchases on it are hidden: the bill counts as covered, so the partner can tell that purchases exist. Read | accepted: the bill is on the joint statement anyway, and not covering it would count the money twice |

## A second look at the login

Found after the setup was built. Until then there was only invented data. All six were fixed on 23 December 2026.

| # | Severity | Where | What | Plan | Status |
|---|---|---|---|---|---|
| L1 | High | `scripts/db.mjs` | The database password is `rappen` in every installation. Any program or user on the computer can read all rows, hidden ones too. Read | Random password per installation, also for existing ones | fixed. Programs running under the same Mac account can still read `.data/` |
| L2 | Medium | `auth/session.ts` | A login lasts 14 days without a break. At a shared computer the partner can open what is hidden. Read | End it after 15 minutes without activity, unless asked to stay | fixed |
| L3 | Medium | `auth` | A password cannot be changed. Read | Change it in Household, which ends all other sessions | fixed |
| L4 | Low | `app.ts` | The api answers under any host name, only the web address refuses. Seen | Refuse there too | fixed |
| L5 | Low | `auth/rate-limit.ts` | The login limit is forgotten at a restart, and somebody can lock another person out for 15 minutes. Read | Keep it in the database, slow down instead of blocking | fixed. Somebody who keeps trying without a break can still make the other person wait up to a minute at a time |
| L6 | Low | cookie | Cookies on `localhost` also reach other local apps on other ports. Seen | An address of its own | fixed: `rappenspalter.localhost` |

## An attack before it goes public

On 27 December 2026 the finished branch was attacked on purpose: as a stranger, with a stolen session, with a known password, and as a curious partner. Afterwards the fixes were attacked too. The real containers and a real network were not part of it.

| # | Severity | What | Status |
|---|---|---|---|
| P1 | High | Whoever reads the mail got five new tries at the phone code with every new password, without an end. Seen | fixed: about 28 a day |
| P2 | High | An open session and the password were enough for the same, and to throw the owner out. Seen | fixed: a new password needs the phone |
| P3 | High | `new-secret` that broke off, and then the command it recommended, made both phones and all recovery codes worthless. Seen | fixed |
| P4 | Medium | After storing a password more strongly, the old weak hash stayed in the database. Seen | fixed |
| P5 | Medium | Many logins at once also kept known browsers out. Seen | fixed: they go first |
| P6 | Medium | Strangers could push important events off "Login and security". Seen | fixed |
| P7 | Medium | Guessing the password at an open session left no trace. Seen | fixed: five end it, with a mail |
| P8 | Low | A fresh stolen session could go back into the setup and invite without the password. Seen | fixed |
| P9 | Low | A restore that failed late left the app closed without saying so, and brought invitations back. Seen | fixed |
| P10 | Low | The log of the server, and very slightly the time, showed who has an account. Seen | fixed. The rest of the time difference was about 0.01 ms on one computer |
| P11 | Low | Some commands could bring a new version without a backup first, or report success with a file missing. Read and seen | fixed |
| P12 | Low | Somebody can test whether an account number they already know is private in the app. Seen | accepted, see the [log](decisions/log.md) |

No hidden row, shop or amount reached the partner in any reading route, filter or export, and no answer told a hidden row from one that does not exist.
