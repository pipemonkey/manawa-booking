-- 1. Admin Table (Connects with LINE User ID from LIFF)
CREATE TABLE admin_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  line_user_id TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT DEFAULT 'admin',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Special Dates Table (Automatically calculates the rate)
CREATE TABLE special_dates (
  date DATE PRIMARY KEY,
  day_type TEXT NOT NULL CHECK (day_type IN ('holiday', 'long_weekend', 'new_year')),
  label TEXT
);

-- 3. Sequential Booking Number Generator (MNW-0001, MNW-0002, ...)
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

-- 4. Booking Table (Bookings)
CREATE TABLE bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_no TEXT UNIQUE NOT NULL DEFAULT generate_booking_no(),
  guest_name TEXT NOT NULL CHECK (btrim(guest_name) <> ''),
  guest_phone TEXT,
  primary_channel TEXT NOT NULL DEFAULT 'LINE OA'
    CONSTRAINT bookings_primary_channel_check
    CHECK (primary_channel IN ('LINE OA', 'FB', 'IG', 'TT', 'Call', 'Others')),
  referral_source TEXT
    CONSTRAINT bookings_referral_source_check
    CHECK (referral_source IS NULL OR referral_source IN ('FB', 'IG', 'TT', 'KOL', 'Friends', 'GGmaps', 'Others')),
  check_in DATE NOT NULL,
  check_out DATE NOT NULL,
  adults_count INT NOT NULL DEFAULT 1 CHECK (adults_count >= 1),
  kids_6_17_count INT NOT NULL DEFAULT 0 CHECK (kids_6_17_count >= 0),
  kids_under_6_count INT NOT NULL DEFAULT 0 CHECK (kids_under_6_count >= 0),
  subtotal_price NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (subtotal_price >= 0),
  manual_discount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (manual_discount >= 0),
  total_price NUMERIC(10, 2) NOT NULL CHECK (total_price >= 0),
  deposit_amount NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (deposit_amount >= 0),
  is_deposit_paid BOOLEAN NOT NULL DEFAULT FALSE,
  deposit_slip_note TEXT,
  is_balance_paid BOOLEAN NOT NULL DEFAULT FALSE,
  balance_slip_note TEXT,
  is_damage_deposit_paid BOOLEAN NOT NULL DEFAULT FALSE,
  is_damage_deposit_refunded BOOLEAN NOT NULL DEFAULT FALSE,
  damage_refund_note TEXT,
  status TEXT NOT NULL DEFAULT 'pending_deposit'
    CONSTRAINT bookings_status_check
    CHECK (status IN (
      'pending_deposit',
      'deposit_paid',
      'fully_paid',
      'pay_at_checkin',
      'completed',
      'cancelled',
      'no_show'
    )),
  special_requests TEXT[] DEFAULT '{}',
  remarks TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT valid_date_range CHECK (check_out > check_in)
);

-- Index for filtering bookings by status (date overlap uses the GiST index from no_overlapping_bookings)
CREATE INDEX idx_bookings_status ON bookings (status);
CREATE INDEX idx_bookings_booking_no ON bookings (booking_no);

-- Row Level Security
ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE special_dates ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;

-- Prevent double booking only once deposit is paid (pending_deposit, cancelled, no_show do NOT block dates)
ALTER TABLE bookings
  ADD CONSTRAINT no_overlapping_bookings
  EXCLUDE USING gist (
    daterange(check_in, check_out, '[)') WITH &&
  )
  WHERE (status IN ('deposit_paid', 'pay_at_checkin', 'fully_paid', 'completed'));

-- Prevent booking a past check-in date (Bangkok time) on INSERT or when changing check_in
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

CREATE TRIGGER trg_bookings_not_in_past
  BEFORE INSERT OR UPDATE ON bookings
  FOR EACH ROW
  EXECUTE FUNCTION check_booking_not_in_past();

-- NOTE: Next.js API Route will use SUPABASE_SERVICE_ROLE_KEY
-- to check LINE User ID before read/write, preventing direct request to DB.
GRANT USAGE ON SCHEMA public TO service_role;
GRANT USAGE, SELECT ON SEQUENCE bookings_number_seq TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE admin_users, special_dates, bookings TO service_role;
