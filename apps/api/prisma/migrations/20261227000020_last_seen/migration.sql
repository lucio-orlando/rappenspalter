-- When, from where and with which browser a login was last used. The first values are those of the login itself.
ALTER TABLE "Session"
  ADD COLUMN "seenAt" TIMESTAMPTZ(3),
  ADD COLUMN "seenAddress" TEXT,
  ADD COLUMN "seenDevice" TEXT,
  ADD COLUMN "otherDevices" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
UPDATE "Session" SET "seenAt" = "activeAt", "seenAddress" = "address", "seenDevice" = "device";
ALTER TABLE "Session"
  ALTER COLUMN "seenAt" SET NOT NULL,
  ALTER COLUMN "seenAddress" SET NOT NULL,
  ALTER COLUMN "seenDevice" SET NOT NULL;
