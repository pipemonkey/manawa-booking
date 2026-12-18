import { NextResponse } from "next/server";
import {
  handleApiError,
  handleSupabaseError,
  isValidBookingStatus,
} from "@/lib/api-utils";
import { verifyAdminRequest } from "@/lib/auth";
import { validateCreateBookingPayload } from "@/lib/booking-validation";
import { isValidIsoDate } from "@/lib/dates";
import { calculateBookingPrice, computePaymentSplit } from "@/lib/pricing";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import type { SpecialDate } from "@/lib/types";

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const from = searchParams.get("from")?.trim();
    const to = searchParams.get("to")?.trim();
    const status = searchParams.get("status")?.trim();

    const supabase = getSupabaseAdmin();
    let query = supabase
      .from("bookings")
      .select("*")
      .order("check_in", { ascending: true });

    if (from && isValidIsoDate(from)) {
      query = query.gt("check_out", from);
    }
    if (to && isValidIsoDate(to)) {
      query = query.lt("check_in", to);
    }
    if (status && status !== "all") {
      if (!isValidBookingStatus(status)) {
        return NextResponse.json(
          { error: "สถานะการจองไม่ถูกต้อง" },
          { status: 400 },
        );
      }
      query = query.eq("status", status);
    }

    const { data, error } = await query;
    if (error) {
      return handleSupabaseError(error, "ไม่สามารถดึงรายการจองได้");
    }

    return NextResponse.json({ bookings: data ?? [] });
  } catch (err) {
    return handleApiError(err, "ไม่สามารถดึงรายการจองได้");
  }
}

export async function POST(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return auth.response;

  try {
    const rawBody = await request.json();
    const validated = validateCreateBookingPayload(rawBody);
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    const payload = validated.data;
    const supabase = getSupabaseAdmin();

    let subtotalPrice = payload.subtotal_price;
    let totalPrice = payload.total_price;

    if (totalPrice === null || subtotalPrice === null) {
      const { data: specialData, error: specialErr } = await supabase
        .from("special_dates")
        .select("date, day_type, label")
        .gte("date", payload.check_in)
        .lt("date", payload.check_out);

      if (specialErr) {
        return handleSupabaseError(specialErr, "ไม่สามารถดึงข้อมูลวันหยุดได้");
      }

      const calc = calculateBookingPrice(
        {
          checkIn: payload.check_in,
          checkOut: payload.check_out,
          adultsCount: payload.adults_count,
          kids6To17Count: payload.kids_6_17_count,
          kidsUnder6Count: payload.kids_under_6_count,
          manualDiscount: payload.manual_discount,
        },
        (specialData ?? []) as SpecialDate[],
      );

      if (subtotalPrice === null && totalPrice === null) {
        subtotalPrice = calc.subtotalBeforeManualDiscount;
        totalPrice = calc.totalPrice;
      } else if (totalPrice !== null && subtotalPrice === null) {
        subtotalPrice = totalPrice + payload.manual_discount;
      } else if (subtotalPrice !== null && totalPrice === null) {
        totalPrice = Math.max(0, subtotalPrice - payload.manual_discount);
      }
    }

    const finalTotal = totalPrice ?? 0;
    const split = computePaymentSplit(finalTotal);
    const derivedDepositAmount =
      payload.deposit_amount > 0
        ? payload.deposit_amount
        : payload.is_balance_paid
          ? finalTotal
          : payload.is_deposit_paid
            ? split.deposit50Amount
            : 0;

    const { data, error } = await supabase
      .from("bookings")
      .insert({
        guest_name: payload.guest_name,
        guest_phone: payload.guest_phone,
        primary_channel: payload.primary_channel,
        referral_source: payload.referral_source,
        check_in: payload.check_in,
        check_out: payload.check_out,
        adults_count: payload.adults_count,
        kids_6_17_count: payload.kids_6_17_count,
        kids_under_6_count: payload.kids_under_6_count,
        subtotal_price: subtotalPrice ?? finalTotal,
        manual_discount: payload.manual_discount,
        total_price: finalTotal,
        deposit_amount: derivedDepositAmount,
        is_deposit_paid: payload.is_deposit_paid,
        deposit_slip_note: payload.deposit_slip_note,
        is_balance_paid: payload.is_balance_paid,
        balance_slip_note: payload.balance_slip_note,
        is_damage_deposit_paid: payload.is_damage_deposit_paid,
        is_damage_deposit_refunded: payload.is_damage_deposit_refunded,
        damage_refund_note: payload.damage_refund_note,
        status: payload.status,
        special_requests: payload.special_requests,
        remarks: payload.remarks,
      })
      .select("*")
      .single();

    if (error) {
      return handleSupabaseError(error, "ไม่สามารถสร้างการจองได้");
    }

    return NextResponse.json({ booking: data }, { status: 201 });
  } catch (err) {
    return handleApiError(err, "ไม่สามารถสร้างการจองได้");
  }
}
