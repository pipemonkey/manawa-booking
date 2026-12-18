import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/api-utils";
import { verifyAdminRequest } from "@/lib/auth";
import {
  findOverlappingBookings,
  findOverlappingPendingBookings,
  suggestNearbyAvailableDates,
} from "@/lib/availability";
import {
  validateDateRange,
  validateMoneyAmount,
  validateStrictInt,
} from "@/lib/booking-validation";
import { addDays, getTodayBangkokIso } from "@/lib/dates";
import { buildMasterText, calculateBookingPrice } from "@/lib/pricing";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import type { BookingDateSlot, SpecialDate } from "@/lib/types";

interface CalculateBody {
  checkIn?: string;
  checkOut?: string;
  adultsCount?: number;
  kids6To17Count?: number;
  kidsUnder6Count?: number;
  manualDiscount?: number;
  excludeBookingId?: string;
}

export async function POST(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as CalculateBody;
    const dateRes = validateDateRange(body.checkIn, body.checkOut);
    if (!dateRes.ok) {
      return NextResponse.json({ error: dateRes.error }, { status: 400 });
    }
    const { checkIn, checkOut } = dateRes.data;

    const adultsRes = validateStrictInt(
      body.adultsCount ?? 1,
      "จำนวนผู้ใหญ่",
      1,
    );
    const kids6Res = validateStrictInt(
      body.kids6To17Count ?? 0,
      "จำนวนเด็ก (6–17 ปี)",
      0,
    );
    const kidsUnder6Res = validateStrictInt(
      body.kidsUnder6Count ?? 0,
      "จำนวนเด็กเล็ก (<6 ปี)",
      0,
    );
    const manualDiscountRes = validateMoneyAmount(
      body.manualDiscount ?? 0,
      "ส่วนลดพิเศษ",
    );

    if (
      !adultsRes.ok ||
      !kids6Res.ok ||
      !kidsUnder6Res.ok ||
      !manualDiscountRes.ok
    ) {
      return NextResponse.json(
        {
          error:
            (!adultsRes.ok && adultsRes.error) ||
            (!kids6Res.ok && kids6Res.error) ||
            (!kidsUnder6Res.ok && kidsUnder6Res.error) ||
            (!manualDiscountRes.ok && manualDiscountRes.error) ||
            "ข้อมูลไม่ถูกต้อง",
        },
        { status: 400 },
      );
    }

    const adultsCount = adultsRes.data;
    const kids6To17Count = kids6Res.data;
    const kidsUnder6Count = kidsUnder6Res.data;
    const manualDiscount = manualDiscountRes.data;

    const windowStart = addDays(checkIn, -21);
    const windowEnd = addDays(checkOut, 21);

    const supabase = getSupabaseAdmin();
    const [specialRes, bookingsRes] = await Promise.all([
      supabase
        .from("special_dates")
        .select("date, day_type, label")
        .gte("date", windowStart)
        .lte("date", windowEnd),
      supabase
        .from("bookings")
        .select("id, booking_no, guest_name, check_in, check_out, status")
        .not("status", "in", "(cancelled,no_show)")
        .lt("check_in", windowEnd)
        .gt("check_out", windowStart),
    ]);

    if (specialRes.error) {
      return NextResponse.json(
        { error: specialRes.error.message },
        { status: 500 },
      );
    }
    if (bookingsRes.error) {
      return NextResponse.json(
        { error: bookingsRes.error.message },
        { status: 500 },
      );
    }

    const specialDates = (specialRes.data ?? []) as SpecialDate[];
    const bookings = (bookingsRes.data ?? []) as BookingDateSlot[];

    const priceInput = {
      checkIn,
      checkOut,
      adultsCount: Math.floor(adultsCount),
      kids6To17Count: Math.floor(kids6To17Count),
      kidsUnder6Count: Math.floor(kidsUnder6Count),
      manualDiscount,
    };

    const calculation = calculateBookingPrice(priceInput, specialDates);
    const isPastCheckIn = checkIn < getTodayBangkokIso();
    const conflicts = findOverlappingBookings(
      checkIn,
      checkOut,
      bookings,
      body.excludeBookingId,
    );
    const pendingBookings = findOverlappingPendingBookings(
      checkIn,
      checkOut,
      bookings,
      body.excludeBookingId,
    );
    const isAvailable = !isPastCheckIn && conflicts.length === 0;

    const nearbySuggestions = isAvailable
      ? []
      : suggestNearbyAvailableDates(priceInput, bookings, specialDates, 4, 21);

    const masterText = buildMasterText(calculation, { isAvailable });

    return NextResponse.json({
      isAvailable,
      isPastCheckIn,
      conflicts,
      pendingBookings,
      nearbySuggestions,
      calculation,
      masterText,
    });
  } catch (err) {
    return handleApiError(err, "ไม่สามารถคำนวณราคาได้");
  }
}
