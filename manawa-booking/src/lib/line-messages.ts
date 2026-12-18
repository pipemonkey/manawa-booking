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

export function formatBankAccountBlock(bankAccountInfo?: string): string {
  return (
    bankAccountInfo?.replace(/\\n/g, "\n").trim() ||
    "ธนาคาร XXX\nชื่อบัญชี XXX\nเลขที่บัญชี XXX-X-XXXXX-X"
  );
}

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
 * Slide 3 / Step 1: Greeting & สอบถามข้อมูลเบื้องต้น
 */
export function buildGreetingInquiryText(): string {
  return [
    "ยินดีต้อนรับสู่ Manawa Lakeside พูลวิลล่าส่วนตัวริมเขื่อนป่าสักชลสิทธิ์ 🏡🌲🌊🌅🐑✨",
    "",
    "เราเป็นบ้านพักแบบเหมาหลัง รองรับกลุ่มประมาณ 10-16 ท่าน ให้คุณได้พักผ่อนอย่างเป็นส่วนตัว ท่ามกลางธรรมชาติ วิวทะเลสาบและภูเขา พร้อมเติมช่วงเวลาดี ๆ กับกลุ่มคนที่คุณรัก 💚",
    "",
    "<< สอบถามราคา/เช็กวันว่าง >>",
    "รบกวนแจ้งข้อมูล 👇",
    "1. วันที่ต้องการเข้าพัก 🗓️",
    "2. จำนวนผู้เข้าพัก 👥",
    "• ผู้ใหญ่: กี่ท่าน",
    "• เด็ก 6 ปี+: กี่ท่าน",
    "• เด็ก <6 ปี: กี่ท่าน",
    "",
    "💬 หากต้องการสอบถามรายละเอียดเพิ่มเติม ทักมาพูดคุยกันได้เลยนะคะ :)",
  ].join("\n");
}

type BookingMessageFields = Pick<
  Booking,
  | "guest_name"
  | "guest_phone"
  | "check_in"
  | "check_out"
  | "adults_count"
  | "kids_6_17_count"
  | "kids_under_6_count"
  | "total_price"
>;

/**
 * Slide 7 / Step 2: ข้อความแจ้งรายละเอียดการจองและการชำระเงิน (ส่งหลังกดสร้างการจอง ยังไม่ได้โอนเงิน)
 */
export function buildBookingPaymentRequestText(
  booking: BookingMessageFields | null,
  bankAccountInfo?: string,
): string {
  const bankText = formatBankAccountBlock(bankAccountInfo);

  const guestName = booking ? booking.guest_name : "xxx";
  const guestPhone = booking ? booking.guest_phone?.trim() || "-" : "xxx";
  const checkInText = booking ? formatThaiDate(booking.check_in) : "xxx";
  const checkOutText = booking ? formatThaiDate(booking.check_out) : "xxx";
  const guestSummary = booking
    ? formatGuestCountSummary(booking)
    : { totalGuests: "xx", breakdownText: "ผู้ใหญ่ x ท่าน เด็ก<6ขวบ x ท่าน" };
  const totalPriceText = booking
    ? `${formatThb(Number(booking.total_price))} บาท`
    : "xxx";
  const split = booking
    ? computePaymentSplit(Number(booking.total_price))
    : null;
  const depositText = split ? `${formatThb(split.deposit50Amount)} บาท` : "xxx";
  const remainingWithDamageText = split
    ? `${formatThb(split.remainingWithDamageDeposit)} บาท`
    : "xxx";

  return [
    "[รายละเอียดการจองและการชำระเงิน]",
    "",
    `ชื่อ: ${guestName}`,
    `เบอร์ติดต่อ: ${guestPhone}`,
    "",
    `- Check-in: ${checkInText} เวลา 15:00 น.`,
    `- Check-out: ${checkOutText} เวลา 11:00 น.`,
    `- จำนวนผู้เข้าพัก: ${guestSummary.totalGuests} ท่าน`,
    `(${guestSummary.breakdownText})`,
    "",
    `ราคาที่พัก: ${totalPriceText}`,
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
    `- ยอดจ่ายมัดจำเพื่อคอนเฟิร์มการจอง: ${depositText}`,
    `- ยอดจ่ายส่วนที่เหลือ+ประกันความเสียหาย ${remainingWithDamageText} (ก่อนวันเข้าพัก)`,
    "",
    "💚 ช่องทางการชำระเงิน",
    bankText,
    "",
    "หลังจากชำระเงินแล้ว รบกวนส่งสลิปเพื่อยืนยันการจองด้วยนะคะ",
    "ขอบคุณค่า 🙏",
  ].join("\n");
}

type BookingConfirmedFields = BookingMessageFields &
  Pick<
    Booking,
    "special_requests" | "is_balance_paid" | "is_damage_deposit_paid" | "status"
  >;

/**
 * Slide 9 / Step 3: ข้อความ [Booking Confirmed] สำหรับคนที่จ่ายมัดจำแล้ว
 */
export function buildBookingConfirmedText(
  booking: BookingConfirmedFields | null,
): string {
  const guestName = booking ? booking.guest_name : "xxx";
  const guestPhone = booking ? booking.guest_phone?.trim() || "-" : "xxx";
  const checkInText = booking ? formatThaiDate(booking.check_in) : "xxx";
  const checkOutText = booking ? formatThaiDate(booking.check_out) : "xxx";
  const guestSummary = booking
    ? formatGuestCountSummary(booking)
    : { totalGuests: "xx", breakdownText: "ผู้ใหญ่ x ท่าน เด็ก<6ขวบ x ท่าน" };
  const split = booking
    ? computePaymentSplit(Number(booking.total_price))
    : null;
  const remainingWithDamageText = split
    ? `${formatThb(split.remainingWithDamageDeposit)} บาท`
    : "xx บาท";

  const fullySettled = Boolean(
    booking &&
      ((booking.is_balance_paid && booking.is_damage_deposit_paid) ||
        booking.status === "fully_paid" ||
        booking.status === "completed"),
  );

  const paymentStatusLines = fullySettled
    ? ["✅ ชำระค่าที่พักและเงินประกันความเสียหายครบถ้วนแล้ว"]
    : [
        "✅ ชำระเงินมัดจำเรียบร้อยแล้ว",
        `🟡 รอชำระยอดคงเหลือและเงินประกันความเสียหาย (จำนวน ${remainingWithDamageText} ก่อนวันเข้าพัก)`,
      ];

  const lines: string[] = [
    "[Booking Confirmed]",
    ...paymentStatusLines,
    "",
    `ชื่อ: ${guestName}`,
    `เบอร์ติดต่อ: ${guestPhone}`,
    "",
    `- Check-in: ${checkInText} เวลา 15:00 น.`,
    `- Check-out: ${checkOutText} เวลา 11:00 น.`,
    `- จำนวนผู้เข้าพัก: ${guestSummary.totalGuests} ท่าน`,
    `(${guestSummary.breakdownText})`,
  ];

  if (booking?.special_requests && booking.special_requests.length > 0) {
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

export interface PreArrivalMessageOptions {
  bankAccountInfo?: string;
  includeGuide?: boolean;
  guideUrl?: string;
}

/**
 * Slide 12 / Step 4: ข้อความเตรียมตัวเข้าพัก (3-5 วันก่อนเข้าพัก + แจ้งเตือนยอดชำระส่วนที่เหลือ)
 */
export function buildPreArrivalReminderText(
  booking: BookingMessageFields | null,
  options: PreArrivalMessageOptions = {},
): string {
  const bankText = formatBankAccountBlock(options.bankAccountInfo);
  const guestName = booking ? booking.guest_name : "xxx";
  const checkInText = booking ? formatThaiDate(booking.check_in) : "xxx";
  const checkOutText = booking ? formatThaiDate(booking.check_out) : "xxx";
  const guestSummary = booking
    ? formatGuestCountSummary(booking)
    : { totalGuests: "xx", breakdownText: "ผู้ใหญ่ x ท่าน เด็ก<6ขวบ x ท่าน" };
  const split = booking
    ? computePaymentSplit(Number(booking.total_price))
    : null;
  const remainingWithDamageText = split
    ? formatThb(split.remainingWithDamageDeposit)
    : "xxx";

  const lines: string[] = [
    `สวัสดีค่ะคุณ ${guestName}`,
    "",
    "วันพักผ่อนที่ Manawa Lakeside ใกล้เข้ามาแล้วว 😍😍 ทางบ้านตื่นเต้นที่จะได้ต้อนรับทุกท่านแล้วค่ะ ก่อนถึงวันเข้าพัก ขออนุญาตส่งรายละเอียดและสรุปยอดชำระส่วนที่เหลืออีกครั้งนะคะ 🏠💚",
    "",
    "[รายละเอียดการเข้าพัก]",
    `- Check-in: ${checkInText} เวลา 15:00 น.`,
    `- Check-out: ${checkOutText} เวลา 11:00 น.`,
    `- จำนวนผู้เข้าพัก: ${guestSummary.totalGuests} ท่าน`,
    `(${guestSummary.breakdownText})`,
    "",
    "⭐ หากมีจำนวนผู้เข้าพักเพิ่มเติมหรือเปลี่ยนแปลงจากที่แจ้งไว้ รบกวนแจ้งทางบ้านล่วงหน้าอย่างน้อย 3 วันก่อนวันเข้าพักนะคะ",
    "",
    "[ยอดชำระส่วนที่เหลือ]",
    `ค่าที่พัก 50% และค่าประกันความเสียหาย ยอดเงิน ${remainingWithDamageText} บาท (สามารถโอนชำระล่วงหน้า หรือชำระในวันเข้าพักก่อน Check-in ได้เลยค่ะ)`,
    "",
    "⭐ ค่าประกันจะได้รับคืนเต็มจำนวนหลัง Check-out (ภายใน 17:00 น.) เมื่อตรวจสอบแล้วว่าไม่มีความเสียหายเกิดขึ้นกับที่พักค่ะ",
    "⭐ เพื่อความโปร่งใสและสะดวกในการตรวจสอบรายการทางการเงิน ทางบ้านขอรับชำระและคืนเงินประกันผ่านการโอนเงินเท่านั้นนะคะ",
    "",
    "💳 ช่องทางการชำระเงิน",
    bankText,
    "",
    "หลังจากชำระเงินเรียบร้อยแล้ว รบกวนส่งสลิปการโอนให้ทางเราด้วยนะคะ 🙏",
  ];

  if (options.includeGuide) {
    const guideLinkText = options.guideUrl?.trim() || "[ลิงก์ Manawa Guide]";
    lines.push(
      "",
      "//////////////////////////////",
      "",
      "[Your Manawa Guide]",
      `🗺️ ทางบ้านได้รวบรวมรายละเอียดเพิ่มเติมเกี่ยวกับการเข้าพัก พร้อมแนะนำสถานที่ท่องเที่ยวและร้านอาหารใกล้เคียง เพื่อให้ทุกคนได้วางแผนและเตรียมตัวก่อนเดินทาง สามารถดูรายละเอียดได้ที่ลิงก์นี้เลยค่ะ 👉 ${guideLinkText}`,
      "",
      "แล้วเจอกันนะคะ 😊✨",
    );
  }

  return lines.join("\n");
}

/**
 * Step 5 (Placeholder): เที่ยงวัน Check-in
 */
export function buildCheckinNoonDraftText(
  booking: Pick<Booking, "guest_name" | "check_in"> | null,
): string {
  const guestName = booking ? booking.guest_name : "xxx";
  const checkInText = booking ? formatThaiDate(booking.check_in) : "xxx";
  return [
    `[ร่างข้อความ • เที่ยงวัน Check-in]`,
    "",
    `สวัสดีค่ะคุณ ${guestName} วันนี้วันเข้าพัก (${checkInText}) แล้วนะคะ 🏡💚`,
    `• เวลา Check-in: 15:00 น.`,
    `• (รอเติมรายละเอียดรหัสเข้าบ้าน / Wi-Fi / พิกัด Google Maps / ข้อความต้อนรับ)`,
  ].join("\n");
}

/**
 * Step 6 (Placeholder): เช้าวัน Check-out
 */
export function buildCheckoutMorningDraftText(
  booking: Pick<Booking, "guest_name" | "check_out"> | null,
): string {
  const guestName = booking ? booking.guest_name : "xxx";
  const checkOutText = booking ? formatThaiDate(booking.check_out) : "xxx";
  return [
    `[ร่างข้อความ • เช้าวัน Check-out]`,
    "",
    `สวัสดีตอนเช้าค่ะคุณ ${guestName} ☀️`,
    `• วันนี้ (${checkOutText}) Check-out เวลา 11:00 น. นะคะ`,
    `• (รอเติมรายละเอียดขั้นตอนคืนกุญแจ / ตรวจบ้านพัก / ช่องทางแจ้งเลขบัญชีรับคืนเงินประกัน 5,000 บาท)`,
  ].join("\n");
}

/**
 * Step 7 (Placeholder): หลังจาก Check-out แล้ว
 */
export function buildPostCheckoutDraftText(
  booking: Pick<Booking, "guest_name"> | null,
): string {
  const guestName = booking ? booking.guest_name : "xxx";
  return [
    `[ร่างข้อความ • หลังจาก Check-out แล้ว]`,
    "",
    `ขอบคุณคุณ ${guestName} และทุกท่านที่มาพักผ่อนที่ Manawa Lakeside นะคะ 💚✨`,
    `• (รอเติมข้อความแจ้งโอนคืนเงินประกันความเสียหาย / ขอลิงก์รีวิว Google Maps / ขอบคุณหลังเข้าพัก)`,
  ].join("\n");
}

export type JourneyStepId =
  | "step_1_inquiry"
  | "step_2_booking_details"
  | "step_3_booking_confirmed"
  | "step_4_pre_arrival"
  | "step_5_checkin_noon"
  | "step_6_checkout_morning"
  | "step_7_post_checkout";

export interface JourneyMessageContext {
  bankAccountInfo?: string;
  includeGuide?: boolean;
  guideUrl?: string;
}

export interface JourneyStepDefinition {
  id: JourneyStepId;
  stepNumber: number;
  title: string;
  subtitle: string;
  isDraft: boolean;
  requiresBooking: boolean;
  imageAssets?: Array<{ label: string; src: string }>;
  buildMessage: (
    booking: Booking | null,
    context: JourneyMessageContext,
  ) => string;
}

export const JOURNEY_STEPS: readonly JourneyStepDefinition[] = [
  {
    id: "step_1_inquiry",
    stepNumber: 1,
    title: "Step 1: สอบถามข้อมูล",
    subtitle: "Greeting ต้อนรับและขอวันเข้าพัก + จำนวนผู้เข้าพัก",
    isDraft: false,
    requiresBooking: false,
    buildMessage: () => buildGreetingInquiryText(),
  },
  {
    id: "step_2_booking_details",
    stepNumber: 2,
    title: "Step 2: ขอรายละเอียดการจอง",
    subtitle: "สรุปรายละเอียดการจอง เงื่อนไขมัดจำ 50% และช่องทางโอนเงิน",
    isDraft: false,
    requiresBooking: true,
    buildMessage: (booking, ctx) =>
      buildBookingPaymentRequestText(booking, ctx.bankAccountInfo),
  },
  {
    id: "step_3_booking_confirmed",
    stepNumber: 3,
    title: "Step 3: ใบยืนยันการจอง (โอนมัดจำแล้ว)",
    subtitle: "ยืนยันรับมัดจำ + ยอดคงเหลือ + รายการเตรียมให้พิเศษจากที่พัก",
    isDraft: false,
    requiresBooking: true,
    buildMessage: (booking) => buildBookingConfirmedText(booking),
  },
  {
    id: "step_4_pre_arrival",
    stepNumber: 4,
    title: "Step 4: เตรียมตัวเข้าพัก (3-5 วันก่อนเข้า)",
    subtitle: "แจ้งเตือนยอดที่เหลือ 50% + ประกัน 5,000 บาท ก่อนเข้าพัก",
    isDraft: false,
    requiresBooking: true,
    buildMessage: (booking, ctx) => buildPreArrivalReminderText(booking, ctx),
  },
  {
    id: "step_5_checkin_noon",
    stepNumber: 5,
    title: "Step 5: เที่ยงวัน Check-in",
    subtitle: "โครงร่างรอเติมข้อความจริง (รหัสเข้าบ้าน / Wi-Fi / พิกัด)",
    isDraft: true,
    requiresBooking: true,
    buildMessage: (booking) => buildCheckinNoonDraftText(booking),
  },
  {
    id: "step_6_checkout_morning",
    stepNumber: 6,
    title: "Step 6: เช้าวัน Check-out",
    subtitle: "โครงร่างรอเติมข้อความจริง (แจ้งเวลา 11:00 น. / คืนกุญแจ)",
    isDraft: true,
    requiresBooking: true,
    buildMessage: (booking) => buildCheckoutMorningDraftText(booking),
  },
  {
    id: "step_7_post_checkout",
    stepNumber: 7,
    title: "Step 7: หลังจาก Check-out แล้ว",
    subtitle: "โครงร่างรอเติมข้อความจริง (คืนเงินประกัน / ขอรีวิว)",
    isDraft: true,
    requiresBooking: true,
    buildMessage: (booking) => buildPostCheckoutDraftText(booking),
  },
];
