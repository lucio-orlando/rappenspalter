CREATE TYPE "DoubleAnswer" AS ENUM ('FINE', 'CLAIMED');
ALTER TABLE "Transaction" ADD COLUMN "doubleAnswer" "DoubleAnswer";
