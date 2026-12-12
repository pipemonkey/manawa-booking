import { diffNights, getTodayBangkokIso, isValidIsoDate } from "./dates";
import type { BookingStatus } from "./types";

export const MAX_NUMERIC_10_2 = 99_999_999.99;

export const VALID_BOOKING_STATUSES: readonly BookingStatus[] = [
  "pending_deposit",
  "deposit_paid",
  "fully_paid",
  "cancelled",
];

export function isValidBookingStatus(value: unknown): value is BookingStatus {
  return (
    typeof value === "string" &&
    (VALID_BOOKING_STATUSES as readonly string[]).includes(value)
  );
}

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export function validateStrictInt(
  value: unknown,
  fieldLabel: string,
  min: number,
): ValidationResult<number> {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min) {
    return {
      ok: false,
      error: `${fieldLabel}ต้องเป็นจำนวนเต็มที่มากกว่าหรือเท่ากับ ${min}`,
    };
  }
  return { ok: true, data: value };
}

export function validateMoneyAmount(
  value: unknown,
  fieldLabel: string,
): ValidationResult<number> {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return {
      ok: false,
      error: `${fieldLabel}ต้องเป็นตัวเลขที่ไม่ติดลบ`,
    };
  }
  if (value > MAX_NUMERIC_10_2) {
    return {
      ok: false,
      error: `${fieldLabel}ต้องไม่เกิน 99,999,999.99 บาท`,
    };
  }
  return { ok: true, data: Math.round(value * 100) / 100 };
}

export function validateDateRange(
  checkIn: unknown,
  checkOut: unknown,
  options: { disallowPastCheckIn?: boolean; today?: string } = {},
): ValidationResult<{ checkIn: string; checkOut: string; nights: number }> {
  const start = typeof checkIn === "string" ? checkIn.trim() : "";
  const end = typeof checkOut === "string" ? checkOut.trim() : "";

  if (!isValidIsoDate(start) || !isValidIsoDate(end)) {
    return {
      ok: false,
      error: "กรุณาระบุวันเช็คอินและวันเช็คเอาท์ให้ถูกต้อง (YYYY-MM-DD)",
    };
  }

  const nights = diffNights(start, end);
  if (nights <= 0) {
    return {
      ok: false,
      error: "วันเช็คเอาท์ต้องอยู่หลังวันเช็คอินอย่างน้อย 1 คืน",
    };
  }

  if (options.disallowPastCheckIn) {
    const today = options.today ?? getTodayBangkokIso();
    if (start < today) {
      return {
        ok: false,
        error: "ไม่สามารถจองวันเช็คอินย้อนหลังได้",
      };
    }
  }

  return { ok: true, data: { checkIn: start, checkOut: end, nights } };
}

export interface CreateBookingValidated {
  guest_name: string;
  guest_phone: string | null;
  check_in: string;
  check_out: string;
  adults_count: number;
  kids_6_17_count: number;
  kids_under_6_count: number;
  total_price: number | null; // null => auto-calculate on server
  deposit_amount: number;
  status: BookingStatus;
  special_requests: string[];
  remarks: string | null;
}

export function validateCreateBookingPayload(
  raw: unknown,
  today?: string,
): ValidationResult<CreateBookingValidated> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "ข้อมูลคำขอไม่ถูกต้อง" };
  }
  const body = raw as Record<string, unknown>;

  const guestName =
    typeof body.guest_name === "string" ? body.guest_name.trim() : "";
  if (!guestName) {
    return { ok: false, error: "กรุณาระบุชื่อผู้เข้าพัก" };
  }

  const dateRes = validateDateRange(body.check_in, body.check_out, {
    disallowPastCheckIn: true,
    today,
  });
  if (!dateRes.ok) return dateRes;

  const adultsRes = validateStrictInt(
    body.adults_count ?? 1,
    "จำนวนผู้ใหญ่",
    1,
  );
  if (!adultsRes.ok) return adultsRes;

  const kids6Res = validateStrictInt(
    body.kids_6_17_count ?? 0,
    "จำนวนเด็ก (6–17 ปี)",
    0,
  );
  if (!kids6Res.ok) return kids6Res;

  const kidsUnder6Res = validateStrictInt(
    body.kids_under_6_count ?? 0,
    "จำนวนเด็กเล็ก (<6 ปี)",
    0,
  );
  if (!kidsUnder6Res.ok) return kidsUnder6Res;

  const statusRaw = body.status ?? "pending_deposit";
  if (!isValidBookingStatus(statusRaw)) {
    return { ok: false, error: "สถานะการจองไม่ถูกต้อง" };
  }

  const depositRes = validateMoneyAmount(
    body.deposit_amount ?? 0,
    "ยอดมัดจำ",
  );
  if (!depositRes.ok) return depositRes;

  let totalPrice: number | null = null;
  if (body.total_price !== undefined && body.total_price !== null) {
    const totalRes = validateMoneyAmount(body.total_price, "ยอดรวม");
    if (!totalRes.ok) return totalRes;
    totalPrice = totalRes.data;
  }

  let specialRequests: string[] = [];
  if (body.special_requests !== undefined) {
    if (!Array.isArray(body.special_requests)) {
      return { ok: false, error: "special_requests ต้องเป็นรายการข้อความ" };
    }
    specialRequests = body.special_requests
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter(Boolean);
  }

  const guestPhone =
    typeof body.guest_phone === "string" ? body.guest_phone.trim() || null : null;
  const remarks =
    typeof body.remarks === "string" ? body.remarks.trim() || null : null;

  return {
    ok: true,
    data: {
      guest_name: guestName,
      guest_phone: guestPhone,
      check_in: dateRes.data.checkIn,
      check_out: dateRes.data.checkOut,
      adults_count: adultsRes.data,
      kids_6_17_count: kids6Res.data,
      kids_under_6_count: kidsUnder6Res.data,
      total_price: totalPrice,
      deposit_amount: depositRes.data,
      status: statusRaw,
      special_requests: specialRequests,
      remarks,
    },
  };
}

export function validateUpdateBookingPayload(
  raw: unknown,
  existingDates?: { check_in: string; check_out: string },
  today?: string,
): ValidationResult<Record<string, unknown>> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "ข้อมูลคำขอไม่ถูกต้อง" };
  }
  const body = raw as Record<string, unknown>;
  const updates: Record<string, unknown> = {};

  if (body.guest_name !== undefined) {
    const name =
      typeof body.guest_name === "string" ? body.guest_name.trim() : "";
    if (!name) {
      return { ok: false, error: "ชื่อผู้เข้าพักต้องไม่ว่าง" };
    }
    updates.guest_name = name;
  }

  if (body.guest_phone !== undefined) {
    if (body.guest_phone !== null && typeof body.guest_phone !== "string") {
      return { ok: false, error: "เบอร์โทรศัพท์ไม่ถูกต้อง" };
    }
    updates.guest_phone =
      typeof body.guest_phone === "string"
        ? body.guest_phone.trim() || null
        : null;
  }

  if (body.check_in !== undefined) {
    if (typeof body.check_in !== "string" || !isValidIsoDate(body.check_in.trim())) {
      return { ok: false, error: "วันเช็คอินไม่ถูกต้อง" };
    }
    updates.check_in = body.check_in.trim();
  }

  if (body.check_out !== undefined) {
    if (
      typeof body.check_out !== "string" ||
      !isValidIsoDate(body.check_out.trim())
    ) {
      return { ok: false, error: "วันเช็คเอาท์ไม่ถูกต้อง" };
    }
    updates.check_out = body.check_out.trim();
  }

  if (updates.check_in !== undefined || updates.check_out !== undefined) {
    const effectiveCheckIn =
      (updates.check_in as string | undefined) ?? existingDates?.check_in;
    const effectiveCheckOut =
      (updates.check_out as string | undefined) ?? existingDates?.check_out;

    if (effectiveCheckIn && effectiveCheckOut) {
      const checkInChanged =
        updates.check_in !== undefined &&
        updates.check_in !== existingDates?.check_in;
      const dateRes = validateDateRange(effectiveCheckIn, effectiveCheckOut, {
        disallowPastCheckIn: checkInChanged,
        today,
      });
      if (!dateRes.ok) return dateRes;
    }
  }

  if (body.adults_count !== undefined) {
    const res = validateStrictInt(body.adults_count, "จำนวนผู้ใหญ่", 1);
    if (!res.ok) return res;
    updates.adults_count = res.data;
  }

  if (body.kids_6_17_count !== undefined) {
    const res = validateStrictInt(
      body.kids_6_17_count,
      "จำนวนเด็ก (6–17 ปี)",
      0,
    );
    if (!res.ok) return res;
    updates.kids_6_17_count = res.data;
  }

  if (body.kids_under_6_count !== undefined) {
    const res = validateStrictInt(
      body.kids_under_6_count,
      "จำนวนเด็กเล็ก (<6 ปี)",
      0,
    );
    if (!res.ok) return res;
    updates.kids_under_6_count = res.data;
  }

  if (body.total_price !== undefined) {
    const res = validateMoneyAmount(body.total_price, "ยอดรวม");
    if (!res.ok) return res;
    updates.total_price = res.data;
  }

  if (body.deposit_amount !== undefined) {
    const res = validateMoneyAmount(body.deposit_amount, "ยอดมัดจำ");
    if (!res.ok) return res;
    updates.deposit_amount = res.data;
  }

  if (body.status !== undefined) {
    if (!isValidBookingStatus(body.status)) {
      return { ok: false, error: "สถานะการจองไม่ถูกต้อง" };
    }
    updates.status = body.status;
  }

  if (body.special_requests !== undefined) {
    if (!Array.isArray(body.special_requests)) {
      return { ok: false, error: "special_requests ต้องเป็นรายการข้อความ" };
    }
    updates.special_requests = body.special_requests
      .map((s) => (typeof s === "string" ? s.trim() : ""))
      .filter(Boolean);
  }

  if (body.remarks !== undefined) {
    if (body.remarks !== null && typeof body.remarks !== "string") {
      return { ok: false, error: "หมายเหตุไม่ถูกต้อง" };
    }
    updates.remarks =
      typeof body.remarks === "string" ? body.remarks.trim() || null : null;
  }

  return { ok: true, data: updates };
}
