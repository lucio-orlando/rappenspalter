-- Alone in its file: PostgreSQL cannot use a new value in the transaction that adds it.
ALTER TYPE "CategoryKind" ADD VALUE 'INVESTED';
