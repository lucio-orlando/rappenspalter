# 1. Bank files instead of a bank connection

## The problem

The app needs the bookings of several Swiss banks and card companies. It is for two people, and it holds everything they earn and spend.

## The decision

People download a file from their e-banking once a month and drop it into the app: camt.053, the Swiss standard, or CSV. The app never knows a bank login.

## What else was possible

- **A service that connects to banks.** Comfortable, but a company in between would see every booking, and it needs a contract.
- **Reading the e-banking website automatically.** Breaks with every redesign, and would need the bank password.

## The price

Somebody has to fetch the files. The monthly check-in is built around that moment. And files overlap, repeat and differ by bank, which is where [decision 3](03-the-preview-is-the-import.md) and [decision 4](04-a-frozen-key-for-bookings.md) come from.
