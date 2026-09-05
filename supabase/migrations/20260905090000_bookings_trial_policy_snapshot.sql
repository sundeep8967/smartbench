-- Migration: Add trial_policy_snapshot to bookings
--
-- Snapshots the lender's trial_policy at checkout time so that:
--   1. Policy changes by the lender don't retroactively affect live bookings.
--   2. The cancel route can read the trial window without a cross-table join.
--
-- The value mirrors companies.trial_policy:
--   'None' | '30_Minutes' | '1_Hour' | '1.5_Hours' | '2_Hours' | '3_Hours' | '4_Hours'

ALTER TABLE bookings
    ADD COLUMN IF NOT EXISTS trial_policy_snapshot VARCHAR NOT NULL DEFAULT 'None';

COMMENT ON COLUMN bookings.trial_policy_snapshot IS
    'Snapshot of the lender company''s trial_policy at the time of checkout. '
    'Used by the cancellation route to determine trial-period fee-waiver eligibility. '
    'Values: None | 30_Minutes | 1_Hour | 1.5_Hours | 2_Hours | 3_Hours | 4_Hours';
