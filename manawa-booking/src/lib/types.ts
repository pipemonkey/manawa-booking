export type BookingStatus =
  | "pending_deposit"
  | "deposit_paid"
  | "fully_paid"
  | "cancelled";

export type SpecialDayType = "holiday" | "long_weekend" | "new_year";

export type NightRateType =
  | "weekday"
  | "weekend"
  | "holiday"
  | "long_weekend"
  | "new_year";

export interface AdminUser {
  id: string;
  line_user_id: string;
  display_name: string;
  role: string;
  created_at: string;
}

export interface SpecialDate {
  date: string; // YYYY-MM-DD
  day_type: SpecialDayType;
  label: string | null;
}

export interface Booking {
  id: string;
  guest_name: string;
  guest_phone: string | null;
  check_in: string; // YYYY-MM-DD
  check_out: string; // YYYY-MM-DD
  adults_count: number;
  kids_6_17_count: number;
  kids_under_6_count: number;
  total_price: number;
  deposit_amount: number;
  status: BookingStatus;
  special_requests: string[];
  remarks: string | null;
  created_at: string;
  updated_at: string;
}

export interface BookingDateSlot {
  id: string;
  guest_name: string;
  check_in: string;
  check_out: string;
  status: BookingStatus;
}

export interface NightBreakdown {
  date: string; // YYYY-MM-DD
  dayOfWeek: number; // 0 (Sun) - 6 (Sat)
  rateType: NightRateType;
  baseRate: number;
  isSpecialDate: boolean;
  label: string;
}

export interface PriceInput {
  checkIn: string;
  checkOut: string;
  adultsCount: number;
  kids6To17Count: number;
  kidsUnder6Count: number;
}

export interface PriceCalculation {
  checkIn: string;
  checkOut: string;
  nights: number;
  adultsCount: number;
  kids6To17Count: number;
  kidsUnder6Count: number;
  billableGuests: number;
  extraGuests: number;
  extraGuestRatePerNight: number;
  extraGuestTotal: number;
  baseSubtotal: number;
  discountAmount: number;
  discountReason: string;
  hasSpecialDate: boolean;
  exceedsRecommendedCapacity: boolean;
  totalPrice: number;
  nightsBreakdown: NightBreakdown[];
}

export interface NearbyDateSuggestion {
  checkIn: string;
  checkOut: string;
  nights: number;
  totalPrice: number;
}
