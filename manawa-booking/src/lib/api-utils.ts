import { NextResponse } from "next/server";
import {
  VALID_BOOKING_STATUSES,
  isValidBookingStatus,
} from "./booking-validation";
import { MissingEnvError } from "./supabase-server";
import type { SpecialDayType } from "./types";

export { VALID_BOOKING_STATUSES, isValidBookingStatus };

export const VALID_SPECIAL_DAY_TYPES: readonly SpecialDayType[] = [
  "holiday",
  "long_weekend",
  "new_year",
];

export function isValidSpecialDayType(value: unknown): value is SpecialDayType {
  return (
    typeof value === "string" &&
    (VALID_SPECIAL_DAY_TYPES as readonly string[]).includes(value)
  );
}

export function handleApiError(err: unknown, fallbackMessage: string): NextResponse {
  if (err instanceof MissingEnvError) {
    return NextResponse.json({ error: err.message }, { status: 503 });
  }
  const message = err instanceof Error ? err.message : fallbackMessage;
  return NextResponse.json({ error: message }, { status: 500 });
}

export function handleSupabaseError(
  error: { code?: string; message?: string },
  fallbackMessage: string,
): NextResponse {
  if (error.code === "23P01") {
    return NextResponse.json(
      {
        error:
          "ช่วงวันที่เลือกซ้อนทับกับการจองที่โอนมัดจำแล้ว (Double booking blocked)",
        code: "DOUBLE_BOOKING",
      },
      { status: 409 },
    );
  }
  if (error.code === "P0001") {
    return NextResponse.json(
      {
        error: "ไม่สามารถจองวันเช็คอินย้อนหลังได้",
        code: "PAST_DATE",
      },
      { status: 400 },
    );
  }
  if (error.code === "23514") {
    return NextResponse.json(
      { error: "ข้อมูลไม่ตรงตามเงื่อนไขของฐานข้อมูล (Check constraint failed)" },
      { status: 400 },
    );
  }
  if (error.code === "22003") {
    return NextResponse.json(
      { error: "จำนวนเงินเกินขอบเขตที่รองรับ (Numeric overflow)" },
      { status: 400 },
    );
  }
  return NextResponse.json(
    { error: error.message || fallbackMessage },
    { status: 500 },
  );
}
