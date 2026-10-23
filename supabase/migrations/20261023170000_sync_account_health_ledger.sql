-- Migration: Align account_health_ledger schema with code requirements and sync with Prod
-- The production DB has a legacy `change_amount` column with a NOT NULL constraint, while backend code
-- inserts `score_delta`, `score_before`, and `score_after`.
-- This migration ensures `change_amount` is nullable (or mirrors score_delta) and backfills compatibility.

DO $$
BEGIN
    -- If change_amount column exists, drop the NOT NULL constraint to prevent 23502 insert errors in Prod
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'account_health_ledger'
          AND column_name = 'change_amount'
    ) THEN
        ALTER TABLE public.account_health_ledger ALTER COLUMN change_amount DROP NOT NULL;
    END IF;

    -- Ensure canonical columns from 20261005190000 exist in all environments
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'account_health_ledger'
          AND column_name = 'score_delta'
    ) THEN
        ALTER TABLE public.account_health_ledger ADD COLUMN score_delta integer NOT NULL DEFAULT 0;
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'account_health_ledger'
          AND column_name = 'score_before'
    ) THEN
        ALTER TABLE public.account_health_ledger ADD COLUMN score_before integer NOT NULL DEFAULT 100;
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'account_health_ledger'
          AND column_name = 'score_after'
    ) THEN
        ALTER TABLE public.account_health_ledger ADD COLUMN score_after integer NOT NULL DEFAULT 100;
    END IF;
END $$;
