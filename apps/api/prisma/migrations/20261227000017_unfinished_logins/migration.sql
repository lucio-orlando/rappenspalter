-- A login that stops after the right password: noted at once, shown only if it is not finished in time.
ALTER TABLE "LoginEvent"
  ADD COLUMN "hiddenUntil" TIMESTAMPTZ(3),
  ADD COLUMN "mail" BOOLEAN NOT NULL DEFAULT false;
