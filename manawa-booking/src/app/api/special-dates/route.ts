import { NextResponse } from "next/server";
import {
  handleApiError,
  handleSupabaseError,
  isValidSpecialDayType,
} from "@/lib/api-utils";
import { verifyAdminRequest } from "@/lib/auth";
import { isValidIsoDate } from "@/lib/dates";
import { getSupabaseAdmin } from "@/lib/supabase-server";
import type { SpecialDayType } from "@/lib/types";

interface SpecialDateBody {
  date?: string;
  day_type?: SpecialDayType;
  label?: string | null;
}

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return auth.response;

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("special_dates")
      .select("date, day_type, label")
      .order("date", { ascending: true });

    if (error) {
      return handleSupabaseError(error, "ไม่สามารถดึงวันหยุดพิเศษได้");
    }

    return NextResponse.json({ specialDates: data ?? [] });
  } catch (err) {
    return handleApiError(err, "ไม่สามารถดึงวันหยุดพิเศษได้");
  }
}

export async function POST(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as SpecialDateBody;
    const date = body.date?.trim() ?? "";
    const dayType = body.day_type;

    if (!isValidIsoDate(date)) {
      return NextResponse.json(
        { error: "รูปแบบวันที่ไม่ถูกต้อง (YYYY-MM-DD)" },
        { status: 400 },
      );
    }

    if (!isValidSpecialDayType(dayType)) {
      return NextResponse.json(
        { error: "ประเภทวันหยุดไม่ถูกต้อง" },
        { status: 400 },
      );
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("special_dates")
      .upsert(
        {
          date,
          day_type: dayType,
          label: body.label?.trim() || null,
        },
        { onConflict: "date" },
      )
      .select("date, day_type, label")
      .single();

    if (error) {
      return handleSupabaseError(error, "ไม่สามารถบันทึกวันหยุดพิเศษได้");
    }

    return NextResponse.json({ specialDate: data }, { status: 201 });
  } catch (err) {
    return handleApiError(err, "ไม่สามารถบันทึกวันหยุดพิเศษได้");
  }
}

export async function DELETE(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date")?.trim() ?? "";

    if (!isValidIsoDate(date)) {
      return NextResponse.json(
        { error: "รูปแบบวันที่ไม่ถูกต้อง (YYYY-MM-DD)" },
        { status: 400 },
      );
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from("special_dates")
      .delete()
      .eq("date", date);

    if (error) {
      return handleSupabaseError(error, "ไม่สามารถลบวันหยุดพิเศษได้");
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, "ไม่สามารถลบวันหยุดพิเศษได้");
  }
}
