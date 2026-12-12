import { NextResponse } from "next/server";
import { handleApiError, handleSupabaseError } from "@/lib/api-utils";
import { verifyAdminRequest } from "@/lib/auth";
import { validateUpdateBookingPayload } from "@/lib/booking-validation";
import { getSupabaseAdmin } from "@/lib/supabase-server";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const rawBody = await request.json();
    const supabase = getSupabaseAdmin();

    // Fetch existing dates if check_in or check_out is being changed
    let existingDates: { check_in: string; check_out: string } | undefined;
    if (
      rawBody &&
      typeof rawBody === "object" &&
      ("check_in" in rawBody || "check_out" in rawBody)
    ) {
      const { data: existing, error: fetchErr } = await supabase
        .from("bookings")
        .select("check_in, check_out")
        .eq("id", id)
        .maybeSingle();

      if (fetchErr) {
        return handleSupabaseError(fetchErr, "ไม่สามารถตรวจสอบการจองได้");
      }
      if (!existing) {
        return NextResponse.json(
          { error: "ไม่พบรายการจองนี้" },
          { status: 404 },
        );
      }
      existingDates = existing;
    }

    const validated = validateUpdateBookingPayload(rawBody, existingDates);
    if (!validated.ok) {
      return NextResponse.json({ error: validated.error }, { status: 400 });
    }

    const updates = {
      ...validated.data,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from("bookings")
      .update(updates)
      .eq("id", id)
      .select("*")
      .maybeSingle();

    if (error) {
      return handleSupabaseError(error, "ไม่สามารถอัปเดตการจองได้");
    }
    if (!data) {
      return NextResponse.json(
        { error: "ไม่พบรายการจองนี้" },
        { status: 404 },
      );
    }

    return NextResponse.json({ booking: data });
  } catch (err) {
    return handleApiError(err, "ไม่สามารถอัปเดตการจองได้");
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("bookings").delete().eq("id", id);

    if (error) {
      return handleSupabaseError(error, "ไม่สามารถลบการจองได้");
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, "ไม่สามารถลบการจองได้");
  }
}
