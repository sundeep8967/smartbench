-- Add base_pay_rate, labor_burden_rate, and markup_rate to worker_rates for detailed employer lending calculations
ALTER TABLE worker_rates
ADD COLUMN IF NOT EXISTS base_pay_rate numeric,
ADD COLUMN IF NOT EXISTS labor_burden_rate numeric,
ADD COLUMN IF NOT EXISTS markup_rate numeric;
