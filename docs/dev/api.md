# The api

What the page talks to. It is made for this page and changes with it, so there is no version and no promise for other programs. Everything is JSON under `/api`.

## Trying it

With `pnpm demo` running, this logs in as Lea and asks for a month:

```
curl -c cookies.txt -H 'x-rappen: 1' -H 'content-type: application/json' -d '{"email":"lea@example.com"}' http://127.0.0.1:4711/api/auth/demo
curl -b cookies.txt http://127.0.0.1:4711/api/overview/2026-11
```

- **The login is a cookie.** It holds a random secret, and the server stores only its fingerprint. There are no tokens and no keys for the api.
- **Everything but `GET` needs the header `x-rappen: 1`.** Another website cannot send it, so it cannot make your browser change something.
- **It answers only under its own address.** Any other name gets 403.
- **Amounts are whole Rappen,** negative when money goes out. Days are `2026-12-10`, months `2026-12`.
- **The types of all answers** stand in [`dto.ts`](../../packages/core/src/dto.ts).
- **What you may not see answers 404,** exactly like something that does not exist.

"Open" means without a login. "Halfway" means after the password, before the phone. Where nothing is said, a complete login is needed.

## Login

| Route | What it does | Who |
|---|---|---|
| `GET /auth/options` | What the login page has to know: does anybody live here yet, is it a demo, can it send mail | Open |
| `GET /auth/session` | Is this browser logged in, and what is still missing | Open |
| `POST /auth/login` | Email and password | Open |
| `POST /auth/code` | The code from the phone, or a recovery code | Halfway |
| `POST /auth/demo` | Logs in as an invented person. Only in a demo. | Open |
| `POST /auth/forgot` | Asks for a link by mail. The same answer for every email. | Open |
| `POST /auth/reset` | A new password, with the secret from the link | Open |
| `POST /auth/leave` | Ends the login in this browser | Open |
| `POST /auth/logout` | Ends all logins of this person | Logged in |
| `POST /auth/active` | Somebody touched the page, so the 15 minutes begin again | Logged in |
| `PUT /auth/password` | Another password. Needs the old one, and the phone if there is one. | Logged in |
| `PUT /auth/language` | The language of this person | Logged in |
| `GET /auth/me` | Who is logged in, and the partner | Logged in |
| `GET /auth/safety` | Open logins, and what happened | Logged in |
| `DELETE /auth/sessions/:id` | Ends one of your own logins | Logged in |
| `POST /auth/second-step/start` | A new key for the authenticator app | Halfway or logged in |
| `POST /auth/second-step/confirm` | The first code from it. Gives the recovery codes. | Halfway or logged in |
| `POST /auth/second-step/codes` | New recovery codes | Logged in |
| `POST /auth/second-step/off` | Turns it off. Not on a server. | Logged in |

## Setup

| Route | What it does | Who |
|---|---|---|
| `POST /setup` | The first household. Only while nobody lives here, on a server with the setup code. | Open |
| `POST /setup/join` | The partner joins with their code | Open |
| `POST /setup/invite` | A new code for the partner | Logged in |
| `DELETE /setup/invite` | Takes it back | Logged in |
| `PUT /setup/step` | Where the setup goes on | Logged in |

## Household

| Route | What it does |
|---|---|
| `GET /months` | Which months and years have bookings, and which months you have finished |
| `GET /accounts` | Your own accounts and the joint ones |
| `POST /accounts` | A new account |
| `DELETE /accounts/:id` | Deletes one without bookings |
| `GET /categories` | All categories, in your language |
| `POST /categories` | A new category or subcategory |
| `PUT /categories/limits` | Monthly limits |
| `PUT /categories/:id` | Another name |
| `PUT /categories/:id/hidden` | Hides it, or shows it again |
| `GET /rules` | What the app has learned |
| `PUT /rules/:id` | Another category for a rule |
| `DELETE /rules/:id` | Forgets it |

## Bookings

| Route | What it does |
|---|---|
| `GET /transactions` | A list with its totals, 100 at a time. See [filters](#filters). |
| `GET /transactions/export` | The same list as a CSV file, all of it |
| `GET /transactions/:id` | One booking |
| `GET /transactions/:id/affected` | How many others a new rule would change |
| `POST /transactions/category` | Another category, for these or for the shop from now on |
| `PUT /transactions/:id/splits` | Splits one into parts |
| `POST /transactions/visibility` | What the partner sees: everything, the total only, or nothing |
| `POST /transactions/paid-for` | Who a purchase was for, for shared costs |
| `POST /transactions/transfer` | These are transfers between own accounts |
| `POST /transactions/not-transfer` | These are not |
| `POST /transactions/:id/peer` | Names the other half of a transfer |
| `POST /transactions/:id/double` | The answer to "Was this charged twice?" |
| `GET /transactions/sort-again` | What could go to a better category since the app knows more shops |
| `POST /transactions/sort-again` | Moves them |
| `POST /transactions/undo` | Takes a change back, with what that change had answered |

### Filters

`GET /transactions?month=2026-11&type=spending&min=5000`

| Filter | What it takes |
|---|---|
| Period | `month` as `2026-11` or `2026`, or `from` and `to` as days |
| Place | `category` (an id, or `none`), `merchant`, `tag`, `account` (an id, or `partner`) |
| Kind | `type`: `spending` or `income` |
| Size | `min` and `max` in Rappen, without a sign |
| Text | `q` |
| Order | `sort=amount` for the largest first, `page` from 0 |

## Import and review

| Route | What it does |
|---|---|
| `POST /imports/preview` | Reads files and says what would happen. A real import that is rolled back. |
| `POST /imports` | Imports them |
| `GET /imports` | Your last 20 imports |
| `DELETE /imports/:id` | Takes one back |
| `GET /review` | Shops that still need an answer, with suggestions |

Files are sent as `multipart/form-data` in the field `files`, at most 20. The field `plan` holds a JSON list with an account for each file, and the columns if it is a CSV.

## Month, year and trends

| Route | What it does |
|---|---|
| `GET /overview/:month` | Everything the page Month shows |
| `GET /years/:year` | A year against the one before |
| `GET /trends` | All categories over 6, 12 or 24 `months` |
| `GET /trends/:id` | One category, with its shops |

## Check-in

| Route | What it does |
|---|---|
| `GET /check-ins/:month` | Where you are, and what both said once both are done |
| `POST /check-ins/:month/step` | Goes on to a step |
| `POST /check-ins/:month/ratings` | Was it worth it: 2 yes, 1 meh, 0 no |
| `POST /check-ins/:month/finish-rating` | Done rating |
| `POST /check-ins/:month/goal` | A goal for next month |

## Bills and savings

| Route | What it does |
|---|---|
| `GET /bills` | Regular bills, what comes next, and contracts |
| `POST /bills/decision` | Is this a regular bill or not |
| `POST /bills/worth` | Is a subscription worth it |
| `POST /bills/contracts` | A new contract |
| `PUT /bills/contracts/:id` | Changes one |
| `POST /bills/contracts/:id/cancelled` | It is cancelled, or not after all |
| `DELETE /bills/contracts/:id` | Deletes one |
| `GET /savings` | Suggestions, and what is being tried |
| `POST /savings/experiments` | Try one |
| `POST /savings/experiments/:id/stop` | Stop |
| `POST /savings/experiments/:id/exclude` | Leaves out an unusual month |
| `POST /savings/decline` | Not this one. It stays away for six months. |

## Looking ahead

| Route | What it does |
|---|---|
| `GET /forecast` | The next twelve months |
| `PUT /forecast` | Salaries and a usual month |
| `GET /goals` | Savings goals, and when each is reached |
| `POST /goals` | A new goal |
| `PUT /goals/:id` | Changes one |
| `DELETE /goals/:id` | Deletes one |
| `GET /simulator` | What "What if" begins with, and saved ones |
| `POST /simulator/scenarios` | Saves one |
| `PUT /simulator/scenarios/:id` | Changes one |
| `DELETE /simulator/scenarios/:id` | Deletes one |

## Tags and shared costs

| Route | What it does |
|---|---|
| `GET /tags` | All tags with their totals |
| `POST /tags` | A new tag |
| `PUT /tags/:id` | Another name |
| `DELETE /tags/:id` | Deletes it. The bookings stay. |
| `GET /tags/:id/candidates` | Bookings of a period that could get it |
| `POST /tags/:id/rows` | Adds and removes bookings |
| `GET /shared-costs` | Who paid what, and what is open between the two |
| `PUT /shared-costs/rule` | Half each, or by salary, from a day on |
| `POST /shared-costs/rule/undo` | Takes back that sharing began |
| `DELETE /shared-costs/rule` | Stops sharing |
| `PUT /shared-costs/each-own` | Categories that each pays for themselves |
| `POST /shared-costs/settled` | One gave the other money |
| `DELETE /shared-costs/settled/:id` | Deletes that |

## Health

| Route | What it does | Who |
|---|---|---|
| `GET /health` | Is the api up. For Docker and the scripts. | Open |

## Errors

An error is a code, and never a sentence: `{"code":"name-taken"}`. The page has the words, in five languages.

| Code | Status | When |
|---|---|---|
| `invalid` | 400 | Something in the request does not fit. With 403: the wrong address. |
| `code-wrong` | 400 | The code for the partner does not work |
| `setup-code-wrong` | 400 | The setup code of the server does not work |
| `phone-code-wrong` | 400 | The code from the phone does not work |
| `password-wrong` | 400 | The current password is wrong, while changing something |
| `proof-needed` | 400 | This needs the password or the phone again |
| `password-weak` | 400 | Too short, or too easy to guess |
| `link-wrong` | 400 | The link for a new password is old or used |
| `login-failed` | 401 | Email and password do not match |
| `signed-out` | 401 | No login, or not a complete one |
| `password-outdated` | 403 | Right, but too weak for a server. "Forgot your password?" leads on. |
| `not-found` | 404 | Not there, or not yours to see |
| `name-taken` | 409 | There is one with this name |
| `email-taken` | 409 | Somebody uses this email |
| `transfer-is-shared` | 409 | A transfer cannot be hidden |
| `already-running` | 409 | Something is being tried in this category already |
| `not-ready` | 409 | An earlier step of the check-in is missing, yours or your partner's |
| `balance-changed` | 409 | What is open between the two has changed in the meantime |
| `too-late-to-undo` | 409 | Something has changed since, so it cannot be taken back |
| `file-too-large` | 413 | More than fits, see [Importing](configuration.md#importing) |
| `splits-do-not-balance` | 422 | The parts do not add up |
| `import-not-ready` | 422 | A file still needs an answer |
| `baseline-too-short` | 422 | Too few months to compare with |
| `too-many-attempts` | 429 | Wait a moment |
| `unexpected` | 500 | A mistake in the app. The log knows the route. |
