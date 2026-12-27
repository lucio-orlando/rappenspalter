-- Wrong passwords at an open session. Five end it, however slowly they come.
ALTER TABLE "Session" ADD COLUMN "wrongPasswords" INTEGER NOT NULL DEFAULT 0;
