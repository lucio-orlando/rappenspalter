-- Whether the setup was finished once. Somebody may go through it again, but inviting without the password is over.
ALTER TABLE "User" ADD COLUMN "setupDone" BOOLEAN NOT NULL DEFAULT false;
UPDATE "User" SET "setupDone" = true WHERE "setupStep" IS NULL;
