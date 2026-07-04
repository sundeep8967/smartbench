-- Migration: Add granular notification settings to user_preferences
-- This adds a JSONB column to support the complex notification matrix UI.

ALTER TABLE user_preferences ADD COLUMN IF NOT EXISTS notification_settings JSONB DEFAULT '{}'::jsonb;

-- Example payload format:
-- {
--   "Booking Updates": { "email": true, "sms": true, "push": true },
--   "Shift Reminders": { "email": true, "sms": false, "push": false }
-- }
