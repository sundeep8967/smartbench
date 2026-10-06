-- Migration: Add weather dependency columns to cart_items
-- UTC Timestamp: 20261007025000

ALTER TABLE public.cart_items
    ADD COLUMN IF NOT EXISTS weather_dependent boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS weather_condition text;
