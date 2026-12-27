-- Which secret of the server a recovery code was made with. Empty for those from before: the app fills it in at its next start.
ALTER TABLE "RecoveryCode" ADD COLUMN "secret" TEXT;
