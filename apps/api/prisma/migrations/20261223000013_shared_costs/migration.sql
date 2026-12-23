-- Who paid what: how the two share, what they settled, and the exceptions.
CREATE TYPE "PaidFor" AS ENUM ('BOTH', 'OWNER', 'PARTNER');
CREATE TYPE "ShareWay" AS ENUM ('HALF', 'SALARY');
ALTER TABLE "Transaction" ADD COLUMN "paidFor" "PaidFor";
ALTER TABLE "Category" ADD COLUMN "eachOwn" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "ShareRule" (
  "id" TEXT NOT NULL,
  "householdId" TEXT NOT NULL,
  "from" CHAR(10) NOT NULL,
  "way" "ShareWay" NOT NULL,
  "userId" TEXT NOT NULL,
  "permille" INTEGER NOT NULL,
  CONSTRAINT "ShareRule_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ShareRule_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ShareRule_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ShareRule_householdId_from_key" ON "ShareRule"("householdId", "from");

CREATE TABLE "Settlement" (
  "id" TEXT NOT NULL,
  "householdId" TEXT NOT NULL,
  "date" CHAR(10) NOT NULL,
  "fromUserId" TEXT NOT NULL,
  "amount" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Settlement_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Settlement_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Settlement_fromUserId_fkey" FOREIGN KEY ("fromUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Settlement_householdId_idx" ON "Settlement"("householdId");
