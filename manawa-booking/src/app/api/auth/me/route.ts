import { NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/auth";

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return auth.response;

  return NextResponse.json({
    admin: auth.admin,
    bankAccountInfo: process.env.BANK_ACCOUNT_INFO ?? "",
  });
}
