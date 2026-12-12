import { NextResponse } from "next/server";
import { getSupabaseAdmin, MissingEnvError } from "./supabase-server";

export interface AuthenticatedAdmin {
  lineUserId: string;
  displayName: string;
  role: string;
  isDevBypass: boolean;
}

export type AuthResult =
  | { ok: true; admin: AuthenticatedAdmin }
  | { ok: false; response: NextResponse };

interface LineVerifyResponse {
  sub?: string;
  name?: string;
  error?: string;
  error_description?: string;
}

export function isLineAuthConfigured(): boolean {
  return Boolean(process.env.LINE_CHANNEL_ID?.trim());
}

export function isDevBypassAllowed(): boolean {
  return (
    process.env.NODE_ENV === "development" &&
    (!isLineAuthConfigured() || process.env.DEV_AUTH_BYPASS === "true")
  );
}

export async function verifyAdminRequest(
  request: Request,
): Promise<AuthResult> {
  const lineChannelId = process.env.LINE_CHANNEL_ID?.trim();
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (!lineChannelId) {
    if (process.env.NODE_ENV === "development") {
      return {
        ok: true,
        admin: {
          lineUserId: "dev-local-admin",
          displayName: "Local Dev Admin",
          role: "admin",
          isDevBypass: true,
        },
      };
    }

    return {
      ok: false,
      response: NextResponse.json(
        { error: "LINE_CHANNEL_ID is not configured on the server." },
        { status: 500 },
      ),
    };
  }

  if (
    process.env.NODE_ENV === "development" &&
    process.env.DEV_AUTH_BYPASS === "true" &&
    !token
  ) {
    return {
      ok: true,
      admin: {
        lineUserId: "dev-local-admin",
        displayName: "Local Dev Admin",
        role: "admin",
        isDevBypass: true,
      },
    };
  }

  if (!token) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "กรุณาเข้าสู่ระบบผ่าน LINE LIFF ก่อนใช้งาน" },
        { status: 401 },
      ),
    };
  }

  let verifyPayload: LineVerifyResponse;
  try {
    const verifyRes = await fetch("https://api.line.me/oauth2/v2.1/verify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        id_token: token,
        client_id: lineChannelId,
      }),
    });
    verifyPayload = (await verifyRes.json()) as LineVerifyResponse;

    if (!verifyRes.ok || !verifyPayload.sub) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            error:
              verifyPayload.error_description ||
              "LINE token ไม่ถูกต้องหรือหมดอายุ กรุณาโหลดหน้าใหม่",
          },
          { status: 401 },
        ),
      };
    }
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "ไม่สามารถตรวจสอบสิทธิ์กับ LINE ได้ในขณะนี้" },
        { status: 502 },
      ),
    };
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("admin_users")
      .select("line_user_id, display_name, role")
      .eq("line_user_id", verifyPayload.sub)
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "ไม่สามารถตรวจสอบสิทธิ์ผู้ดูแลระบบได้" },
          { status: 500 },
        ),
      };
    }

    if (!data) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            error: "บัญชี LINE นี้ยังไม่มีสิทธิ์ผู้ดูแลระบบ",
            lineUserId: verifyPayload.sub,
          },
          { status: 403 },
        ),
      };
    }

    return {
      ok: true,
      admin: {
        lineUserId: data.line_user_id,
        displayName: data.display_name,
        role: data.role ?? "admin",
        isDevBypass: false,
      },
    };
  } catch (err) {
    if (err instanceof MissingEnvError) {
      return {
        ok: false,
        response: NextResponse.json({ error: err.message }, { status: 503 }),
      };
    }
    throw err;
  }
}
