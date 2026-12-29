# What it does

You bring the files from your bank once a month. The app sorts them, asks about the rest, and shows what is worth changing.

## 1. Import

Download a file in your e-banking and drop it into the app. It knows the usual formats of Swiss banks, and finds most shops by itself. A file that you import twice counts once.

## 2. Review

The app asks once for each shop it does not know, and remembers the answer.

![The page Review: a payment to Anna K., and the question what it was, with six categories to choose from](screens/review.png)

One booking can get another category, be split into parts, or get a tag, for example for a holiday.

## 3. Check-in

Ten purchases, one question: was it worth it? Both of you answer alone. Then you see both answers, and choose one goal for next month.

![The check-in asks whether a purchase at Migros was worth it: yes, meh or no](screens/check-in.png)

## What you see then

![The page Trends: what came in and went out in twelve months](screens/trends.png)

| Page | What it answers |
|---|---|
| **Month** | What did we keep, where did the rest go, and what changed? |
| **Spending** | Where exactly? With trends, tags, and who owes whom for what you share |
| **Savings** | What could we try for three months, and did it work? |
| **Bills** | What comes every month or year, and how much should we put aside? |
| **Ahead** | How do the next twelve months look, and what would a change do to them? |

You can also set monthly limits for flexible costs, on Month, and savings goals, under Ahead.

## What your partner sees

You decide for each booking:

- **Shared:** your partner sees all of it.
- **Total only:** your partner sees one number for the month, once you have both finished the check-in.
- **Hidden:** your partner sees nothing. The page says that numbers may not include hidden spending.

How the app keeps that promise stands in [Architecture](architecture.md#1-sharing-totals-without-giving-away-what-is-hidden).

## Made your own

- **Five languages:** English, German, Italian, Spanish and French. Each of you picks one under Household.
- **Your categories:** there are 29 with 182 subcategories from the start. Add your own, rename them, or hide what you never need.
- **Money for an ETF or pillar 3a** goes to "Invested". It is not spent, so it stays part of what you kept.
