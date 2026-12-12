import { NextResponse } from "next/server";
import { isDevBypassAllowed, isLineAuthConfigured } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase-server";

export async function GET() {
  return NextResponse.json({
    ok: true,
    supabaseConfigured: isSupabaseConfigured(),
    lineAuthConfigured: isLineAuthConfigured(),
    liffConfigured: Boolean(process.env.NEXT_PUBLIC_LIFF_ID?.trim()),
    devBypassAllowed: isDevBypassAllowed(),
  });
}
