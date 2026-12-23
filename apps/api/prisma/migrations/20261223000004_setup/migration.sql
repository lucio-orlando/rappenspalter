-- A partner exists from the first evening, but chooses email and password later, with a code.
ALTER TABLE "User" ALTER COLUMN "email" DROP NOT NULL;
ALTER TABLE "User" ALTER COLUMN "passwordHash" DROP NOT NULL;
ALTER TABLE "User" ADD COLUMN "inviteHash" TEXT;
ALTER TABLE "User" ADD COLUMN "inviteExpires" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "setupStep" TEXT;
CREATE UNIQUE INDEX "User_inviteHash_key" ON "User"("inviteHash");
