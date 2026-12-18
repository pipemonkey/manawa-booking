import type {
  BookingStatus,
  NightRateType,
  PrimaryChannel,
  ReferralSource,
  SpecialDayType,
} from "./types";

export const PRIMARY_CHANNELS: readonly PrimaryChannel[] = [
  "LINE OA",
  "FB",
  "IG",
  "TT",
  "Call",
  "Others",
];

export const REFERRAL_SOURCES: readonly ReferralSource[] = [
  "FB",
  "IG",
  "TT",
  "KOL",
  "Friends",
  "GGmaps",
  "Others",
];

export const BOOKING_STATUS_ORDER: readonly BookingStatus[] = [
  "pending_deposit",
  "deposit_paid",
  "pay_at_checkin",
  "fully_paid",
  "completed",
  "cancelled",
  "no_show",
];

export const BOOKING_STATUS_META: Record<
  BookingStatus,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    calendarClass: string;
    dotClass: string;
  }
> = {
  pending_deposit: {
    label: "รอโอนมัดจำ",
    shortLabel: "รอโอน",
    badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
    calendarClass: "bg-amber-200/90 text-amber-950 border-amber-400",
    dotClass: "bg-amber-500",
  },
  deposit_paid: {
    label: "มัดจำแล้ว",
    shortLabel: "มัดจำแล้ว",
    badgeClass: "bg-sky-100 text-sky-900 border-sky-300",
    calendarClass: "bg-sky-200/90 text-sky-950 border-sky-400",
    dotClass: "bg-sky-500",
  },
  pay_at_checkin: {
    label: "ชำระส่วนที่เหลือหน้างาน",
    shortLabel: "จ่ายหน้างาน",
    badgeClass: "bg-indigo-100 text-indigo-900 border-indigo-300",
    calendarClass: "bg-indigo-200/90 text-indigo-950 border-indigo-400",
    dotClass: "bg-indigo-500",
  },
  fully_paid: {
    label: "ชำระครบแล้ว",
    shortLabel: "ครบแล้ว",
    badgeClass: "bg-emerald-100 text-emerald-900 border-emerald-300",
    calendarClass: "bg-emerald-200/90 text-emerald-950 border-emerald-400",
    dotClass: "bg-emerald-600",
  },
  completed: {
    label: "เรียบร้อยแล้ว/เสร็จสมบูรณ์",
    shortLabel: "เสร็จสมบูรณ์",
    badgeClass: "bg-teal-100 text-teal-900 border-teal-300",
    calendarClass: "bg-teal-200/90 text-teal-950 border-teal-400",
    dotClass: "bg-teal-600",
  },
  cancelled: {
    label: "ยกเลิก",
    shortLabel: "ยกเลิก",
    badgeClass: "bg-stone-200 text-stone-600 border-stone-300 line-through",
    calendarClass: "bg-stone-200 text-stone-500 border-stone-300 line-through",
    dotClass: "bg-stone-400",
  },
  no_show: {
    label: "No-show",
    shortLabel: "No-show",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-300 line-through",
    calendarClass: "bg-rose-200/80 text-rose-900 border-rose-400 line-through",
    dotClass: "bg-rose-500",
  },
};

/**
 * Only bookings that have paid deposit (or full payment) lock calendar dates.
 * `pending_deposit`, `cancelled`, and `no_show` do NOT block new bookings.
 */
export function isDateBlockingStatus(status: BookingStatus): boolean {
  return (
    status === "deposit_paid" ||
    status === "pay_at_checkin" ||
    status === "fully_paid" ||
    status === "completed"
  );
}

export function isInactiveBookingStatus(status: BookingStatus): boolean {
  return status === "cancelled" || status === "no_show";
}

export interface PaymentFlagsState {
  is_deposit_paid: boolean;
  is_balance_paid: boolean;
  is_damage_deposit_paid: boolean;
  is_damage_deposit_refunded: boolean;
}

export interface PaymentSyncResult extends PaymentFlagsState {
  status: BookingStatus;
}

export function deriveStatusFromPaymentFlags(
  flags: PaymentFlagsState,
): BookingStatus {
  if (
    flags.is_deposit_paid &&
    flags.is_balance_paid &&
    flags.is_damage_deposit_paid
  ) {
    return flags.is_damage_deposit_refunded ? "completed" : "fully_paid";
  }
  if (flags.is_deposit_paid) {
    return "deposit_paid";
  }
  return "pending_deposit";
}

export function updatePaymentFlagAndSyncStatus(
  current: PaymentFlagsState,
  field: keyof PaymentFlagsState,
  checked: boolean,
): PaymentSyncResult {
  const next: PaymentFlagsState = {
    ...current,
    [field]: checked,
  };

  if (field === "is_damage_deposit_paid" && !checked) {
    next.is_damage_deposit_refunded = false;
  }

  return {
    ...next,
    status: deriveStatusFromPaymentFlags(next),
  };
}

export function syncPaymentFlagsWithStatus(
  nextStatus: BookingStatus,
  current: PaymentFlagsState,
): PaymentSyncResult {
  switch (nextStatus) {
    case "pending_deposit":
      return {
        status: nextStatus,
        is_deposit_paid: false,
        is_balance_paid: false,
        is_damage_deposit_paid: false,
        is_damage_deposit_refunded: false,
      };
    case "deposit_paid":
    case "pay_at_checkin":
      return {
        status: nextStatus,
        is_deposit_paid: true,
        is_balance_paid: false,
        is_damage_deposit_paid: false,
        is_damage_deposit_refunded: false,
      };
    case "fully_paid":
      return {
        status: nextStatus,
        is_deposit_paid: true,
        is_balance_paid: true,
        is_damage_deposit_paid: true,
        is_damage_deposit_refunded: false,
      };
    case "completed":
      return {
        status: nextStatus,
        is_deposit_paid: true,
        is_balance_paid: true,
        is_damage_deposit_paid: true,
        is_damage_deposit_refunded: true,
      };
    case "cancelled":
    case "no_show":
      return {
        status: nextStatus,
        ...current,
      };
  }
}

export const SPECIAL_DAY_TYPE_META: Record<
  SpecialDayType,
  { label: string; badgeClass: string }
> = {
  holiday: {
    label: "วันหยุดนักขัตฤกษ์",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-200",
  },
  long_weekend: {
    label: "วันหยุดยาว",
    badgeClass: "bg-orange-100 text-orange-800 border-orange-200",
  },
  new_year: {
    label: "เทศกาลปีใหม่",
    badgeClass: "bg-purple-100 text-purple-800 border-purple-200",
  },
};

export const NIGHT_RATE_BADGE: Record<NightRateType, string> = {
  weekday: "bg-stone-100 text-stone-700",
  weekend: "bg-[#6B7A3B]/15 text-[#132E25]",
  holiday: "bg-rose-100 text-rose-800",
  long_weekend: "bg-orange-100 text-orange-800",
  new_year: "bg-purple-100 text-purple-800",
};
