-- Migration: Remove push_enabled column from user_preferences
-- The app does not support Android push notifications natively.

ALTER TABLE user_preferences DROP COLUMN IF EXISTS push_enabled;
