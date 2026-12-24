-- Shops now get their name from the catalogue. Those that are there keep theirs, and are the only ones still found by it.
ALTER TABLE "Merchant" ADD COLUMN "beforeCatalogue" BOOLEAN NOT NULL DEFAULT false;
UPDATE "Merchant" SET "beforeCatalogue" = true;
