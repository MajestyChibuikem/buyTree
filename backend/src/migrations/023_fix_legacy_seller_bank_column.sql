-- Migration 023: relax the legacy seller bank column
--
-- 005 renamed sellers.bank_account_number to account_number_old but kept it NOT NULL.
-- 006 then tried to drop NOT NULL on bank_account_number, which no longer existed
-- under that name, so it did nothing. On a database built from migrations, every
-- seller registration failed. Safe to run anywhere: it only acts if the column is
-- still there.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'sellers' AND column_name = 'account_number_old'
  ) THEN
    ALTER TABLE sellers ALTER COLUMN account_number_old DROP NOT NULL;
  END IF;
END
$$;
