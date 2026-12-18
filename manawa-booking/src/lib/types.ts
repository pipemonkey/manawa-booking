export type BookingStatus =
  | "pending_deposit"
  | "deposit_paid"
  | "fully_paid"
  | "pay_at_checkin"
  | "completed"
  | "cancelled"
  | "no_show";

export type PrimaryChannel =
  | "LINE OA"
  | "FB"
  | "IG"
  | "TT"
  | "Call"
  | "Others";

export type ReferralSource =
  | "FB"
  | "IG"
  | "TT"
  | "KOL"
  | "Friends"
  | "GGmaps"
  | "Others";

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
  booking_no: string;
  guest_name: string;
  guest_phone: string | null;
  primary_channel: PrimaryChannel;
  referral_source: ReferralSource | null;
  check_in: string; // YYYY-MM-DD
  check_out: string; // YYYY-MM-DD
  adults_count: number;
  kids_6_17_count: number;
  kids_under_6_count: number;
  subtotal_price: number;
  manual_discount: number;
  total_price: number;
  deposit_amount: number;
  is_deposit_paid: boolean;
  deposit_slip_note: string | null;
  is_balance_paid: boolean;
  balance_slip_note: string | null;
  is_damage_deposit_paid: boolean;
  is_damage_deposit_refunded: boolean;
  damage_refund_note: string | null;
  status: BookingStatus;
  special_requests: string[];
  remarks: string | null;
  created_at: string;
  updated_at: string;
}

export interface BookingDateSlot {
  id: string;
  booking_no?: string;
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
  manualDiscount?: number;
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
  subtotalBeforeManualDiscount: number;
  manualDiscount: number;
  hasSpecialDate: boolean;
  exceedsRecommendedCapacity: boolean;
  totalPrice: number;
  deposit50Amount: number;
  remaining50Amount: number;
  damageDepositAmount: number;
  remainingWithDamageDeposit: number;
  nightsBreakdown: NightBreakdown[];
}

export interface NearbyDateSuggestion {
  checkIn: string;
  checkOut: string;
  nights: number;
  totalPrice: number;
}
