-- When the last good backup was made. The backup container writes it down, and the app only reads it.
CREATE TABLE "BackupState" (
  "id" INTEGER NOT NULL DEFAULT 1,
  "since" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastGood" TIMESTAMPTZ(3),
  "told" TIMESTAMPTZ(3),
  CONSTRAINT "BackupState_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "BackupState_one_row" CHECK ("id" = 1)
);
INSERT INTO "BackupState" DEFAULT VALUES;
