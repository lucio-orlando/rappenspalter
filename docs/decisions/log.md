# Log of decisions

One line each: what, then why, in the order they were made. Some were replaced later, and say so. The ten that matter most are explained in [their own files](README.md).

## Stack
- **TypeScript 6, not 7.** typescript-eslint does not support 7 yet, and linting matters more here than compile speed.
- **Playwright pinned to 1.65.2.** It matches a browser build that was already on this machine, so tests need no download.
- **Packages younger than one day are refused** (`minimumReleaseAge`). Cheap protection against a hijacked release.
- **PostgreSQL in Docker Compose, with a fallback.** If Docker does not answer, the same PostgreSQL 18 runs from `node_modules` inside `.data/`. Docker did not answer on the build night, and restarting it would have touched another project.
- **Ports 4700 and 4701 for the household, 4710 and 4711 for the demo, 4712 for the database.** Rarely used; the next free one is taken if one is busy.
- **`pnpm demo` serves the production build.** It is what a user would get, and it starts faster than a dev server.
- **Stateless signed session cookie with a version number per user.** No session table, and logging out still ends every session. *Replaced on 24 December, see "A public server".*

## Data and logic
- **The import preview is a real import that is rolled back.** The preview can therefore never disagree with the import.
- **A card bill counts as covered generously.** If the card was imported for the billed time, the bill is never counted, because counting twice is worse than counting late.
- **A shop the app surely knows by name is never matched as a transfer.** Otherwise a CHF 50 refund could pair up with a CHF 50 gift. Banks, brokers, pension funds, cash and pay can be: the other side may be an account that is imported here. Words such as Miete or Ferien do not count, because people write them on their own transfers.
- **Two payments with varying amounts are not proposed as a bill in flexible categories.** Two visits to Ikea half a year apart are not a contract.
- **Small changes are noise.** "What changed" starts at CHF 40, a category suggestion at CHF 50 above usual.
- **Income has its own category kind**, next to fixed and flexible, so that salaries need no special case.
- **An excluded month extends the experiment by one month**, so a run always has three real ones.

## Privacy
- **Joint accounts are always shared.** The partner has the same bank statement anyway.
- **Transfers cannot be hidden and only shared rows are matched as transfers.** Otherwise the visible half would give away the hidden one.
- **The partner's own card bills are not shown.** Bill minus visible purchases would reveal the hidden sum.
- **The partner's accounts are not listed** in the household screen, and their imports neither.
- **The private total appears when both have finished rating.** That moment is what "closed" means.
- **Household numbers come from shared rows plus closed private totals.** Both people always see the same number.

## Check-in and savings
- **The "Still worth it?" question sits with the subscriptions.** The check-in only picks flexible purchases, and the suggestion "both rate no" needs an answer from somewhere.
- **A declined idea is stored as a declined experiment.** One table less.
- **One goal per month for both.** Whoever writes last replaces the earlier one.
- **Answers are final after "Finish rating".** Otherwise someone could change them after seeing the other side.
- **In the demo, Marco has already rated November,** so one login can reach the results.

## Design
- **The idea: squared paper from Swiss school notebooks.** Charts are squares filled in by hand, one square is a round amount, and the review fills one square per row.
- **Familjen Grotesk for everything.** Characterful, open, self-hosted, and with tabular figures.
- **Text navigation without icons.** Six words are quicker to read than six symbols.
- **On a phone, Import and Household sit at the top.** They are used once a month; the thumb zone belongs to the six main screens.
- **Log out is in the header of every screen.** At the end of Household nobody found it. On narrow phones the coin alone stands for the name, so that it fits.
- **"Not a bill" hides behind one switch per list.** Ten small links would shout louder than the bills.

## Ten ideas, and the five that were built (23 December 2026)
Ranked by money or time saved in a year against the effort, and by how well they fit ten minutes a month.

| Rank | Idea | Saves | Effort | Verdict |
|---|---|---|---|---|
| 1 | **Charged twice?** Same shop, same amount, within three days | Money, directly | Small | **Built** |
| 2 | **Cancellation letter**, ready to print, from the contract's own dates | Money and 20 minutes each time | Small | **Built** |
| 3 | **A year in one file** for the tax return: rows by year, true totals, CSV | An evening a year | Small | **Built** |
| 4 | **Last month's goal comes back** in the month and in the next check-in | Makes the goal worth setting | Small | **Built** |
| 5 | Reminder to compare health insurance before 30 November | Money, once a year | Small | Not now: one fixed date for one country, better as a contract |
| 6 | What is safe to spend until the next salary | Little | Medium | No: turns the ritual into daily tracking |
| 7 | Who paid more for shared things | Time, some peace | Medium | **Built** later the same day, as "Between you". First it was a no, because it needs a rule of fairness only the couple can set. Now they set it, and it is off until they do |
| 8 | Is the reserve pot on track | Some | Medium | No: needs the balance of an account nobody imports |
| 9 | Alert for new subscriptions after a free trial | Money | Medium | Partly there: found as a regular bill after three payments |
| 10 | Receipts attached to rows | Time, rarely | Large | No: photos are private, heavy, and need storage |

- **A double charge is a question, never a claim.** Two tickets for two people look the same. A shop where it happened before is not asked about again, unless that one was refunded.
- **"Ask for it back" stays until the refund is in the rows.** Nobody has to remember to tick it off.
- **Double charges are searched in shared rows only.** A pair with a private half would tell the partner that it exists.
- **The letter comes in German, French, Italian, and English.** Swiss companies expect their own language. It is built in the browser, nothing is stored.
- **The export contains exactly what the person sees on the screen**, including their own private rows, which are marked, so it is clear before the file is passed on.
- **With a category chosen, the file holds only that part of a split purchase,** so it adds up to the total on the screen.

## Decided while hardening (23 December 2026)
- **One change per household at a time.** Every request that changes something waits for the one before it. Two people and double clicks cannot decide on the same old state, and a new endpoint cannot forget it. Reading never waits.
- **A rule learned from a private row stays private.** It sorts only its owner's accounts, and changes no row that is already shared. Otherwise "Migros, CHF 360 to 540" gives the purchase away.
- **Rows in another currency are left out, and the import says how many.** Adding euros to francs would make every sum wrong, and there is no exchange rate here.
- **A card bill on the joint account shows whether its card was imported,** even when every purchase on it is hidden. Hiding that would count the money twice. A card for surprises is better paid from one's own account.
- **An IBAN learned from a file is forgotten with that import,** so a file put into the wrong account can be corrected.
- **The date belongs to a bank reference.** Banks use the same reference every month for standing orders and QR bills.
- **Years outside 1970 to 2099 are errors.** One mistyped year would stretch every overview.
- **Text is never cut.** Long names wrap, and a long amount gets smaller, so there is nothing to hover over on a phone.

## Setup (23 December 2026)
- **`pnpm start` is your own household, `pnpm demo` stays the demo.** Two databases, two addresses, two logins. Real and invented money never meet.
- **`pnpm clean` leaves the household alone.** It used to delete everything, which was fine for a demo and terrible for real data. `--everything` does it on purpose.
- **The first visitor creates the household, then the door is gone (404).** Right for an app on one's own computer. On a server, somebody else could be first.
- **The partner exists from the first evening, but joins with a code.** So nobody ever knows the other's password. The code works once, for seven days, only its hash is stored, and five wrong ones cause a pause.
- **Seven steps, one topic each.** Only the first two are needed, everything else can wait. The place is kept on the server, for each person.
- **An account can be removed while it is empty.** With rows, the import has to be undone first, so nothing disappears by accident.
- **No password reset** at first, because there was no safe way without mail. Replaced on 24 December, see "A public server".
- **The salary comes after the first file,** because then the app can offer the one it found and knows a usual month. Each person is asked only for their own. Skipping it changes nothing.

## Login (23 December 2026)
- **Still a signed cookie, no JWT.** One server, and page scripts must never be able to read the login. *The signature is gone since 24 December: the cookie holds a random number, and the database its fingerprint.*
- **15 minutes without activity end a login.** The page asks a minute before. Only clicks, keys and scrolling count, not the data a page loads by itself. The server waits two minutes longer than the page, because activity is reported once a minute.
- **"Stay logged in" means 14 days and is never made longer.** The demo always stays, since its people are invented.
- **The timeout ends this browser's login, "Log out" ends all of them.** Forgetting a tablet at home should not end the evening on the laptop.
- **A new password needs the old one** and ends every other session. Wrong tries are counted apart from the login, so nobody gets locked out there.
- **Every installation makes its own database password**, in `.data/db-password`, readable for its owner only. Existing databases get one at the next start. It protects against other users and programs without access to these files, not against programs of the same user.
- **The api answers only to the names of this computer.** A server adds its own with `ALLOWED_HOSTS`.
- **Wrong tries slow down, they lock nobody out.** Five are free, then there is a wait of 15, 30, and at most 60 seconds before each one. Kept in the database, under scrambled keys, because people mistype passwords into the email field. A minute at most, or one person could lock the other out on purpose.
- **The app lives at `rappenspalter.localhost`.** Browsers send cookies to every port of a host, so on `localhost` every other local app got the login. The name needs no installation. The old addresses lead there and delete old logins.

## Columns of a CSV file (23 December 2026)
- **Show the bookings, ask nothing.** The first version had one dropdown per column, 15 for a UBS export. Now the app shows how it understood the first rows, and questions only come up after "Something is wrong". There is one question per topic, not per column.
- **The first description names the shop or person, the others are details.** With all of them in the name, the transaction number made a new shop out of every row, so nothing could be learned and no regular bill was found. In "Shop; street; card" only the first part that is a name counts.
- **The booking date wins** over the value date, and both win over "Abschlussdatum".
- **The UBS layout is known from its column names only.** The rows in the tests are invented.

## Categories (23 December 2026)
- **Invested is a kind of its own, next to spending and income.** Money for an ETF, shares or pillar 3a is still there, so it stays part of what was kept: "CHF 500 of that is invested". A sale is no income. Only buying and selling belong there; fees are spending and dividends are income.
- **Invested money is in no bill, idea, experiment or "What if",** and is not asked about as a double charge. Most known brokers and pillar 3a apps are sorted by themselves, others are asked about or learned with "Always for ...". If the other account is imported too, it stays a transfer.
- **A private investment still counts as private spending.** The partner is promised the total of private rows. Leaving some out would make that number wrong, and saying why would give the row away.
- **Own categories belong to both people,** and either can change them, like the totals they are made of. A name is therefore never private, and the screen says so.
- **Categories are hidden, not deleted.** Old months keep their numbers. New rows are not sorted into a hidden one, also not by a rule. If only the subcategory is hidden, a known shop goes to its category, otherwise the row comes to Review.
- **The kind of a category cannot be changed later,** because that would rewrite every past month. Hide it and add a new one.
- **One level of subcategories, and nobody is asked for them.** Every calculation uses main categories only (`HouseholdService.view` adds them up in one place). The parts show up in Rows, when the category is open, and in the CSV as "Travel: Hotel".
- **Own names are written exactly as somebody chose them,** also inside a sentence. "bello" is not Bello.
- **The whole tree is there from the start:** 29 categories with 182 subcategories. The suggestions are gone, since what they offered exists now. Households that were there get the tree with the next start: what they made with the same name in the same place becomes the standard one, with its rows and rules, and nothing else of theirs changes.
- **How to change the standard categories:** the tree is in `packages/core/src/categories.ts`, the other languages in `category-names.ts`. Keys never change. The English names are in every database too, so a new category or another English name needs a migration, or every household looks as if it had renamed it. A correction in another language does not.
- **A migration that has run is never edited.** The one for the tree has its own copy of names, and its test (`category-tree-migration.test.ts`) a frozen one. A second, small test compares a household after all migrations with the tree of today. It fails when somebody forgets the migration.

## Picking a category (23 December 2026)
- **One picker everywhere, no dropdown.** Rows, split, filter, savings and Review use the same one.
- **Two levels in one window, so that 200 feel like 30.** First only the categories. An arrow on one says that it opens its subcategories, one without an arrow is picked at once. Inside, the first and widest choice is the category itself ("Groceries, in general"), already marked: whoever does not care about subcategories taps twice or presses Enter twice. The search takes a category in one go.
- **The picker opens at the subcategories only when one of them is chosen.** With "Groceries" chosen it opens at the categories: whoever comes to correct it mostly wants another one, and would have to go back first.
- **Escape takes one thing back at a time:** the search, the level, the window. The window keeps its height, so nothing jumps under the finger.
- **The search knows common words,** in every language: "tanken" or "essence" lead to Car and motorbike: Fuel. A name typed in full comes first of all, and a name comes before another word for something.
- **What is missing can be added while sorting,** as a category of its own, or inside a category as a subcategory of it. Not in the filter, where nobody wants a new one. A hidden one is not added twice: the picker says that it is hidden, and shows it again and takes it with one click.
- **A double click opens a category and picks nothing,** and Enter held down decides once. For a moment after a level opens, taps do nothing.
- **In Review, subcategories come only when asked for.** "More exactly" stands beside the question, where the bar at the bottom of a phone never covers it. Before, they unfolded with every category somebody pointed at, up to thirteen buttons that moved everything below. Accept takes the proposal as it is, also a subcategory.
- **In Review, one answer is for the whole shop, and a single row can go elsewhere.** Select the row and pick. "Accept" saves all of it in one step, with one Undo. Only the answer for the shop is remembered, never the exception.
- **Tags can be set in Review too,** for all rows of the shop or in the window of a single one. They are saved at once, and there is no message with Undo: it would lie over "Accept" on a phone, and the tag can be taken off where it shows.
- **The page of categories is folded,** one line per category with the number of its subcategories. The search opens what fits. Hidden ones stay on the page, after the others: behind a button nobody would find them again.
- **On a phone the search does not take the focus,** because the keyboard would cover the list.
- **Closing a window puts the focus back where it was.** Radix does this only for its own trigger buttons, so it was lost in every window of the app.

## Looking ahead (23 December 2026)
- **A salary is typed, not guessed.** The app offers the regular payments it sees, but a 13th or a new job is known only to the person. It is the net amount per payment, 12 or 13 times a year, the 13th in December.
- **Both see and change all numbers of the forecast,** also the salary of the other. A forecast for two needs both. The screen says so. The offered amounts come from shared rows only.
- **Typed income replaces the income from the imports,** it is never added to it. If one salary is missing, the screen says that this person counts as no income.
- **A usual month is the middle of the last six,** so a holiday or a new sofa does not change it. Confirmed yearly bills are taken out of it and come back in the month they are due. The number can be replaced by an own one, so the forecast works before the first import.
- **No interest, no gains, no rising prices.** Those would be guesses. "In 3 years" is the same year again and again.
- **The forecast starts with next month.** What is left of this month is not in it.
- **"Ahead" replaces "What if" in the navigation** and holds the forecast, the savings goals and "What if", because all are about the future and six places are the most a phone has room for.
- **The plan has a table of its own.** The household row is locked while anything changes, so writing to it waits for itself.

## All spending (23 December 2026)
- **The page for rows became "Spending" in the navigation,** instead of a second page with the same list. Income and everything are one click away.
- **Spending is counted as on Month:** with refunds, without income, transfers and invested money, so both show the same total.
- **Three filters are always there, the others behind "More filters".** What is active stays in sight as a button that removes it. Everything is in the address, so Back, reload and the CSV keep it.
- **Categories come first, then rows.** A click on a category goes one step deeper, to its subcategories.
- **The partner is one choice in the account filter,** "Shared by ...". Which of their accounts a row is on is not shown and since the review not even sent, also not in the CSV. Asking for it finds nothing.

## Languages (23 December 2026)
- **The language belongs to the person, not to the household or the browser.** Two people can read the same month in two languages. It is stored with the account, so it is there on every device.
- **English is the default** until somebody chooses. The app does not guess from the browser.
- **A language picked before the login moves to the account,** because it was a choice. Otherwise the account decides, not whoever used the browser before.
- **Standard names are stored in English and translated when read,** by their key. What people made themselves is translated by its name only for the names that were suggested before the tree, so "Fuel" under Transport still reads "Benzin". A renamed one stays as written.
- **What people write stays as written:** own categories, accounts, goals, experiments, scenarios. Guessing a translation would be wrong too often. A goal taken from an idea stays in the language it was chosen in.
- **Amounts and number format stay Swiss in every language.** Dates follow the language.
- **Tone:** one person is "du", "tu", "tú", both are "ihr", "voi", "vosotros", "vous". German has no ß, as in Switzerland. Texts avoid forms that assume a gender where the language allows it.
- **Choosing loads the page again.** Only the chosen language is downloaded, and no text can stay behind in the old one.
- **The letter starts in the language of the person** if that is German, French or Italian, otherwise in German. It can be changed there.
- **The CSV has its headings in the person's language.**

## What the app has learned (23 December 2026)
- **A page of its own.** The list grows with every shop, and Household is for settings. There it is one line that leads to it.
- **Up to 15 shops are a plain list, more are folded into their categories.** Search looks at shops and categories and always gives a plain list.
- **Changing a shop also moves the rows it has sorted,** and the window says how many. What somebody picked by hand stays. There is an Undo.
- **Only the person who taught a shop can change or forget it,** as before. The partner can look at it.
- **A private rule never moves a row the partner can see,** also when it is changed.
- **Forgetting takes older rules for the same shop and amounts with it.** Before, one of them came back.

## Tags (23 December 2026)
- **A tag is a name on whole rows, across categories,** such as "Italy". A row can have several. Not on parts of a split, which keeps it simple.
- **A period is tagged afterwards.** Nobody tags on the beach. "Add spending" lists the spending of those days. Fixed costs are not ticked, because rent would have come anyway.
- **Later imports are not tagged by themselves.** The app cannot know what belonged to the holiday. "Add spending" again shows only what is new.
- **Only spending can be tagged,** so a tag always adds up. A refund lowers it.
- **Both see the name, each sees the rows they may see.** The total can therefore differ between the two. In the year, tags count shared rows only.

## Limits (23 December 2026)
- **Only for flexible categories, one amount a month, the same for both.** Nobody can hold back on rent halfway through the month. Subcategories have none; their spending counts in the category.
- **Shown only when it matters:** from 80 % while the month runs, and when it is over. A row of green bars every day would be daily tracking.
- **Only this month and the one before.** Older months were lived without the limit.
- **Private spending is not in it,** and the window says so. Anything else would give it away.
- **Saved all at once or not at all,** and only the fields that were touched, so nobody overwrites the partner's.

## Savings goals (23 December 2026)
- **A goal has an amount, a month, and what is already put aside.** The last one is typed. The app cannot know which part of an account is meant for Italy, so it does not touch the balance.
- **Money is used once.** Goals share what the forecast leaves over, and the earliest month comes first.
- **No forecast, no verdict.** Then there is only the amount per month. What takes longer than ten years is "not in sight".
- **Goals never change the forecast.** The table of months only names a goal in its month.
- **Always "savings goal" in words,** because the goal of the check-in is something else.

## Between you (23 December 2026)
- **Off until the two choose how to share:** half each, or by salary, from a day on. The app has no opinion on what is fair.
- **Counted is shared spending on the own accounts.** The joint account counts as paid by both. Private rows never count, and the screen says so.
- **The share is stored as a number with its first day.** A raise counts from the day somebody chooses, and does not rewrite last year. The first day can be moved earlier; a later day starts a new way of sharing, or months that are settled would lose their base.
- **Exceptions in two places:** categories everybody pays alone, and "Who is it for?" on a row. The row wins. The categories have no first day, so a change also counts for the past, and the window says so.
- **"Settled" notes a payment, it does not close a month.** The balance is everything since the start minus everything settled, so a card file imported late still counts. The app moves no money.
- **If the balance changed while the window was open, it says so** and takes the new amount. So two people cannot note the same payment twice.

## Year in review (23 December 2026)
- **Finished months only,** and private totals only where Month shows them. Both see the same numbers.
- **Compared are only months both years have,** and at least three of them. Half a year against a whole one would always look like a saving.
- **What experiments proved stands beside what was kept, never on top.** That much less was spent; it is not extra money.
- **A link on Month, no seventh place in the navigation.** Six places are the most a phone has room for.

## Recognising shops (23 December 2026)
- **A list in the app, no service on the internet.** Bookings never leave the computer. One line per shop, in `packages/core/src/recognise/catalogue`.
- **"Sure" sorts, "ask" only proposes in Review.** A wrong category nobody notices is worse than a question. The bare word UBER is asked about: it can be a ride or food.
- **The longest words win, and a named shop wins over a general word:** UBER EATS is not UBER.
- **A payment to a person is never sorted because of the surname.** Names that people have, such as Denner, need a sign of the shop: AG, a branch number, a place.
- **What somebody taught always wins over the list.**
- **The direction counts.** Money back from a shop lowers its category, it is no income.
- **Shops that have closed stay in the list,** because old files still name them.
- **The lists come mostly from general knowledge,** checked on the web where possible, and from few real statements. The texts in the tests are invented, so they say little about a certain bank.
- **`packages/core/src/booking-key.ts` is frozen, mistakes included.** Its key recognises a row that was imported before. Any other result would bring old rows a second time with the next overlapping file. So it has its own copy of the old words and shares no code with the new list.
- **A shop the household already has keeps its name,** because rules, bills and history hang on it. New names are for new shops.
- **Known price: a shop is written the way it came first.** If the partner has a hidden row from "Goldschmied Weber", an invented file with "Goldschmied-Weber" would show the other spelling. That needs a guess of the exact shop and a forged file. Building names from the key would cost every shop its accents and signs.

## Card bills (23 December 2026)
- **Whoever only does cards is paid for the card,** whatever stands behind the name: Viseca, Swisscard, Cornèrcard. A list of allowed words failed again and again, and a missed bill counts every purchase twice.
- **Cembra also gives loans,** so its text has to say that it is about a card. Banks have to name the card too. Loans, instalments and fees are spending.
- **What is not clear comes to Review,** for example "Cumulus-Mastercard Cembra", where the company does not stand first.
- **"Debit" behind the company's name means a purchase.** A debit card pays straight from the account.
- **Known price: a rare charge by a card company that is no bill** is taken for one, also "Belastung Viseca Karte Migros". Purchases with a credit card do not normally stand on the bank account.
- **Known price: old bills stay as they were imported.** "Sort them" does not turn a row from before into a card bill. "This is a transfer" in the window of the row does what is needed.

## Sort again (23 December 2026)
- **Old rows move only when somebody says so.** The line on Review and Categories says how many, the window where to, and there is an Undo.
- **Only rows the app sorted itself, or nobody yet.** What somebody chose, taught or split stays.
- **The window warns** when rows leave a category with a limit or a running experiment, and when it changes what is between the two.
- **Each person moves only rows they can see.** For shared rows both get the same number.
- **Known price: a private rule is not considered for a shared row that it has not sorted.** The row can move although its owner taught the shop something else. Leaving it out would tell the partner that there is a private rule.

## Experiments that wait (23 December 2026)
- **No verdict while rows wait to be sorted again that would change it.** After the update fuel goes to Car, while old rows are still in Transport: an experiment on Transport would have "proven" a saving that never happened. Savings and the year then lead to Review.
- **Rows that only move inside a category hold nothing back,** they cannot change the result.
- **Known price: Savings and the year take about 0.2 s instead of 0.1 s with 10'000 rows,** when an experiment has a result. A second way to read rows, beside the one that guards privacy, would be worse.

## Graphs (24 December 2026)
- **The squares stay, but as paper and not as counting stones.** Two squares next to each other with a cut one on top gave every column a step, and nobody could read an amount. Now a column is exactly as tall as its amount, and a scale says how much that is.
- **The numbers of a month stand above the graph, not in a bubble over it.** A bubble hides what it is about, and under a finger nobody can read it. The same line is the legend.
- **Trends has only finished months.** A month that is half over would always look like saving.
- **"More than before" compares the middle of three months with the middle of up to six before them.** The latest month has to agree, and it takes CHF 40 and a tenth. Otherwise yearly bills would look like a trend.
- **A month without a file is empty and says so.** It counts neither as zero nor into an average.
- **Each small picture has its own scale,** and says so. On a common one everything but the rent would be flat.
- **Trends counts what the two share,** the same for both. Private money is only in the monthly total of closed months, as on Month.

## A public server (24 December 2026)
- **One switch, `PUBLIC_URL`, and no start when anything is unsafe.** Everything that was a hint in a list is now a check: https, a random secret, no demo, a setup code. On the own computer nothing is asked for that was not asked before.
- **Sessions are rows in the database now,** which replaces the signed cookie. Only so can one lost phone be logged out alone. The table holds fingerprints, so a stolen backup opens nothing. No login lives longer than 12 hours, or 14 days for those who ask to stay.
- **The phone is required on a server,** not offered. Passwords leak, and this is everything two people earn and spend. An authenticator app instead of codes by SMS or mail, because those can be redirected.
- **The way back is by mail, but the mailbox alone opens nothing:** the phone is still asked for. The last way back is a command on the server.
- **The link has its secret behind the `#`,** which browsers never send, so no log can contain it.
- **Waiting, not locking out,** still. A browser somebody has used before counts alone, so strangers who guess cannot keep them out. Its mark ends with a new password. (At first this did not hold for a new browser. See "Before it goes public".)
- **Codes have longer waits than passwords.** Six digits are few, and whoever types one already has the password. That also sends a mail.
- **Passwords are judged by zxcvbn with word lists in the app,** plus Swiss places. No question to a service outside. No rules like "one digit, one sign", because they lead to "Passwort123!".
- **Weak passwords from before do not open a server.** The app says so and leads to a new one.
- **Mails name no money, no shops and not the partner.**
- **The log of the login holds addresses for 90 days.** Its owner needs them to recognise a stranger, and the partner does not see them.
- **The key of the backups is not on the server.** Whoever breaks in finds files they cannot open. The price: who loses the key loses the backups.
- **A restore goes into a new database first** and keeps the old one, so a broken file cannot destroy anything.
- **Two extra packages for mail and word lists, one for the picture.** The codes of the phone are 20 lines and tested against the examples of the standard.
- **Known price: until somebody has set up their phone, password or mailbox alone is enough.** The guide says to do it at once.
- **Not in this step:** passkeys, and rules in PostgreSQL itself between the two people. `LedgerReader` stays that wall.

## Four reviews (24 December 2026)
Security, bugs, clean code, and how it is to use, each looked at separately.
- **A card bill of the partner is hidden together with its card.** Before, the row of a shared account could tell that a private card exists. Known price: until the file of the card is imported, the app cannot know, and the bill is visible as spending.
- **"It pays a credit card" is a button now,** only on own rows. The app cannot recognise every bill, and one it misses counts every purchase twice.
- **Another login loads the page anew,** in every window of the browser. Clearing by hand would forget one thing one day.
- **An Undo changes only what is still as it left it.** What the partner chose meanwhile stays.
- **Undoing an import also removes rows that a later file held too.** The question before it says so. Keeping count of every file for every row would be a lot for a rare case.
- **"Always spending" on money that comes in loses to a rule for income.** What a person taught first about a shop stays, until they change it there.
- **At most 30'000 rows in a CSV file.** That is many years, and a larger one could stop the app for everybody.
- **A rule that leads to a hidden category does nothing,** for new rows and in "Sort again". Before, the two places differed.
- **No kind is chosen for a new account.** With "Bank account" set, cards ended up as banks, and their purchases as income. For the same reason a file with mostly money coming in is asked about.
- **Closing a row keeps a picked category, for this row only.** It was lost before without a word. There is an Undo.
- **An Undo for many rows stays until it is closed.** Five seconds are too short to see what went wrong with 119 of them.
- **Trends starts with what changed most.** The largest is the rent, every month.
- **Left as it is:** "Savings" for the experiments, although goals are about saving too; now there is a link between them. Rows, bookings and transactions are still used side by side.

## Before it goes public (27 December 2026)
From a comparison with another app. Each point was reproduced first, then fixed.
- **Making a code for the partner needs the password and the phone.** Whoever joins stays for good, so an open screen is not enough. During the setup it goes without, for five minutes after a complete login.
- **The one who invited hears of the join by mail, with browser and address.** It is the only case in which one person sees an address of the other. The point is to notice a stranger, and that is impossible without it.
- **Emptying a place is a command on the server, not a button.** With a button, one partner could throw the other out. What the stranger owned goes, what the other person owns stays, and a backup comes first.
- **A right password without the code is written down at once and hidden for ten minutes.** If the login is finished, it is deleted. So neither leaving, nor closing the browser, nor a new password can wipe it out. The mail goes out later from a timer, so the answer takes as long as before.
- **One such mail a day.** The one about five wrong codes always goes, and takes the place of the other for that day.
- **Wrong tries count per email and network,** and a stranger slows down only themselves. On top there is one wide count per email for all networks: 100 at once, then one every nine seconds. That is at most about 9'700 tries a day, against passwords that take more than ten thousand million.
- **With IPv6 a network is a /64, and a /48 counts too,** because one customer can get that many. Otherwise one connection could use up the wide count.
- **Known price: somebody who never stops from seven networks or more can use up the wide count,** and then a new browser waits. Known browsers do not. A count that nobody can use up would be no limit.
- **Codes from the phone still have one count per person, not per network.** There are only a million, and whoever types one already has the password. Somebody who knows a password can therefore delay its owner on a new browser. The mail says so, and a new password ends it.
- **At most fifteen links for a new password at once, and then fifteen a day, for each person.**
- **A backup counts only when it was read back completely,** in memory and at the same time as it is encrypted. This finds a dump that broke off. It does not prove that the rows are right.
- **The backup container writes the time into the database, and the app reads it.** So the app needs no access to the files.
- **A restore goes straight into the database.** Before, the opened backup lay in a folder for temporary files for a moment.
- **Two ways to replace the secret, on purpose.** A planned change must interrupt nobody, and after a break-in nothing old may work. One command for both would do one of them badly.
- **Recovery codes cannot be made anew without their owner,** because only a stamp of them is stored. So the app asks for new ones, and says so until it is done.
- **After a break-in passwords are replaced by random ones that nobody knows,** not emptied. An empty one would mean that the place is free.
- **A login that suddenly comes from another browser or system is reported, not ended.** An update of the browser or "desktop site" on a phone looks the same, and ending it would throw the right person out. Another address alone only shows in the list, because phones change it all day. A thief with the same browser and system is therefore only visible there.
- **The secret of a long login is not renewed while it runs.** It would catch a copied cookie when the old one is used again. But a browser that crashes, or a computer that is restored, comes back with an old cookie that it once had, and that looks exactly like a thief. Its owner would be logged out by accident, with a false alarm. So the copy is noticed by browser and address, and it ends after 14 days at the latest.
- **Every route that changes something needs a test for strangers and for the partner, or a written reason.** The list of routes comes from the router, so a new one cannot be forgotten.
- **Images are named by their content.** `update` alone brings no security updates any more; they come as pull requests. The price is that somebody has to merge them.
- **The workflows use only actions from GitHub, all pinned.** pnpm is installed with npm, as in the Dockerfile.
- **Passwords cost 64 MB and three passes.** Measured in a container with half a processor: 0.12 seconds for one, 0.6 for three at once. Three run at once, twenty wait, and the rest are told to come back later. Without that limit, many logins at once would use up the memory of the api.
- **Every check takes both strengths,** the old and the new, whoever it is about. Otherwise the time would tell who has an account, and whose password is still stored the old way.
- **Hashing a password anew does not make browsers unknown.** Marks belong to a fingerprint of its first hash (`passwordMark`), which stays until somebody chooses another password. Only a fingerprint: with the old hash still in the database, the stronger one next to it would be for nothing. The browser that logs in keeps its mark; each other browser from before counts as new once, which means one mail.
- **The database has four roles.** The start account of PostgreSQL cannot lose its rights, so nothing uses it over the network any more. Migrations, the app and backups each have a role of their own. `server/db/roles.sql` can be repeated and also moves older servers over, tried from the version of 24 December.
- **A mark from a link by mail helps with the password only.** Otherwise whoever reads the mail got five new tries at the phone with every new password. For the same reason a new password clears the wrong codes only once a day.
- **A new password needs the phone too.** Without it, a password and an open session were enough to throw the owner out, and to try codes without an end.
- **Five wrong passwords at an open session end that session.** Its owner logs in again, somebody who only found the screen open cannot. Each wrong one stands in "Login and security", and the end is also a mail. They are counted in the session itself, so waiting in between does not help.
- **When too many passwords are being checked, known browsers go first,** and a try that was never checked does not count.
- **Every kind of event that others can cause has its own places on the page,** so none of them pushes the important ones out.
- **Left as it is: somebody can test whether a bank account number that they already know is private in the app,** because the same account cannot be added twice. Allowing it twice would count its money twice.
- **"Login and security" is in the menu.** On a phone it is a picture, because there is no room for another word.

## Household and Security, in order

- **Household has two groups: "Your money" and "Only for you".** It was nine blocks of the same weight, and one could not tell that the language is only one's own. The first group is not called "For both of you", because an own account in it would look as if the other person could see it.
- **One line for each thing, and it says how it is now.** Accounts and "Who sees what" open in their place, the rest leads to its page.
- **"Login and security" follows three questions:** how you log in, where you are logged in, what happened. This browser is the first in the list, so that the others can be compared with it.
- **A backup that is late comes first on that page,** because the notice on every other page leads there. Otherwise backups are last.

## Ready to be read by others (27 December 2026)
- **A few pictures in the repository, not every screen at every size.** `pnpm screens` still makes them all, into `.data/screens`, to look at.
- **The open demo asks people not to import their own files, and does not forbid it.** The import is half of the app. What they import is gone after a day.
- **Demo households are told apart by the address of their people,** which holds the id of the household. No extra column for something that no real household ever needs.
- **Coverage is a command, not a gate.** A number that must be reached leads to tests for the number. `@vitest/coverage-v8` is new for it: it comes from the makers of Vitest and is used in development only.
- **CodeQL runs on every push.** The one extra right it needs is to write its findings on the Security page.
- **After an import of 100 rows or more, PostgreSQL counts the tables anew.** It does so by itself only after about a minute. Until then it could take a table for empty, and one page took 30 seconds instead of one. Found because the tests on GitHub ran into it. The role of the app got the right to do this for two tables.
- **A font that comes late is used from the next page on, not swapped in.** Where the font of the device is wider, lines broke anew and the page jumped, seen first on GitHub. The font is now asked for together with the page, so it is mostly there in time.
- **`docker compose up` is a second way with its own data and address (4720), not a new home for `pnpm start`.** Moving existing households by themselves would risk them for no gain. A dump takes one over when somebody wants to.
- **The secrets for one's own computer are made by a small first container** and lie next to the database. So nothing has to be typed, no password stands in the repository, and neither can get lost without the other.
- **A server keeps `./server/rappen setup`.** A bare `docker compose up` could not make a key for the backups that somebody then puts in a safe place.
- **Ready-made images carry the id of the commit, and there is no "latest".** The folder and the images can so never be of different versions. One package for all five, so that there is one place to make public.
- **`./server/rappen check` stops only for what cannot work.** Whether the name leads to this server is a hint: behind a router or a cloud address, the server does not know its own. Asking a website for it would tell somebody that this server exists.
- **The documentation is a website built by hand, from the same texts that GitHub shows.** It looks like the app and takes its colours from there. Only the reading of Markdown comes from a package, `marked`: it has no dependencies, is used while building only, and Markdown has too many corners to do it well by hand.
- **The developer pages are compared with the code in both directions.** A list of settings or routes that nobody checks is wrong after a few weeks.
