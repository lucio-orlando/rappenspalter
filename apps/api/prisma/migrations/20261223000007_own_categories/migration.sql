-- Own categories, one level of subcategories, and a place for money that is invested.
ALTER TABLE "Category" ADD COLUMN "parentId" TEXT;
ALTER TABLE "Category" ADD COLUMN "hidden" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Category" ADD CONSTRAINT "Category_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "Category_parentId_idx" ON "Category"("parentId");

-- One name per place, also when both people add it at the same moment.
CREATE UNIQUE INDEX "Category_name_in_place" ON "Category"("householdId", COALESCE("parentId", ''), lower("name"));

INSERT INTO "Category" ("id", "householdId", "key", "name", "kind", "position")
SELECT gen_random_uuid()::text, h."id", 'invested', 'Invested', 'INVESTED', COALESCE((SELECT max(c."position") + 1 FROM "Category" c WHERE c."householdId" = h."id"), 0)
FROM "Household" h
WHERE EXISTS (SELECT 1 FROM "Category" c WHERE c."householdId" = h."id");
