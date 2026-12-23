-- A rule made on a private row must not tell the partner about it.
ALTER TABLE "Rule" ADD COLUMN "isPrivate" BOOLEAN NOT NULL DEFAULT false;

-- Rules from before: private when they carry an amount range, or when their author shares no row of that shop.
UPDATE "Rule" r SET "isPrivate" = true
WHERE r."minAmount" IS NOT NULL OR r."maxAmount" IS NOT NULL OR NOT EXISTS (
  SELECT 1 FROM "Transaction" t WHERE t."merchantId" = r."merchantId" AND t."visibility" = 'SHARED'
);
