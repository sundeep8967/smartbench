-- Migration: Add overtime rate breakdown columns to worker_rates
-- Allows storing detailed components (ot_base_pay_rate, ot_labor_burden_rate, ot_markup_rate)
-- alongside overtime_rate when company has ot_rate_type = 'Custom_Rate'

ALTER TABLE worker_rates 
  ADD COLUMN IF NOT EXISTS ot_base_pay_rate NUMERIC,
  ADD COLUMN IF NOT EXISTS ot_labor_burden_rate NUMERIC,
  ADD COLUMN IF NOT EXISTS ot_markup_rate NUMERIC;
