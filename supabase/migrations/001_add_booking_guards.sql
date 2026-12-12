-- Run this in Supabase SQL Editor on an existing database created from the earlier schema.sql

ALTER TABLE bookings
  ALTER COLUMN deposit_amount SET NOT NULL,
  ADD CONSTRAINT bookings_guest_name_not_blank CHECK (btrim(guest_name) <> ''),
  ADD CONSTRAINT bookings_adults_count_min CHECK (adults_count >= 1),
  ADD CONSTRAINT bookings_kids_6_17_nonneg CHECK (kids_6_17_count >= 0),
  ADD CONSTRAINT bookings_kids_under_6_nonneg CHECK (kids_under_6_count >= 0),
  ADD CONSTRAINT bookings_total_price_nonneg CHECK (total_price >= 0),
  ADD CONSTRAINT bookings_deposit_amount_nonneg CHECK (deposit_amount >= 0);

CREATE OR REPLACE FUNCTION check_booking_not_in_past()
RETURNS TRIGGER AS $$
DECLARE
  today_bkk DATE := (NOW() AT TIME ZONE 'Asia/Bangkok')::date;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.check_in < today_bkk THEN
      RAISE EXCEPTION 'Cannot book a past check-in date (%)' , NEW.check_in
        USING ERRCODE = 'P0001';
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.check_in IS DISTINCT FROM OLD.check_in AND NEW.check_in < today_bkk THEN
      RAISE EXCEPTION 'Cannot move check-in date to the past (%)' , NEW.check_in
        USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_bookings_not_in_past ON bookings;
CREATE TRIGGER trg_bookings_not_in_past
  BEFORE INSERT OR UPDATE ON bookings
  FOR EACH ROW
  EXECUTE FUNCTION check_booking_not_in_past();
