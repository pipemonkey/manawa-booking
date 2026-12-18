"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLiffAuth } from "@/components/LiffAuthProvider";

interface HealthState {
  supabaseConfigured: boolean;
  lineAuthConfigured: boolean;
  liffConfigured: boolean;
  devBypassAllowed: boolean;
}

export default function HomePage() {
  const { admin, status } = useLiffAuth();
  const [health, setHealth] = useState<HealthState | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((res) => res.json())
      .then((data) => setHealth(data as HealthState))
      .catch(() => setHealth(null));
  }, []);

  return (
    <div className="animate-fade-up space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-[#C2A66E]/30 bg-gradient-to-br from-[#132E25] via-[#17392e] to-[#0f251e] p-7 text-[#F5F3EE] shadow-[0_20px_50px_-20px_rgba(19,46,37,0.55)] sm:p-10">
        {/* Subtle lakeside ripple motif */}
        <svg
          aria-hidden="true"
          viewBox="0 0 400 220"
          className="pointer-events-none absolute -top-6 -right-10 h-64 w-80 text-[#C2A66E]/12"
          fill="none"
        >
          <circle cx="260" cy="110" r="52" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="260" cy="110" r="88" stroke="currentColor" strokeWidth="1" />
          <circle cx="260" cy="110" r="126" stroke="currentColor" strokeWidth="0.8" />
          <path
            d="M40 185 Q 130 155 220 185 T 390 185"
            stroke="currentColor"
            strokeWidth="1.2"
          />
        </svg>

        <div className="relative">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#C2A66E]/40 bg-[#C2A66E]/10 px-3 py-1 text-xs font-medium text-[#eadfc7]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#C2A66E]" />
            Manawa Lakeside • เขื่อนป่าสักชลสิทธิ์ จ.ลพบุรี
          </div>

          <h1 className="mt-4 font-display text-3xl font-semibold tracking-wide text-[#F5F3EE] sm:text-4xl">
            Manawa Lakeside{" "}
            <span className="italic text-[#C2A66E]">Booking Studio</span>
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#d4ddd8]">
            ระบบจัดการสำหรับแอดมินภายใน เพื่อเช็ควันว่าง คำนวณราคาโปรเปิดตัว
            2026 สร้างข้อความสรุปส่งลูกค้าทาง LINE OA
            และติดตามปฏิทินการจองแบบไม่ทับซ้อน
          </p>

          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="/calculator"
              className="inline-flex items-center gap-2 rounded-xl bg-[#6B7A3B] px-5 py-3 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#58652f] active:scale-[0.98]"
            >
              คำนวณราคา &amp; เช็ควันว่าง
              <span aria-hidden="true">→</span>
            </Link>
              <Link
              href="/admin"
              className="inline-flex items-center gap-2 rounded-xl border border-[#C2A66E]/40 bg-white/5 px-5 py-3 text-sm font-semibold text-[#F5F3EE] transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/10 active:scale-[0.98]"
            >
              เปิดปฏิทิน &amp; รายการจอง
            </Link>
            <Link
              href="/templates"
              className="inline-flex items-center gap-2 rounded-xl border border-[#C2A66E]/40 bg-white/5 px-5 py-3 text-sm font-semibold text-[#F5F3EE] transition-all duration-200 hover:-translate-y-0.5 hover:bg-white/10 active:scale-[0.98]"
            >
              Template ข้อความ
            </Link>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <Link
          href="/calculator"
          className="manawa-card group rounded-2xl p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#6B7A3B]"
        >
          <div className="flex items-start justify-between gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#132E25]/8 text-lg">
              🧮
            </span>
            <span className="rounded-full border border-[#e1dacb] bg-[#FAF8F4] px-2.5 py-0.5 text-[11px] font-semibold text-[#6B7A3B]">
              /calculator
            </span>
          </div>
          <h2 className="mt-4 text-lg font-bold text-[#132E25] transition-colors group-hover:text-[#6B7A3B]">
            Availability &amp; Price Calculator
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#5a6862]">
            คำนวณเรตวันธรรมดา / ศุกร์–เสาร์ / วันหยุด / ปีใหม่,
            ค่าเสริมผู้เข้าพักเกิน 12 ท่าน และส่วนลดพักต่อเนื่อง 2+ คืน พร้อมปุ่ม
            Copy Master Text ส่งลูกค้าทันที
          </p>
          <div className="mt-4 text-xs font-semibold text-[#6B7A3B]">
            เปิดเครื่องคำนวณ →
          </div>
        </Link>

        <Link
          href="/admin"
          className="manawa-card group rounded-2xl p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#6B7A3B]"
        >
          <div className="flex items-start justify-between gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#132E25]/8 text-lg">
              📅
            </span>
            <span className="rounded-full border border-[#e1dacb] bg-[#FAF8F4] px-2.5 py-0.5 text-[11px] font-semibold text-[#6B7A3B]">
              /admin
            </span>
          </div>
          <h2 className="mt-4 text-lg font-bold text-[#132E25] transition-colors group-hover:text-[#6B7A3B]">
            Admin Calendar &amp; Booking List
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#5a6862]">
            ปฏิทินรายเดือนแยกสีตามสถานะชำระเงิน (รอโอน, มัดจำแล้ว, ครบแล้ว,
            ยกเลิก), ตารางสรุปยอดรายเดือน, แก้ไขข้อมูลการจอง
            และจัดการวันหยุดพิเศษ
          </p>
          <div className="mt-4 text-xs font-semibold text-[#6B7A3B]">
            เปิดปฏิทินแอดมิน →
          </div>
        </Link>

        <Link
          href="/templates"
          className="manawa-card group rounded-2xl p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#6B7A3B]"
        >
          <div className="flex items-start justify-between gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#132E25]/8 text-lg">
              💬
            </span>
            <span className="rounded-full border border-[#e1dacb] bg-[#FAF8F4] px-2.5 py-0.5 text-[11px] font-semibold text-[#6B7A3B]">
              /templates
            </span>
          </div>
          <h2 className="mt-4 text-lg font-bold text-[#132E25] transition-colors group-hover:text-[#6B7A3B]">
            Message Templates
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#5a6862]">
            เลือกการจองของลูกค้าแล้วเลือก Journey (Step 1–7) เพื่อสร้างข้อความ
            LINE OA อัตโนมัติ พร้อมแก้ไขและก๊อปส่งได้ทันที
          </p>
          <div className="mt-4 text-xs font-semibold text-[#6B7A3B]">
            เปิด Template ข้อความ →
          </div>
        </Link>
      </section>

      <section className="manawa-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-semibold text-[#132E25]">
            สถานะการเชื่อมต่อระบบ
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e1dacb] bg-[#FAF8F4] px-3 py-1">
              <span
                className={`h-2 w-2 rounded-full ${
                  health?.supabaseConfigured ? "bg-emerald-500" : "bg-rose-500"
                }`}
              />
              <span className="text-[#5a6862]">Supabase:</span>
              <strong className="text-[#132E25]">
                {health === null
                  ? "กำลังตรวจ..."
                  : health.supabaseConfigured
                    ? "เชื่อมต่อแล้ว"
                    : "ยังไม่ตั้งค่า"}
              </strong>
            </span>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e1dacb] bg-[#FAF8F4] px-3 py-1">
              <span
                className={`h-2 w-2 rounded-full ${
                  health?.lineAuthConfigured && health?.liffConfigured
                    ? "bg-emerald-500"
                    : "bg-amber-500"
                }`}
              />
              <span className="text-[#5a6862]">LINE LIFF:</span>
              <strong className="text-[#132E25]">
                {health === null
                  ? "กำลังตรวจ..."
                  : health.lineAuthConfigured && health.liffConfigured
                    ? "พร้อมใช้งาน"
                    : "รอเชื่อม LINE OA"}
              </strong>
            </span>

            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e1dacb] bg-[#FAF8F4] px-3 py-1">
              <span className="h-2 w-2 rounded-full bg-[#6B7A3B]" />
              <span className="text-[#5a6862]">เซสชัน:</span>
              <strong className="text-[#132E25]">
                {status === "ready" && admin
                  ? admin.isDevBypass
                    ? "Local Dev Mode"
                    : admin.displayName
                  : status === "loading"
                    ? "กำลังโหลด..."
                    : "ยังไม่ผ่านการยืนยัน"}
              </strong>
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
