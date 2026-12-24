-- For a server on the internet: sessions that can be ended one by one, a second step, password reset, and a log of the login.
-- Everybody logs in once more afterwards.
ALTER TABLE "User" DROP COLUMN "sessionVersion",
  ADD COLUMN "totpKey" TEXT,
  ADD COLUMN "totpLast" INTEGER,
  ADD COLUMN "totpNext" TEXT,
  ADD COLUMN "totpNextUntil" TIMESTAMPTZ(3);

DELETE FROM "LoginTries";
ALTER TABLE "LoginTries" ADD COLUMN "forget" TIMESTAMPTZ(3) NOT NULL;
CREATE INDEX "LoginTries_forget_idx" ON "LoginTries"("forget");

CREATE TABLE "Session" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "next" TEXT,
  "stay" BOOLEAN NOT NULL,
  "device" TEXT NOT NULL,
  "address" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "activeAt" TIMESTAMPTZ(3) NOT NULL,
  "expires" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "Session_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");
CREATE INDEX "Session_userId_idx" ON "Session"("userId");
CREATE INDEX "Session_expires_idx" ON "Session"("expires");

CREATE TABLE "RecoveryCode" (
  "codeHash" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  CONSTRAINT "RecoveryCode_pkey" PRIMARY KEY ("codeHash"),
  CONSTRAINT "RecoveryCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "RecoveryCode_userId_idx" ON "RecoveryCode"("userId");

CREATE TABLE "PasswordReset" (
  "userId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expires" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "PasswordReset_pkey" PRIMARY KEY ("userId"),
  CONSTRAINT "PasswordReset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PasswordReset_tokenHash_key" ON "PasswordReset"("tokenHash");

CREATE TABLE "LoginEvent" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "at" TIMESTAMPTZ(3) NOT NULL,
  "kind" TEXT NOT NULL,
  "device" TEXT NOT NULL,
  "address" TEXT NOT NULL,
  CONSTRAINT "LoginEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "LoginEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "LoginEvent_userId_at_idx" ON "LoginEvent"("userId", "at");
CREATE INDEX "LoginEvent_at_idx" ON "LoginEvent"("at");
