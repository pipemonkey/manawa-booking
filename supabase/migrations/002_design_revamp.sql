-- Migration 002: Design Revamp (Slides 4–10)
-- Run this in Supabase SQL Editor on an existing database

-- 1. Create sequence & generator for Booking No. (MNW-0001, MNW-0002, ...)
CREATE SEQUENCE IF NOT EXISTS bookings_number_seq START 1;

CREATE OR REPLACE FUNCTION generate_booking_no()
RETURNS TEXT AS $$
DECLARE
  seq_val BIGINT := nextval('bookings_number_seq');
BEGIN
  IF seq_val < 10000 THEN
    RETURN 'MNW-' || lpad(seq_val::text, 4, '0');
  ELSE
    RETURN 'MNW-' || seq_val::text;
  END IF;
END;
$$ LANGUAGE plpgsql;

-- 2. Add new columns to bookings (idempotent with IF NOT EXISTS)
ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS booking_no TEXT,
  ADD COLUMN IF NOT EXISTS primary_channel TEXT NOT NULL DEFAULT 'LINE OA',
  ADD COLUMN IF NOT EXISTS referral_source TEXT,
  ADD COLUMN IF NOT EXISTS subtotal_price NUMERIC(10, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS manual_discount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_deposit_paid BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS deposit_slip_note TEXT,
  ADD COLUMN IF NOT EXISTS is_balance_paid BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS balance_slip_note TEXT,
  ADD COLUMN IF NOT EXISTS is_damage_deposit_paid BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_damage_deposit_refunded BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS damage_refund_note TEXT;

-- 3. Backfill booking_no in deterministic creation order and sync payment flags/subtotals
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT id FROM bookings WHERE booking_no IS NULL ORDER BY created_at ASC, id ASC
  LOOP
    UPDATE bookings
    SET booking_no = generate_booking_no()
    WHERE id = r.id;
  END LOOP;
END $$;

UPDATE bookings
SET
  subtotal_price = CASE WHEN subtotal_price = 0 AND total_price > 0 THEN total_price ELSE subtotal_price END,
  is_deposit_paid = CASE WHEN status IN ('deposit_paid', 'fully_paid') OR deposit_amount > 0 THEN TRUE ELSE is_deposit_paid END,
  is_balance_paid = CASE WHEN status = 'fully_paid' THEN TRUE ELSE is_balance_paid END;

-- 4. Enforce NOT NULL, DEFAULT, and UNIQUE on booking_no
ALTER TABLE bookings
  ALTER COLUMN booking_no SET DEFAULT generate_booking_no(),
  ALTER COLUMN booking_no SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'bookings_booking_no_key'
  ) THEN
    ALTER TABLE bookings ADD CONSTRAINT bookings_booking_no_key UNIQUE (booking_no);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_bookings_booking_no ON bookings (booking_no);

-- 5. Add/Update CHECK constraints for channels, pricing, and expanded 7 statuses
ALTER TABLE bookings
  DROP CONSTRAINT IF EXISTS bookings_primary_channel_check,
  DROP CONSTRAINT IF EXISTS bookings_referral_source_check,
  DROP CONSTRAINT IF EXISTS bookings_subtotal_price_nonneg,
  DROP CONSTRAINT IF EXISTS bookings_manual_discount_nonneg,
  DROP CONSTRAINT IF EXISTS bookings_status_check;

ALTER TABLE bookings
  ADD CONSTRAINT bookings_primary_channel_check
    CHECK (primary_channel IN ('LINE OA', 'FB', 'IG', 'TT', 'Call', 'Others')),
  ADD CONSTRAINT bookings_referral_source_check
    CHECK (referral_source IS NULL OR referral_source IN ('FB', 'IG', 'TT', 'KOL', 'Friends', 'GGmaps', 'Others')),
  ADD CONSTRAINT bookings_subtotal_price_nonneg
    CHECK (subtotal_price >= 0),
  ADD CONSTRAINT bookings_manual_discount_nonneg
    CHECK (manual_discount >= 0),
  ADD CONSTRAINT bookings_status_check
    CHECK (status IN (
      'pending_deposit',
      'deposit_paid',
      'fully_paid',
      'pay_at_checkin',
      'completed',
      'cancelled',
      'no_show'
    ));

-- 6. Update double-booking exclusion constraint so ONLY deposit-confirmed bookings block dates
-- (pending_deposit, cancelled, and no_show do NOT block other bookings)
ALTER TABLE bookings DROP CONSTRAINT IF EXISTS no_overlapping_bookings;
ALTER TABLE bookings
  ADD CONSTRAINT no_overlapping_bookings
  EXCLUDE USING gist (
    daterange(check_in, check_out, '[)') WITH &&
  )
  WHERE (status IN ('deposit_paid', 'pay_at_checkin', 'fully_paid', 'completed'));

-- 7. Ensure service_role can use the sequence
GRANT USAGE, SELECT ON SEQUENCE bookings_number_seq TO service_role;
