-- What the two of them enter to look ahead. Net amounts in Rappen.
ALTER TABLE "User" ADD COLUMN "salary" INTEGER;
ALTER TABLE "User" ADD COLUMN "salaryPayments" INTEGER NOT NULL DEFAULT 12;

CREATE TABLE "Plan" (
    "householdId" TEXT NOT NULL,
    "otherIncome" INTEGER,
    "spending" INTEGER,
    "balance" INTEGER,
    "balanceDate" TEXT,
    CONSTRAINT "Plan_pkey" PRIMARY KEY ("householdId")
);
ALTER TABLE "Plan" ADD CONSTRAINT "Plan_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;
