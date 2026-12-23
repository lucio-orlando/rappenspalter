-- A monthly amount for a flexible category. Empty: no limit.
ALTER TABLE "Category" ADD COLUMN "limit" INTEGER;
