"use client";

import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/AuthGuard";
import { BookingModal, type BookingDraft } from "@/components/BookingModal";
import { useLiffAuth } from "@/components/LiffAuthProvider";
import {
  addDays,
  formatThaiDate,
  formatThb,
  getTodayBangkokIso,
} from "@/lib/dates";
import {
  BASE_GUEST_QUOTA,
  DAMAGE_DEPOSIT_AMOUNT,
  MAX_RECOMMENDED_GUESTS,
  buildMasterText,
  calculateBookingPrice,
} from "@/lib/pricing";
import { BOOKING_STATUS_META, NIGHT_RATE_BADGE } from "@/lib/status-meta";
import type {
  Booking,
  BookingDateSlot,
  NearbyDateSuggestion,
  PriceCalculation,
} from "@/lib/types";

interface CalculateApiResponse {
  isAvailable: boolean;
  isPastCheckIn?: boolean;
  conflicts: BookingDateSlot[];
  pendingBookings?: BookingDateSlot[];
  nearbySuggestions: NearbyDateSuggestion[];
  calculation: PriceCalculation;
  masterText: string;
  error?: string;
}

function Stepper({
  label,
  hint,
  value,
  min,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  onChange: (next: number) => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-2xl border border-[#e1dacb] bg-[#FAF8F4] px-4 py-3 transition-colors hover:border-[#C2A66E]">
      <div>
        <div className="text-sm font-semibold text-[#132E25]">{label}</div>
        {hint && <div className="text-xs text-[#5a6862]">{hint}</div>}
      </div>
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          className="h-8 w-8 rounded-xl border border-[#e1dacb] bg-white text-base font-bold text-[#132E25] shadow-2xs transition-all hover:border-[#6B7A3B] hover:bg-[#F5F3EE] active:scale-95 disabled:opacity-35"
        >
          −
        </button>
        <span className="tabular-nums w-7 text-center text-sm font-bold text-[#132E25]">
          {value}
        </span>
        <button
          type="button"
          onClick={() => onChange(value + 1)}
          className="h-8 w-8 rounded-xl border border-[#e1dacb] bg-white text-base font-bold text-[#132E25] shadow-2xs transition-all hover:border-[#6B7A3B] hover:bg-[#F5F3EE] active:scale-95"
        >
          +
        </button>
      </div>
    </div>
  );
}

function CalculatorContent() {
  const { apiFetch } = useLiffAuth();
  const today = getTodayBangkokIso();

  const [checkIn, setCheckIn] = useState(today);
  const [checkOut, setCheckOut] = useState(addDays(today, 1));
  const [adultsCount, setAdultsCount] = useState(10);
  const [kids6To17Count, setKids6To17Count] = useState(0);
  const [kidsUnder6Count, setKidsUnder6Count] = useState(0);
  const [manualDiscountInput, setManualDiscountInput] = useState("");

  const manualDiscount = Math.max(
    0,
    Math.floor(Number(manualDiscountInput) || 0),
  );

  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<CalculateApiResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [createdBanner, setCreatedBanner] = useState<string | null>(null);

  const runCalculation = useCallback(async () => {
    setLoading(true);
    setApiError(null);
    try {
      const res = await apiFetch("/api/calculate", {
        method: "POST",
        body: JSON.stringify({
          checkIn,
          checkOut,
          adultsCount,
          kids6To17Count,
          kidsUnder6Count,
          manualDiscount,
        }),
      });
      const data = (await res.json()) as CalculateApiResponse;
      if (!res.ok) {
        setApiError(data.error ?? "ไม่สามารถตรวจสอบข้อมูลได้");
        return;
      }
      setResult(data);
    } catch {
      setApiError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setLoading(false);
    }
  }, [
    apiFetch,
    checkIn,
    checkOut,
    adultsCount,
    kids6To17Count,
    kidsUnder6Count,
    manualDiscount,
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void runCalculation();
    }, 150);
    return () => clearTimeout(timer);
  }, [runCalculation]);

  const fallbackCalc = (() => {
    try {
      return calculateBookingPrice({
        checkIn,
        checkOut,
        adultsCount,
        kids6To17Count,
        kidsUnder6Count,
        manualDiscount,
      });
    } catch {
      return null;
    }
  })();

  const calc = result?.calculation ?? fallbackCalc;
  const masterText =
    result?.masterText ??
    (calc ? buildMasterText(calc, { isAvailable: true }) : "");

  const handleCheckInChange = (nextCheckIn: string) => {
    setCheckIn(nextCheckIn);
    if (nextCheckIn >= checkOut) {
      setCheckOut(addDays(nextCheckIn, 1));
    }
  };

  const handleCopyMasterText = async () => {
    if (!masterText) return;
    await navigator.clipboard.writeText(masterText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const bookingInitialDraft: BookingDraft = {
    guest_name: "",
    guest_phone: "",
    primary_channel: "LINE OA",
    referral_source: "",
    check_in: checkIn,
    check_out: checkOut,
    adults_count: adultsCount,
    kids_6_17_count: kids6To17Count,
    kids_under_6_count: kidsUnder6Count,
    subtotal_price: calc?.subtotalBeforeManualDiscount ?? 0,
    manual_discount: calc?.manualDiscount ?? 0,
    total_price: calc?.totalPrice ?? 0,
    is_deposit_paid: false,
    is_balance_paid: false,
    is_damage_deposit_paid: false,
    status: "pending_deposit",
    special_requests: [],
    remarks: "",
  };

  const billableGuests = adultsCount + kids6To17Count;

  return (
    <div className="animate-fade-up space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C2A66E]/45 bg-[#eadfc7]/55 px-3 py-0.5 text-[11px] font-semibold text-[#132E25]">
            โปรเปิดตัว 2026 • โควตาพื้นฐาน {BASE_GUEST_QUOTA} ท่าน
          </span>
          <h1 className="mt-2 text-2xl font-bold text-[#132E25] sm:text-3xl">
            คำนวณราคา &amp; เช็ควันว่าง
          </h1>
          <p className="text-sm text-[#5a6862]">
            เช็คอิน 15:00 น. / เช็คเอาท์ 11:00 น. • พร้อมข้อความสรุปส่งลูกค้าทาง
            LINE OA
          </p>
        </div>

        <button
          type="button"
          onClick={() => void runCalculation()}
          disabled={loading}
          className="rounded-xl border border-[#e1dacb] bg-white px-4 py-2 text-sm font-medium text-[#132E25] shadow-2xs transition hover:border-[#6B7A3B] hover:bg-[#FAF8F4] active:scale-[0.98] disabled:opacity-50"
        >
          {loading ? "กำลังเช็ค..." : "↻ รีเฟรชสถานะว่าง"}
        </button>
      </div>

      {createdBanner && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 shadow-2xs">
          ✅ {createdBanner}
        </div>
      )}

      {apiError && (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {apiError}
          {fallbackCalc && (
            <span className="ml-1 text-xs text-rose-700">
              (กำลังแสดงราคาคำนวณเบื้องต้นฝั่งเครื่อง ยังไม่ได้เช็ควันว่างจากฐานข้อมูล)
            </span>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Form Inputs */}
        <section className="manawa-card space-y-5 rounded-3xl p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-[#ece5d7] pb-3">
            <h2 className="text-base font-bold text-[#132E25]">
              1. วันเข้าพัก &amp; จำนวนผู้เข้าพัก
            </h2>
            {calc && (
              <span className="tabular-nums rounded-full bg-[#132E25]/8 px-2.5 py-0.5 text-xs font-semibold text-[#132E25]">
                {calc.nights} คืน
              </span>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#132E25]">
                วันเช็คอิน (15:00)
              </label>
              <input
                type="date"
                min={today}
                value={checkIn}
                onChange={(e) => handleCheckInChange(e.target.value)}
                className="w-full rounded-xl border border-[#e1dacb] bg-[#FAF8F4] px-3 py-2.5 text-sm font-medium text-[#132E25] outline-none transition focus:border-[#6B7A3B] focus:bg-white focus:ring-2 focus:ring-[#6B7A3B]/20"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#132E25]">
                วันเช็คเอาท์ (11:00)
              </label>
              <input
                type="date"
                min={addDays(checkIn, 1)}
                value={checkOut}
                onChange={(e) => setCheckOut(e.target.value)}
                className="w-full rounded-xl border border-[#e1dacb] bg-[#FAF8F4] px-3 py-2.5 text-sm font-medium text-[#132E25] outline-none transition focus:border-[#6B7A3B] focus:bg-white focus:ring-2 focus:ring-[#6B7A3B]/20"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#5a6862]">
                สัดส่วนผู้เข้าพัก
              </span>
              <span
                className={`tabular-nums rounded-full px-2.5 py-0.5 font-semibold ${
                  billableGuests > BASE_GUEST_QUOTA
                    ? "bg-amber-100 text-amber-900"
                    : "bg-emerald-100 text-emerald-900"
                }`}
              >
                {billableGuests <= BASE_GUEST_QUOTA
                  ? `อยู่ในโควตา ${billableGuests}/${BASE_GUEST_QUOTA} ท่าน`
                  : `เกินโควตา +${billableGuests - BASE_GUEST_QUOTA} ท่าน`}
              </span>
            </div>

            <Stepper
              label="ผู้ใหญ่ (18 ปีขึ้นไป)"
              hint="นับรวมในโควตา 12 ท่าน"
              value={adultsCount}
              min={1}
              onChange={setAdultsCount}
            />
            <Stepper
              label="เด็ก (6–17 ปี)"
              hint="นับรวมในโควตา 12 ท่าน (+900/คืนเมื่อเกิน)"
              value={kids6To17Count}
              min={0}
              onChange={setKids6To17Count}
            />
            <Stepper
              label="เด็กเล็ก (< 6 ปี)"
              hint="เข้าพักฟรี ไม่นับรวมในโควตา 12 ท่าน"
              value={kidsUnder6Count}
              min={0}
              onChange={setKidsUnder6Count}
            />
          </div>

          {calc?.exceedsRecommendedCapacity && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900">
              ผู้เข้าพักที่นับโควตา {calc.billableGuests} ท่าน
              เกินจำนวนแนะนำสูงสุด ({MAX_RECOMMENDED_GUESTS} ท่าน)
              กรุณายืนยันเรื่องที่นอนเสริมกับลูกค้า
            </div>
          )}
        </section>

        {/* Right: Hero Price + Availability + Breakdown + Master Text */}
        <section className="space-y-4 lg:col-span-7">
          {/* Dark Green Hero Quote & Availability Card */}
          {calc && (
            <div className="rounded-3xl border border-[#C2A66E]/35 bg-gradient-to-br from-[#132E25] via-[#17392e] to-[#0f251e] p-5 text-[#F5F3EE] shadow-[0_18px_40px_-20px_rgba(19,46,37,0.65)] sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-medium text-[#C2A66E]">
                    {formatThaiDate(calc.checkIn)} –{" "}
                    {formatThaiDate(calc.checkOut)} ({calc.nights} คืน)
                  </div>
                  <div className="mt-1 flex flex-wrap items-baseline gap-2">
                    <span className="tabular-nums font-display text-4xl font-bold tracking-tight text-[#F5F3EE] sm:text-5xl">
                      ฿{formatThb(calc.totalPrice)}
                    </span>
                    <span className="text-sm text-[#c8d4cd]">บาท</span>
                    {calc.manualDiscount > 0 && (
                      <span className="tabular-nums text-xs text-[#C2A66E] line-through">
                        ฿{formatThb(calc.subtotalBeforeManualDiscount)}
                      </span>
                    )}
                  </div>
                </div>

                {result && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                      result.isAvailable
                        ? "border-emerald-400/40 bg-emerald-400/15 text-emerald-200"
                        : "border-rose-400/40 bg-rose-400/15 text-rose-200"
                    }`}
                  >
                    {result.isAvailable
                      ? "✅ ว่างพร้อมเข้าพัก"
                      : result.isPastCheckIn
                        ? "⛔ วันที่ย้อนหลัง"
                        : "⛔ มีผู้จองแล้ว"}
                  </span>
                )}
              </div>

              {/* Payment Split Summary Note (Slide 5 Note) */}
              <div className="mt-3.5 grid gap-2 rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs text-[#dde5e0] sm:grid-cols-2">
                <div className="tabular-nums">
                  • มัดจำ 50%:{" "}
                  <span className="font-semibold text-white">
                    {formatThb(calc.deposit50Amount)} บาท
                  </span>
                </div>
                <div className="tabular-nums">
                  • ส่วนที่เหลือ 50% + ประกัน {formatThb(DAMAGE_DEPOSIT_AMOUNT)}:{" "}
                  <span className="font-semibold text-[#C2A66E]">
                    {formatThb(calc.remainingWithDamageDeposit)} บาท
                  </span>
                </div>
              </div>

              {result &&
                result.isAvailable &&
                (result.pendingBookings?.length ?? 0) > 0 && (
                  <div className="mt-4 rounded-2xl border border-amber-300/35 bg-amber-500/15 p-3 text-xs text-amber-100">
                    <div className="font-semibold">
                      ℹ️ มีคิวรอโอนมัดจำในช่วงนี้ ({result.pendingBookings!.length}{" "}
                      รายการ — ยังไม่ล็อกวัน สร้างการจองซ้อนได้):
                    </div>
                    <ul className="mt-1 space-y-0.5">
                      {result.pendingBookings!.map((p) => (
                        <li key={p.id}>
                          • {p.booking_no ? `[${p.booking_no}] ` : ""}
                          {p.guest_name} ({formatThaiDate(p.check_in, false)} –{" "}
                          {formatThaiDate(p.check_out, false)}) [รอโอนมัดจำ]
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

              {result && !result.isAvailable && result.conflicts.length > 0 && (
                <div className="mt-4 rounded-2xl border border-rose-400/30 bg-rose-950/40 p-3 text-xs text-rose-100">
                  <div className="font-semibold">รายการที่ชนกัน:</div>
                  <ul className="mt-1 space-y-0.5">
                    {result.conflicts.map((c) => (
                      <li key={c.id}>
                        • {c.booking_no ? `[${c.booking_no}] ` : ""}
                        {c.guest_name} ({formatThaiDate(c.check_in, false)} –{" "}
                        {formatThaiDate(c.check_out, false)}) [
                        {BOOKING_STATUS_META[c.status]?.label ?? c.status}]
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {result &&
                !result.isAvailable &&
                result.nearbySuggestions.length > 0 && (
                  <div className="mt-4 border-t border-white/10 pt-3">
                    <p className="mb-2 text-xs font-medium text-[#eadfc7]">
                      วันว่างใกล้เคียง ({calc.nights} คืน — คลิกเพื่อเปลี่ยน):
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {result.nearbySuggestions.map((s) => (
                        <button
                          key={`${s.checkIn}_${s.checkOut}`}
                          type="button"
                          onClick={() => {
                            setCheckIn(s.checkIn);
                            setCheckOut(s.checkOut);
                          }}
                          className="tabular-nums rounded-xl border border-[#C2A66E]/40 bg-white/10 px-3 py-1.5 text-xs font-medium text-[#F5F3EE] transition hover:border-[#6B7A3B] hover:bg-[#6B7A3B] active:scale-[0.98]"
                        >
                          {formatThaiDate(s.checkIn, false)} –{" "}
                          {formatThaiDate(s.checkOut, false)} •{" "}
                          {formatThb(s.totalPrice)} ฿
                        </button>
                      ))}
                    </div>
                  </div>
                )}

              <div className="mt-5 flex flex-wrap gap-2.5 border-t border-white/10 pt-4">
                <button
                  type="button"
                  onClick={handleCopyMasterText}
                  disabled={!masterText}
                  className="flex-1 rounded-xl border border-[#C2A66E]/45 bg-white/10 px-4 py-2.5 text-sm font-semibold text-[#F5F3EE] transition hover:bg-white/15 active:scale-[0.98] disabled:opacity-40"
                >
                  {copied ? "คัดลอกข้อความแล้ว ✓" : "📋 Copy Master Text"}
                </button>
                <button
                  type="button"
                  onClick={() => setBookingModalOpen(true)}
                  disabled={!result?.isAvailable}
                  className="flex-1 rounded-xl bg-[#6B7A3B] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#58652f] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  + สร้างการจองนี้
                </button>
              </div>
            </div>
          )}

          {/* Price Breakdown Card + Manual Discount Input (Slide 4) */}
          {calc && (
            <div className="manawa-card rounded-3xl p-5 sm:p-6">
              <h2 className="border-b border-[#ece5d7] pb-3 text-base font-bold text-[#132E25]">
                2. รายละเอียดราคาแยกตามคืน
              </h2>

              <div className="mt-3 space-y-2.5">
                {calc.nightsBreakdown.map((night) => (
                  <div
                    key={night.date}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-[#132E25]">
                        {formatThaiDate(night.date)}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${NIGHT_RATE_BADGE[night.rateType]}`}
                      >
                        {night.label}
                      </span>
                    </div>
                    <span className="tabular-nums font-semibold text-[#132E25]">
                      {formatThb(night.baseRate)} ฿
                    </span>
                  </div>
                ))}

                {calc.extraGuests > 0 && (
                  <div className="flex items-center justify-between border-t border-dashed border-[#e1dacb] pt-2.5 text-sm">
                    <span className="text-[#132E25]">
                      เสริมผู้เข้าพักเกิน {BASE_GUEST_QUOTA} ท่าน (
                      {calc.extraGuests} ท่าน ×{" "}
                      {formatThb(calc.extraGuestRatePerNight)} × {calc.nights}{" "}
                      คืน)
                    </span>
                    <span className="tabular-nums font-semibold text-[#132E25]">
                      +{formatThb(calc.extraGuestTotal)} ฿
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-dashed border-[#e1dacb] pt-2.5 text-sm">
                  <span className="text-[#5a6862]">{calc.discountReason}</span>
                  <span
                    className={`tabular-nums font-semibold ${
                      calc.discountAmount > 0
                        ? "text-emerald-700"
                        : "text-[#5a6862]"
                    }`}
                  >
                    {calc.discountAmount > 0
                      ? `-${formatThb(calc.discountAmount)} ฿`
                      : "0 ฿"}
                  </span>
                </div>

                {/* Manual Special Discount Input (Slide 4) */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#e1dacb] bg-[#FAF8F4] px-3.5 py-2.5">
                  <div>
                    <label
                      htmlFor="manual-discount-input"
                      className="block text-sm font-semibold text-[#132E25]"
                    >
                      ลดราคาพิเศษ (กรอกเลขเอง Manual)
                    </label>
                    <span className="text-xs text-[#5a6862]">
                      สำหรับเคสต่อรองราคาพิเศษหน้างาน
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs font-semibold text-[#5a6862]">
                        −
                      </span>
                      <input
                        id="manual-discount-input"
                        type="number"
                        min={0}
                        step={100}
                        inputMode="numeric"
                        placeholder="0"
                        value={manualDiscountInput}
                        onChange={(e) => setManualDiscountInput(e.target.value)}
                        className="tabular-nums w-32 rounded-xl border border-[#e1dacb] bg-white py-1.5 pr-7 pl-6 text-right text-sm font-semibold text-emerald-700 outline-none transition focus:border-[#6B7A3B] focus:ring-2 focus:ring-[#6B7A3B]/20"
                      />
                      <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-[#5a6862]">
                        ฿
                      </span>
                    </div>
                    {manualDiscount > 0 && (
                      <button
                        type="button"
                        onClick={() => setManualDiscountInput("")}
                        className="rounded-lg px-2 py-1 text-xs font-medium text-[#5a6862] transition hover:bg-white hover:text-[#132E25]"
                      >
                        ล้าง
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* LINE OA Master Text Preview (Slide 5) */}
          <div className="manawa-card rounded-3xl p-5 sm:p-6">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#06C755]" />
                <div>
                  <h2 className="text-base font-bold text-[#132E25]">
                    3. ตัวอย่างข้อความ LINE OA
                  </h2>
                  <p className="text-xs text-[#5a6862]">
                    สำหรับลูกค้าที่ถามราคาเฉยๆ ยังไม่ได้จอง
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyMasterText}
                disabled={!masterText}
                className="rounded-xl bg-[#132E25] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1d4336] active:scale-[0.98] disabled:opacity-40"
              >
                {copied ? "คัดลอกแล้ว ✓" : "คัดลอกข้อความ"}
              </button>
            </div>
            <div className="rounded-2xl rounded-tl-sm border border-[#d7e2d5] bg-[#eef5ec] p-4">
              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#132E25]">
                {masterText || "กรุณาเลือกวันที่เพื่อสร้างข้อความ"}
              </pre>
            </div>
          </div>
        </section>
      </div>

      {bookingModalOpen && (
        <BookingModal
          open={bookingModalOpen}
          initialData={bookingInitialDraft}
          onClose={() => setBookingModalOpen(false)}
          onSaved={(booking: Booking) => {
            setCreatedBanner(
              `สร้างการจอง [${booking.booking_no}] ของ "${booking.guest_name}" (${formatThaiDate(booking.check_in, false)} – ${formatThaiDate(booking.check_out, false)}) สำเร็จแล้ว`,
            );
            void runCalculation();
          }}
        />
      )}
    </div>
  );
}

export default function CalculatorPage() {
  return (
    <AuthGuard>
      <CalculatorContent />
    </AuthGuard>
  );
}
