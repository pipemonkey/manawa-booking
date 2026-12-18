import { diffNights } from "./dates";
import { computePaymentSplit } from "./pricing";
import { BOOKING_STATUS_META } from "./status-meta";
import type { Booking } from "./types";

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  let str = String(value);
  // Prevent spreadsheet formula execution when opened in Excel / Google Sheets
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildBookingsCsv(bookings: readonly Booking[]): string {
  const headers = [
    "Booking No.",
    "ชื่อผู้จอง",
    "สถานะ",
    "วันเช็คอิน",
    "วันเช็คเอาท์",
    "จำนวนคืน",
    "เบอร์โทรศัพท์",
    "ช่องทางหลักที่คุย",
    "รู้จักเราทางไหน",
    "จำนวนคนทั้งหมด",
    "ผู้ใหญ่ (18+)",
    "เด็ก (6-17)",
    "เด็กเล็ก (<6)",
    "คำขอพิเศษ",
    "ยอดรวมก่อนลดพิเศษ",
    "ลดราคาพิเศษ",
    "ยอดรวมทั้งหมด",
    "ยอดมัดจำ 50%",
    "รับมัดจำแล้ว",
    "โน้ตสลิปมัดจำ 50%",
    "ยอดส่วนที่เหลือ 50%",
    "ยอดส่วนที่เหลือ + ประกัน 5000",
    "รับยอดส่วนที่เหลือแล้ว",
    "โน้ตสลิปส่วนที่เหลือ",
    "รับเงินประกัน 5000 แล้ว",
    "คืนเงินประกันแล้ว",
    "โน้ตสลิปคืนเงินประกัน",
    "Remark / หมายเหตุ",
  ];

  const rows = bookings.map((b) => {
    const nights = diffNights(b.check_in, b.check_out);
    const totalGuests =
      b.adults_count + b.kids_6_17_count + b.kids_under_6_count;
    const totalPrice = Number(b.total_price);
    const manualDiscount = Number(b.manual_discount ?? 0);
    const subtotalPrice =
      Number(b.subtotal_price ?? 0) > 0
        ? Number(b.subtotal_price)
        : totalPrice + manualDiscount;
    const split = computePaymentSplit(totalPrice);

    return [
      b.booking_no || b.id.slice(0, 8),
      b.guest_name,
      BOOKING_STATUS_META[b.status]?.label ?? b.status,
      b.check_in,
      b.check_out,
      nights,
      b.guest_phone ?? "",
      b.primary_channel ?? "LINE OA",
      b.referral_source ?? "",
      totalGuests,
      b.adults_count,
      b.kids_6_17_count,
      b.kids_under_6_count,
      (b.special_requests ?? []).join(", "),
      subtotalPrice,
      manualDiscount,
      totalPrice,
      split.deposit50Amount,
      b.is_deposit_paid ? "ใช่" : "ยัง",
      b.deposit_slip_note ?? "",
      split.remaining50Amount,
      split.remainingWithDamageDeposit,
      b.is_balance_paid ? "ใช่" : "ยัง",
      b.balance_slip_note ?? "",
      b.is_damage_deposit_paid ? "ใช่" : "ยัง",
      b.is_damage_deposit_refunded ? "ใช่" : "ยัง",
      b.damage_refund_note ?? "",
      b.remarks ?? "",
    ].map(escapeCsvCell);
  });

  const csvBody = [headers.map(escapeCsvCell).join(","), ...rows.map((r) => r.join(","))].join(
    "\r\n",
  );
  return `\uFEFF${csvBody}`;
}
