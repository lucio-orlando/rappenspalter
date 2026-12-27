-- A password that is hashed anew stays the same password. Known browsers are marked with this, so they stay known.
ALTER TABLE "User" ADD COLUMN "passwordMark" TEXT;
