-- An IBAN learned from a file is forgotten when that import is taken back.
ALTER TABLE "Account" ADD COLUMN "ibanFromFile" BOOLEAN NOT NULL DEFAULT false;
