import { formatThaiDate, formatThb } from "./dates";
import { DAMAGE_DEPOSIT_AMOUNT, computePaymentSplit } from "./pricing";
import type { Booking } from "./types";

export const HOUSE_COMPLIMENTARY_ITEMS = [
  "1.น้ำดื่มขวด (ตามจำนวนคน) & น้ำแข็งถุงใหญ่",
  "2.ถ่านสำหรับปิ้งย่างบาร์บีคิว",
  "3.อาหารเช้า (ข้าวต้มหมู+ไข่ต้ม)",
] as const;

export const SHEEP_ACTIVITY_NOTE =
  "⭐ พิเศษสำหรับลูกค้า: เพิ่มเติมกิจกรรมให้อาหารแกะบริเวณหน้าเขื่อน (*ขึ้นอยู่กับสภาพอากาศในแต่ละวัน รวมถึงสุขภาพและความพร้อมของฝูงน้องแกะ)";

export function formatGuestCountSummary(booking: {
  adults_count: number;
  kids_6_17_count: number;
  kids_under_6_count: number;
}): { totalGuests: number; breakdownText: string } {
  const totalGuests =
    booking.adults_count +
    booking.kids_6_17_count +
    booking.kids_under_6_count;
  const parts = [`ผู้ใหญ่ ${booking.adults_count} ท่าน`];
  if (booking.kids_6_17_count > 0) {
    parts.push(`เด็ก 6–17 ปี ${booking.kids_6_17_count} ท่าน`);
  }
  if (booking.kids_under_6_count > 0) {
    parts.push(`เด็ก<6ขวบ ${booking.kids_under_6_count} ท่าน`);
  }
  return {
    totalGuests,
    breakdownText: parts.join(" "),
  };
}

/**
 * Slide 7: ข้อความแจ้งรายละเอียดการจองและการชำระเงิน (ส่งหลังกดสร้างการจอง ยังไม่ได้โอนเงิน)
 */
export function buildBookingPaymentRequestText(
  booking: Pick<
    Booking,
    | "guest_name"
    | "guest_phone"
    | "check_in"
    | "check_out"
    | "adults_count"
    | "kids_6_17_count"
    | "kids_under_6_count"
    | "total_price"
  >,
  bankAccountInfo?: string,
): string {
  const { totalGuests, breakdownText } = formatGuestCountSummary(booking);
  const split = computePaymentSplit(Number(booking.total_price));
  const bankText =
    bankAccountInfo?.replace(/\\n/g, "\n").trim() ||
    "ธนาคาร XXX\nชื่อบัญชี XXX\nเลขที่บัญชี XXX-X-XXXXX-X";

  return [
    "[รายละเอียดการจองและการชำระเงิน]",
    "",
    `ชื่อ: ${booking.guest_name}`,
    `เบอร์ติดต่อ: ${booking.guest_phone?.trim() || "-"}`,
    "",
    `- Check-in: ${formatThaiDate(booking.check_in)} เวลา 15:00 น.`,
    `- Check-out: ${formatThaiDate(booking.check_out)} เวลา 11:00 น.`,
    `- จำนวนผู้เข้าพัก: ${totalGuests} ท่าน`,
    `(${breakdownText})`,
    "",
    `ราคาที่พัก: ${formatThb(Number(booking.total_price))} บาท`,
    "",
    "💳 เงื่อนไขการชำระเงิน",
    "1️⃣ การชำระเงินมัดจำ: ชำระเงินมัดจำ 50% ของค่าที่พัก เพื่อยืนยันการจองและคอนเฟิร์มบุ๊กกิ้ง",
    `2️⃣ การชำระเงินส่วนที่เหลือ: ชำระค่าที่พักส่วนที่เหลืออีก 50% พร้อมเงินประกันความเสียหายจำนวน ${formatThb(DAMAGE_DEPOSIT_AMOUNT)} บาท ก่อนวันเข้าพัก`,
    `3️⃣ การคืนเงินประกันความเสียหาย: เงินประกันจำนวน ${formatThb(DAMAGE_DEPOSIT_AMOUNT)} บาท จะได้รับคืนเต็มจำนวนหลัง Check-out (ภายใน 17:00 น.) เมื่อทางที่พักตรวจสอบแล้วว่าไม่มีความเสียหายหรือทรัพย์สินสูญหาย`,
    "",
    "📌 หมายเหตุ: หลังจากยืนยันการจองแล้ว ขอสงวนสิทธิ์ไม่คืนเงินมัดจำในกรณีไม่เข้าพัก (No-show) หรือยกเลิกการจองนะคะ",
    "",
    "//////////////////////////////",
    "",
    "💚 สรุปยอดชำระเงิน",
    `- ยอดจ่ายมัดจำเพื่อคอนเฟิร์มการจอง: ${formatThb(split.deposit50Amount)} บาท`,
    `- ยอดจ่ายส่วนที่เหลือ+ประกันความเสียหาย ${formatThb(split.remainingWithDamageDeposit)} บาท (ก่อนวันเข้าพัก)`,
    "",
    "💚 ช่องทางการชำระเงิน",
    bankText,
    "",
    "หลังจากชำระเงินแล้ว รบกวนส่งสลิปเพื่อยืนยันการจองด้วยนะคะ",
    "ขอบคุณค่า 🙏",
  ].join("\n");
}

/**
 * Slide 9: ข้อความ [Booking Confirmed] สำหรับคนที่จ่ายมัดจำแล้ว (ก๊อปจากปฏิทิน / รายละเอียดการจอง)
 */
export function buildBookingConfirmedText(
  booking: Pick<
    Booking,
    | "guest_name"
    | "guest_phone"
    | "check_in"
    | "check_out"
    | "adults_count"
    | "kids_6_17_count"
    | "kids_under_6_count"
    | "total_price"
    | "special_requests"
    | "is_balance_paid"
    | "is_damage_deposit_paid"
    | "status"
  >,
): string {
  const { totalGuests, breakdownText } = formatGuestCountSummary(booking);
  const split = computePaymentSplit(Number(booking.total_price));
  const fullySettled =
    (booking.is_balance_paid && booking.is_damage_deposit_paid) ||
    booking.status === "fully_paid" ||
    booking.status === "completed";

  const paymentStatusLines = fullySettled
    ? ["✅ ชำระค่าที่พักและเงินประกันความเสียหายครบถ้วนแล้ว"]
    : [
        "✅ ชำระเงินมัดจำเรียบร้อยแล้ว",
        `🟡 รอชำระยอดคงเหลือและเงินประกันความเสียหาย (จำนวน ${formatThb(split.remainingWithDamageDeposit)} บาท ก่อนวันเข้าพัก)`,
      ];

  const lines: string[] = [
    "[Booking Confirmed]",
    ...paymentStatusLines,
    "",
    `ชื่อ: ${booking.guest_name}`,
    `เบอร์ติดต่อ: ${booking.guest_phone?.trim() || "-"}`,
    "",
    `- Check-in: ${formatThaiDate(booking.check_in)} เวลา 15:00 น.`,
    `- Check-out: ${formatThaiDate(booking.check_out)} เวลา 11:00 น.`,
    `- จำนวนผู้เข้าพัก: ${totalGuests} ท่าน`,
    `(${breakdownText})`,
  ];

  if (booking.special_requests && booking.special_requests.length > 0) {
    lines.push(`- คำขอพิเศษ: ${booking.special_requests.join(", ")}`);
  }

  lines.push(
    "",
    "🎁 เตรียมให้พิเศษจากที่พัก",
    ...HOUSE_COMPLIMENTARY_ITEMS,
    "",
    SHEEP_ACTIVITY_NOTE,
  );

  return lines.join("\n");
}
