"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/AuthGuard";
import { useLiffAuth } from "@/components/LiffAuthProvider";
import { diffNights, formatThaiDate, formatThb } from "@/lib/dates";
import {
  JOURNEY_STEPS,
  type JourneyStepId,
  formatGuestCountSummary,
} from "@/lib/line-messages";
import { computePaymentSplit } from "@/lib/pricing";
import { BOOKING_STATUS_META, isInactiveBookingStatus } from "@/lib/status-meta";
import type { Booking } from "@/lib/types";

function TemplatesContent() {
  const { apiFetch, bankAccountInfo } = useLiffAuth();
  const defaultGuideUrl = process.env.NEXT_PUBLIC_MANAWA_GUIDE_URL?.trim() ?? "";

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [bookingSearch, setBookingSearch] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [selectedBookingId, setSelectedBookingId] = useState("");
  const [selectedStepId, setSelectedStepId] =
    useState<JourneyStepId>("step_1_inquiry");

  const [includeGuide, setIncludeGuide] = useState(Boolean(defaultGuideUrl));
  const [guideUrl, setGuideUrl] = useState(defaultGuideUrl);
  const [customOverride, setCustomOverride] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadBookings() {
      try {
        const res = await apiFetch("/api/bookings");
        const data = (await res.json()) as {
          bookings?: Booking[];
          error?: string;
        };
        if (cancelled) return;

        if (!res.ok) {
          setError(data.error ?? "ไม่สามารถโหลดรายการจองได้");
          return;
        }
        setBookings(data.bookings ?? []);
      } catch {
        if (!cancelled) {
          setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadBookings();

    return () => {
      cancelled = true;
    };
  }, [apiFetch]);

  const selectableBookings = useMemo(() => {
    const q = bookingSearch.trim().toLowerCase();
    return bookings.filter((b) => {
      if (!showInactive && isInactiveBookingStatus(b.status)) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        b.booking_no,
        b.guest_name,
        b.guest_phone,
        b.check_in,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [bookings, bookingSearch, showInactive]);

  const selectedBooking = useMemo(
    () => bookings.find((b) => b.id === selectedBookingId) ?? null,
    [bookings, selectedBookingId],
  );

  const selectedStep = useMemo(
    () =>
      JOURNEY_STEPS.find((s) => s.id === selectedStepId) ?? JOURNEY_STEPS[0],
    [selectedStepId],
  );

  const generatedText = useMemo(
    () =>
      selectedStep.buildMessage(selectedBooking, {
        bankAccountInfo,
        includeGuide,
        guideUrl,
      }),
    [selectedStep, selectedBooking, bankAccountInfo, includeGuide, guideUrl],
  );

  const activeMessageText = customOverride ?? generatedText;
  const isEdited =
    customOverride !== null && customOverride !== generatedText;

  const handleSelectBooking = (nextId: string) => {
    setSelectedBookingId(nextId);
    setCustomOverride(null);
  };

  const handleSelectStep = (nextStepId: JourneyStepId) => {
    setSelectedStepId(nextStepId);
    setCustomOverride(null);
  };

  const handleCopy = async () => {
    if (!activeMessageText) return;
    await navigator.clipboard.writeText(activeMessageText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const selectedSplit = selectedBooking
    ? computePaymentSplit(Number(selectedBooking.total_price))
    : null;
  const selectedGuests = selectedBooking
    ? formatGuestCountSummary(selectedBooking)
    : null;

  return (
    <div className="animate-fade-up space-y-5">
      {/* Page Title */}
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C2A66E]/45 bg-[#eadfc7]/55 px-3 py-0.5 text-[11px] font-semibold text-[#132E25]">
          LINE OA Message Templates
        </span>
        <h1 className="mt-2 text-2xl font-bold text-[#132E25] sm:text-3xl">
          Template ข้อความ
        </h1>
        <p className="text-sm text-[#5a6862]">
          เลือกชื่อลูกค้าจากรายการจอง แล้วเลือก Journey (Step 1–7)
          เพื่อสร้างข้อความพร้อมแก้ไขและก๊อปส่งได้ทันที
        </p>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* 1. Pick a booking (Slide 14) */}
      <section className="manawa-card space-y-3 rounded-3xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#132E25]">
            1. Pick a booking — เลือกรายการจองของลูกค้า
          </h2>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-[#5a6862]">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#6B7A3B]"
            />
            <span>แสดงรายการยกเลิก / No-show ด้วย</span>
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-12">
          <div className="sm:col-span-4">
            <input
              type="search"
              value={bookingSearch}
              onChange={(e) => setBookingSearch(e.target.value)}
              placeholder="🔍 พิมพ์ค้นหาชื่อ, MNW-XXXX, เบอร์..."
              className="w-full rounded-xl border border-[#e1dacb] bg-[#FAF8F4] px-3 py-2.5 text-sm text-[#132E25] outline-none transition focus:border-[#6B7A3B] focus:bg-white"
            />
          </div>

          <div className="sm:col-span-8">
            <select
              value={selectedBookingId}
              onChange={(e) => handleSelectBooking(e.target.value)}
              disabled={loading}
              aria-label="เลือกรายการจอง"
              className="w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2.5 text-sm font-medium text-[#132E25] outline-none transition focus:border-[#6B7A3B]"
            >
              <option value="">
                {loading
                  ? "กำลังโหลดรายการจอง..."
                  : "— ยังไม่เลือกการจอง (ดูตัวอย่างข้อความ / Step 1) —"}
              </option>
              {selectableBookings.map((b) => {
                const statusLabel =
                  BOOKING_STATUS_META[b.status]?.label ?? b.status;
                return (
                  <option key={b.id} value={b.id}>
                    [{b.booking_no || b.id.slice(0, 8)}] {b.guest_name} •{" "}
                    {formatThaiDate(b.check_in, false)} –{" "}
                    {formatThaiDate(b.check_out, false)} ({statusLabel})
                  </option>
                );
              })}
            </select>
          </div>
        </div>

        {selectedBooking && selectedSplit && selectedGuests && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-2xl border border-[#ece5d7] bg-[#FAF8F4] px-4 py-2.5 text-xs text-[#132E25]">
            <span className="tabular-nums font-bold text-[#6B7A3B]">
              {selectedBooking.booking_no}
            </span>
            <span>
              ผู้จอง: <strong>{selectedBooking.guest_name}</strong>
            </span>
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${BOOKING_STATUS_META[selectedBooking.status].badgeClass}`}
            >
              {BOOKING_STATUS_META[selectedBooking.status].label}
            </span>
            <span className="tabular-nums">
              {formatThaiDate(selectedBooking.check_in, false)} –{" "}
              {formatThaiDate(selectedBooking.check_out, false)} (
              {diffNights(selectedBooking.check_in, selectedBooking.check_out)}{" "}
              คืน)
            </span>
            <span>
              {selectedGuests.totalGuests} ท่าน ({selectedGuests.breakdownText})
            </span>
            <span className="tabular-nums">
              มัดจำ 50%:{" "}
              <strong>{formatThb(selectedSplit.deposit50Amount)} ฿</strong> •
              ที่เหลือ+ประกัน:{" "}
              <strong>
                {formatThb(selectedSplit.remainingWithDamageDeposit)} ฿
              </strong>
            </span>
          </div>
        )}
      </section>

      {/* 2. Select Journey (Step 1-7) & 3. Preview / Edit / Copy */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Step 1-7 Journey Selector */}
        <section className="manawa-card space-y-2.5 rounded-3xl p-4 sm:p-5 lg:col-span-5">
          <div className="border-b border-[#ece5d7] pb-2.5">
            <h2 className="text-sm font-bold text-[#132E25]">
              2. Select Journey — เลือกขั้นตอนข้อความ
            </h2>
            <p className="text-xs text-[#5a6862]">
              Step 1–4 พร้อมใช้งานแล้ว • Step 5–7 เป็นโครงร่างรอเติมข้อความ
            </p>
          </div>

          <div className="space-y-2">
            {JOURNEY_STEPS.map((step) => {
              const active = step.id === selectedStepId;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => handleSelectStep(step.id)}
                  className={`w-full rounded-2xl border px-3.5 py-3 text-left transition ${
                    active
                      ? "border-[#132E25] bg-[#132E25] text-[#F5F3EE] shadow-sm"
                      : "border-[#e1dacb] bg-[#FAF8F4] text-[#132E25] hover:border-[#6B7A3B] hover:bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold sm:text-sm">
                      {step.title}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        step.isDraft
                          ? active
                            ? "bg-amber-400/25 text-amber-200"
                            : "bg-amber-100 text-amber-900"
                          : active
                            ? "bg-emerald-400/25 text-emerald-200"
                            : "bg-emerald-100 text-emerald-900"
                      }`}
                    >
                      {step.isDraft ? "รอเติมข้อความ" : "พร้อมใช้"}
                    </span>
                  </div>
                  <p
                    className={`mt-1 text-[11px] leading-snug ${
                      active ? "text-[#d4ddd8]" : "text-[#5a6862]"
                    }`}
                  >
                    {step.subtitle}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: Message Preview / Edit / Copy */}
        <section className="manawa-card flex flex-col space-y-3.5 rounded-3xl p-4 sm:p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ece5d7] pb-3">
            <div className="flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#06C755]" />
              <div>
                <h2 className="text-sm font-bold text-[#132E25] sm:text-base">
                  {selectedStep.title}
                </h2>
                <p className="text-xs text-[#5a6862]">
                  {selectedStep.subtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {isEdited && (
                <button
                  type="button"
                  onClick={() => setCustomOverride(null)}
                  className="rounded-xl border border-[#e1dacb] bg-white px-3 py-1.5 text-xs font-medium text-[#132E25] transition hover:bg-[#FAF8F4]"
                >
                  ↺ รีเซ็ตข้อความ
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleCopy()}
                disabled={!activeMessageText}
                className="rounded-xl bg-[#6B7A3B] px-4 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#58652f] active:scale-[0.98] disabled:opacity-40 sm:text-sm"
              >
                {copied ? "คัดลอกข้อความแล้ว ✓" : "📋 Copy ข้อความ"}
              </button>
            </div>
          </div>

          {selectedStep.requiresBooking && !selectedBooking && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
              ℹ️ ยังไม่ได้เลือกการจอง — ระบบกำลังแสดงตัวอักษร{" "}
              <code className="font-semibold">xxx</code> เป็นตัวอย่าง
              (สามารถเลือกรายการจองด้านบนเพื่อให้ระบบแทนค่าจริงอัตโนมัติ)
            </div>
          )}

          {selectedStep.isDraft && (
            <div className="rounded-2xl border border-[#C2A66E]/50 bg-[#eadfc7]/45 px-3.5 py-2.5 text-xs text-[#132E25]">
              📝 ขั้นตอนนี้เป็น <strong>โครงร่างรอเติมข้อความจริง</strong>{" "}
              — คุณสามารถพิมพ์แก้ไขในกล่องด้านล่างแล้วกด Copy ใช้งานชั่วคราวได้เลย
            </div>
          )}

          {/* Step 4 Pre-arrival Guide toggle & optional URL */}
          {selectedStepId === "step_4_pre_arrival" && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#ece5d7] bg-[#FAF8F4] px-3.5 py-2.5 text-xs">
              <label className="flex cursor-pointer items-center gap-2 font-semibold text-[#132E25]">
                <input
                  type="checkbox"
                  checked={includeGuide}
                  onChange={(e) => {
                    setIncludeGuide(e.target.checked);
                    setCustomOverride(null);
                  }}
                  className="h-4 w-4 accent-[#6B7A3B]"
                />
                <span>แนบบล็อก [Your Manawa Guide]</span>
              </label>

              {includeGuide && (
                <input
                  type="url"
                  value={guideUrl}
                  onChange={(e) => {
                    setGuideUrl(e.target.value);
                    setCustomOverride(null);
                  }}
                  placeholder="วางลิงก์ Manawa Guide ที่นี่ (ถ้ามี)..."
                  className="min-w-[220px] flex-1 rounded-xl border border-[#e1dacb] bg-white px-3 py-1.5 text-xs text-[#132E25] outline-none focus:border-[#6B7A3B]"
                />
              )}
            </div>
          )}

          {/* Editable LINE OA Message Box */}
          <div className="flex-1">
            <label className="mb-1.5 flex items-center justify-between text-xs font-medium text-[#5a6862]">
              <span>พรีวิวข้อความ LINE OA (คลิกแก้ไขข้อความก่อน Copy ได้)</span>
              {isEdited && (
                <span className="font-semibold text-[#6B7A3B]">
                  แก้ไขเฉพาะหน้าแล้ว
                </span>
              )}
            </label>
            <textarea
              rows={18}
              value={activeMessageText}
              onChange={(e) => setCustomOverride(e.target.value)}
              className="w-full rounded-2xl border border-[#d7e2d5] bg-[#eef5ec] p-4 font-sans text-xs leading-relaxed text-[#132E25] outline-none transition focus:border-[#6B7A3B] focus:ring-2 focus:ring-[#6B7A3B]/20"
            />
          </div>

          {/* Image Assets Placeholder Slot (Slide 14: มีข้อความ/ภาพก๊อปได้เลย) */}
          <div className="rounded-2xl border border-dashed border-[#d8cfbe] bg-[#FAF8F4] px-4 py-3 text-xs text-[#5a6862]">
            <div className="font-semibold text-[#132E25]">
              🖼️ รูปภาพประกอบประจำขั้นตอน
            </div>
            {selectedStep.imageAssets && selectedStep.imageAssets.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {selectedStep.imageAssets.map((img) => (
                  <a
                    key={img.src}
                    href={img.src}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-xl border border-[#e1dacb] bg-white px-3 py-1.5 font-medium text-[#132E25] hover:border-[#6B7A3B]"
                  >
                    {img.label}
                  </a>
                ))}
              </div>
            ) : (
              <p className="mt-0.5 text-[11px]">
                ยังไม่มีรูปภาพประกอบในขั้นตอนนี้ (โครงสร้างพร้อมรองรับการแนบรูปภาพให้ก๊อปส่งคู่กับข้อความในภายหลัง)
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export default function TemplatesPage() {
  return (
    <AuthGuard>
      <TemplatesContent />
    </AuthGuard>
  );
}
