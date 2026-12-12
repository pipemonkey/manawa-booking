import type { BookingStatus, NightRateType, SpecialDayType } from "./types";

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
  fully_paid: {
    label: "ชำระครบแล้ว",
    shortLabel: "ครบแล้ว",
    badgeClass: "bg-emerald-100 text-emerald-900 border-emerald-300",
    calendarClass: "bg-emerald-200/90 text-emerald-950 border-emerald-400",
    dotClass: "bg-emerald-600",
  },
  cancelled: {
    label: "ยกเลิก",
    shortLabel: "ยกเลิก",
    badgeClass: "bg-stone-200 text-stone-600 border-stone-300 line-through",
    calendarClass: "bg-stone-200 text-stone-500 border-stone-300 line-through",
    dotClass: "bg-stone-400",
  },
};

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
