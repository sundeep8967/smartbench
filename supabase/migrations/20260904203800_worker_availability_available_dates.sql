-- Migration: add available_dates column to worker_availability
-- New calendar model: individual days toggled green by admin (not a range + carve-outs)
-- NO COLOR = not available, GREEN = admin-marked available, BLUE = already booked

ALTER TABLE worker_availability
    ADD COLUMN IF NOT EXISTS available_dates DATE[] NOT NULL DEFAULT '{}';
