-- The rules the ledger must never break, enforced where nobody can forget them.

ALTER TABLE "Transaction"
  ADD CONSTRAINT "Transaction_date_plain" CHECK ("date" ~ '^\d{4}-\d{2}-\d{2}$'),
  ADD CONSTRAINT "Transaction_not_own_peer" CHECK ("transferPeerId" IS NULL OR "transferPeerId" <> "id");

ALTER TABLE "Rating" ADD CONSTRAINT "Rating_score_range" CHECK ("score" BETWEEN 0 AND 2);

-- Every transaction has at least one split, and its splits sum exactly to its amount.
-- Checked at commit, so rows can be written in any order inside one transaction.
CREATE FUNCTION check_splits_balance() RETURNS trigger AS $$
DECLARE
  tx_id text;
  tx_amount bigint;
  split_count int;
  split_sum bigint;
BEGIN
  IF TG_TABLE_NAME = 'Split' THEN
    tx_id := COALESCE(NEW."transactionId", OLD."transactionId");
  ELSE
    tx_id := NEW."id";
  END IF;

  SELECT "amount" INTO tx_amount FROM "Transaction" WHERE "id" = tx_id;
  IF NOT FOUND THEN
    RETURN NULL; -- the transaction itself is gone
  END IF;

  SELECT count(*), COALESCE(sum("amount"), 0) INTO split_count, split_sum
  FROM "Split" WHERE "transactionId" = tx_id;

  IF split_count = 0 OR split_sum <> tx_amount THEN
    RAISE EXCEPTION 'splits_do_not_balance' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER "Split_balance"
  AFTER INSERT OR UPDATE OR DELETE ON "Split"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_splits_balance();

CREATE CONSTRAINT TRIGGER "Transaction_balance"
  AFTER INSERT OR UPDATE OF "amount" ON "Transaction"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_splits_balance();
