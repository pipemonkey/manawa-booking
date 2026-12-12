"use client";

import React, { useState } from "react";
import { useLiffAuth } from "./LiffAuthProvider";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const {
    status,
    admin,
    unauthorizedLineUserId,
    errorMessage,
    retryAuth,
  } = useLiffAuth();
  const [copiedId, setCopiedId] = useState(false);

  if (status === "loading") {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="rounded-2xl border border-[#dfd9cc] bg-white px-6 py-5 text-center shadow-sm">
          <div className="mx-auto mb-3 h-7 w-7 animate-spin rounded-full border-2 border-[#6B7A3B] border-t-transparent" />
          <p className="text-sm font-medium text-[#132E25]">
            กำลังตรวจสอบสิทธิ์ผู้ดูแลระบบ...
          </p>
        </div>
      </div>
    );
  }

  if (status === "unauthorized") {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-amber-300 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-[#132E25]">
          ยังไม่มีสิทธิ์เข้าใช้งานแอดมิน
        </h2>
        <p className="mt-1 text-sm text-[#5d6a64]">
          {errorMessage ?? "บัญชี LINE นี้ยังไม่ได้ถูกเพิ่มใน admin_users"}
        </p>

        {unauthorizedLineUserId && (
          <div className="mt-4 rounded-xl border border-[#dfd9cc] bg-[#F5F3EE] p-3">
            <p className="text-xs font-semibold text-[#132E25]">
              LINE User ID ของคุณ (ส่งให้ผู้ดูแลระบบเพิ่มใน Supabase):
            </p>
            <div className="mt-1.5 flex items-center gap-2">
              <code className="flex-1 overflow-x-auto rounded bg-white px-2.5 py-1.5 font-mono text-xs text-[#132E25]">
                {unauthorizedLineUserId}
              </code>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(unauthorizedLineUserId);
                  setCopiedId(true);
                  setTimeout(() => setCopiedId(false), 2000);
                }}
                className="rounded-lg bg-[#6B7A3B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#58652f]"
              >
                {copiedId ? "คัดลอกแล้ว" : "คัดลอก"}
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={retryAuth}
          className="mt-4 w-full rounded-xl bg-[#132E25] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1d4336]"
        >
          ตรวจสอบใหม่อีกครั้ง
        </button>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-rose-300 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-rose-800">
          ไม่สามารถเข้าสู่ระบบได้
        </h2>
        <p className="mt-1 text-sm text-[#5d6a64]">{errorMessage}</p>
        <button
          type="button"
          onClick={retryAuth}
          className="mt-4 rounded-xl bg-[#132E25] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1d4336]"
        >
          ลองใหม่
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {admin?.isDevBypass && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <strong>Local Dev Mode:</strong> กำลังใช้งานแบบไม่ต้องล็อกอิน LINE
          (เนื่องจากยังไม่ได้ตั้งค่า <code>LINE_CHANNEL_ID</code> /{" "}
          <code>NEXT_PUBLIC_LIFF_ID</code>)
        </div>
      )}
      {children}
    </div>
  );
}
