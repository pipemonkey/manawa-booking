import {
  diffNights,
  eachNight,
  formatThaiDate,
  formatThb,
  getDayOfWeek,
  isValidIsoDate,
} from "./dates";
import type {
  NightBreakdown,
  NightRateType,
  PriceCalculation,
  PriceInput,
  SpecialDate,
} from "./types";

export const BASE_GUEST_QUOTA = 12;
export const MAX_RECOMMENDED_GUESTS = 17;
export const EXTRA_GUEST_RATE_PER_NIGHT = 900;
export const MULTI_NIGHT_DISCOUNT = 2000;
export const DAMAGE_DEPOSIT_AMOUNT = 5000;

export const NIGHTLY_RATES: Record<NightRateType, number> = {
  weekday: 13900,
  weekend: 16900,
  holiday: 16900,
  long_weekend: 16900,
  new_year: 19900,
};

const THAI_DAY_SHORT = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];

export interface PaymentSplit {
  deposit50Amount: number;
  remaining50Amount: number;
  damageDepositAmount: number;
  remainingWithDamageDeposit: number;
}

export function computePaymentSplit(totalPrice: number): PaymentSplit {
  const safeTotal = Math.max(0, Math.round(totalPrice * 100) / 100);
  const deposit50Amount = Math.round(safeTotal * 0.5);
  const remaining50Amount = Math.max(
    0,
    Math.round((safeTotal - deposit50Amount) * 100) / 100,
  );
  return {
    deposit50Amount,
    remaining50Amount,
    damageDepositAmount: DAMAGE_DEPOSIT_AMOUNT,
    remainingWithDamageDeposit: remaining50Amount + DAMAGE_DEPOSIT_AMOUNT,
  };
}

export function isBuiltInNewYearDate(dateStr: string): boolean {
  const [, monthStr, dayStr] = dateStr.split("-");
  const month = Number(monthStr);
  const day = Number(dayStr);
  return (month === 12 && day >= 30) || (month === 1 && day <= 3);
}

export function classifyNight(
  dateStr: string,
  specialDatesMap: ReadonlyMap<string, SpecialDate>,
): NightBreakdown {
  const dayOfWeek = getDayOfWeek(dateStr);
  const special = specialDatesMap.get(dateStr);

  if (special?.day_type === "new_year" || isBuiltInNewYearDate(dateStr)) {
    return {
      date: dateStr,
      dayOfWeek,
      rateType: "new_year",
      baseRate: NIGHTLY_RATES.new_year,
      isSpecialDate: true,
      label: special?.label?.trim() || "เทศกาลปีใหม่ (30 ธ.ค. – 3 ม.ค.)",
    };
  }

  if (special?.day_type === "long_weekend") {
    return {
      date: dateStr,
      dayOfWeek,
      rateType: "long_weekend",
      baseRate: NIGHTLY_RATES.long_weekend,
      isSpecialDate: true,
      label: special.label?.trim() || "วันหยุดยาว",
    };
  }

  if (special?.day_type === "holiday") {
    return {
      date: dateStr,
      dayOfWeek,
      rateType: "holiday",
      baseRate: NIGHTLY_RATES.holiday,
      isSpecialDate: true,
      label: special.label?.trim() || "วันหยุดนักขัตฤกษ์",
    };
  }

  // Friday (5) and Saturday (6)
  if (dayOfWeek === 5 || dayOfWeek === 6) {
    return {
      date: dateStr,
      dayOfWeek,
      rateType: "weekend",
      baseRate: NIGHTLY_RATES.weekend,
      isSpecialDate: false,
      label: `ศุกร์–เสาร์ (${THAI_DAY_SHORT[dayOfWeek]})`,
    };
  }

  return {
    date: dateStr,
    dayOfWeek,
    rateType: "weekday",
    baseRate: NIGHTLY_RATES.weekday,
    isSpecialDate: false,
    label: `อาทิตย์–พฤหัส (${THAI_DAY_SHORT[dayOfWeek]})`,
  };
}

export function calculateBookingPrice(
  input: PriceInput,
  specialDates: readonly SpecialDate[] = [],
): PriceCalculation {
  if (!isValidIsoDate(input.checkIn) || !isValidIsoDate(input.checkOut)) {
    throw new Error("กรุณาระบุวันที่เช็คอินและเช็คเอาท์ให้ถูกต้อง");
  }

  const nights = diffNights(input.checkIn, input.checkOut);
  if (nights <= 0) {
    throw new Error("วันเช็คเอาท์ต้องอยู่หลังวันเช็คอินอย่างน้อย 1 คืน");
  }

  const adultsCount = Math.max(1, Math.floor(input.adultsCount));
  const kids6To17Count = Math.max(0, Math.floor(input.kids6To17Count));
  const kidsUnder6Count = Math.max(0, Math.floor(input.kidsUnder6Count));

  const specialMap = new Map<string, SpecialDate>(
    specialDates.map((item) => [item.date, item]),
  );

  const nightDates = eachNight(input.checkIn, input.checkOut);
  const nightsBreakdown = nightDates.map((d) => classifyNight(d, specialMap));

  const baseSubtotal = nightsBreakdown.reduce((sum, n) => sum + n.baseRate, 0);
  const billableGuests = adultsCount + kids6To17Count;
  const extraGuests = Math.max(0, billableGuests - BASE_GUEST_QUOTA);
  const extraGuestTotal = extraGuests * EXTRA_GUEST_RATE_PER_NIGHT * nights;

  const hasSpecialDate = nightsBreakdown.some((n) => n.isSpecialDate);
  const qualifiesForMultiNightDiscount = nights >= 2 && !hasSpecialDate;
  const discountAmount = qualifiesForMultiNightDiscount ? MULTI_NIGHT_DISCOUNT : 0;

  let discountReason = "เข้าพัก 1 คืน (ส่วนลด 2,000 บาทสำหรับ 2+ คืน)";
  if (nights >= 2 && hasSpecialDate) {
    discountReason = "งดส่วนลด 2+ คืน เนื่องจากเข้าพักตรงวันหยุดพิเศษ/เทศกาล";
  } else if (qualifiesForMultiNightDiscount) {
    discountReason = `ส่วนลดพักต่อเนื่อง ${nights} คืน`;
  }

  const subtotalBeforeManualDiscount =
    baseSubtotal + extraGuestTotal - discountAmount;
  const requestedManualDiscount =
    typeof input.manualDiscount === "number" &&
    Number.isFinite(input.manualDiscount)
      ? Math.max(0, Math.round(input.manualDiscount * 100) / 100)
      : 0;
  const manualDiscount = Math.min(
    subtotalBeforeManualDiscount,
    requestedManualDiscount,
  );
  const totalPrice = Math.max(0, subtotalBeforeManualDiscount - manualDiscount);
  const split = computePaymentSplit(totalPrice);

  return {
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    nights,
    adultsCount,
    kids6To17Count,
    kidsUnder6Count,
    billableGuests,
    extraGuests,
    extraGuestRatePerNight: EXTRA_GUEST_RATE_PER_NIGHT,
    extraGuestTotal,
    baseSubtotal,
    discountAmount,
    discountReason,
    subtotalBeforeManualDiscount,
    manualDiscount,
    hasSpecialDate,
    exceedsRecommendedCapacity: billableGuests > MAX_RECOMMENDED_GUESTS,
    totalPrice,
    ...split,
    nightsBreakdown,
  };
}

export interface MasterTextOptions {
  isAvailable: boolean;
}

export function buildMasterText(
  calc: PriceCalculation,
  options: MasterTextOptions = { isAvailable: true },
): string {
  const guestLines = [`• ผู้ใหญ่ ${calc.adultsCount} ท่าน`];
  if (calc.kids6To17Count > 0) {
    guestLines.push(`• เด็ก (6–17 ปี) ${calc.kids6To17Count} ท่าน`);
  }
  if (calc.kidsUnder6Count > 0) {
    guestLines.push(`• เด็กเล็ก (<6 ปี) ${calc.kidsUnder6Count} ท่าน (ฟรี)`);
  }

  const nightLines = calc.nightsBreakdown.map(
    (n) => `• ${formatThaiDate(n.date)} (${n.label}): ${formatThb(n.baseRate)} บาท`,
  );

  const lines: string[] = [
    "<< อัพเดทวันและราคา >>",
    "",
    options.isAvailable
      ? "✅ บ้านพักว่างพร้อมเข้าพัก"
      : "⚠️ ช่วงวันที่เลือกมีผู้จองแล้ว",
    `• Check-in: ${formatThaiDate(calc.checkIn)} (15:00 น.)`,
    `• Check-out: ${formatThaiDate(calc.checkOut)} (11:00 น.)`,
    `• รวม ${calc.nights} คืน`,
    "",
    "👥 ผู้เข้าพัก:",
    ...guestLines,
    "",
    "💰 รายละเอียดค่าใช้จ่าย (โปรเปิดตัว 2026):",
    ...nightLines,
  ];

  if (calc.extraGuests > 0) {
    lines.push(
      `• ค่าเสริมผู้เข้าพักเกิน ${BASE_GUEST_QUOTA} ท่าน (${calc.extraGuests} ท่าน × ${formatThb(
        calc.extraGuestRatePerNight,
      )} × ${calc.nights} คืน): +${formatThb(calc.extraGuestTotal)} บาท`,
    );
  }

  if (calc.discountAmount > 0) {
    lines.push(
      `• ${calc.discountReason}: -${formatThb(calc.discountAmount)} บาท`,
    );
  }

  if (calc.manualDiscount > 0) {
    lines.push(`• ส่วนลดพิเศษ: -${formatThb(calc.manualDiscount)} บาท`);
  }

  lines.push("");
  lines.push(`✨ ยอดรวม: ${formatThb(calc.totalPrice)} บาท`);

  return lines.join("\n");
}
