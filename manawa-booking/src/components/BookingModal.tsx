"use client";

import React, { useState } from "react";
import {
  addDays,
  diffNights,
  formatThaiDate,
  formatThb,
  getTodayBangkokIso,
} from "@/lib/dates";
import {
  HOUSE_COMPLIMENTARY_ITEMS,
  SHEEP_ACTIVITY_NOTE,
  buildBookingPaymentRequestText,
} from "@/lib/line-messages";
import { DAMAGE_DEPOSIT_AMOUNT, computePaymentSplit } from "@/lib/pricing";
import {
  BOOKING_STATUS_META,
  BOOKING_STATUS_ORDER,
  PRIMARY_CHANNELS,
  REFERRAL_SOURCES,
  type PaymentFlagsState,
  syncPaymentFlagsWithStatus,
  updatePaymentFlagAndSyncStatus,
} from "@/lib/status-meta";
import type {
  Booking,
  BookingStatus,
  PrimaryChannel,
  ReferralSource,
} from "@/lib/types";
import { useLiffAuth } from "./LiffAuthProvider";

export const PRESET_REQUESTS = [
  "หมูกระทะ",
  "ขอเตียงเสริม",
  "เข้าพักก่อนเวลา",
  "เช็คเอาท์สาย",
  "จัดวันเกิด / ปาร์ตี้",
  "นำสัตว์เลี้ยงเข้าพัก",
];

export interface BookingDraft {
  id?: string;
  booking_no?: string;
  guest_name: string;
  guest_phone: string;
  primary_channel: PrimaryChannel;
  referral_source: ReferralSource | "";
  check_in: string;
  check_out: string;
  adults_count: number;
  kids_6_17_count: number;
  kids_under_6_count: number;
  subtotal_price: number;
  manual_discount: number;
  total_price: number;
  is_deposit_paid: boolean;
  is_balance_paid: boolean;
  is_damage_deposit_paid: boolean;
  is_damage_deposit_refunded?: boolean;
  status: BookingStatus;
  special_requests: string[];
  remarks: string;
}

interface BookingModalProps {
  open: boolean;
  initialData: BookingDraft;
  onClose: () => void;
  onSaved: (booking: Booking) => void;
}

export function BookingModal({
  open,
  initialData,
  onClose,
  onSaved,
}: BookingModalProps) {
  const { apiFetch, bankAccountInfo } = useLiffAuth();
  const [form, setForm] = useState<BookingDraft>(initialData);
  const [customRequest, setCustomRequest] = useState("");
  const [saving, setSaving] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdBooking, setCreatedBooking] = useState<Booking | null>(null);
  const [copiedLineText, setCopiedLineText] = useState(false);

  if (!open) return null;

  const today = getTodayBangkokIso();
  const minCheckOut = (() => {
    try {
      return addDays(form.check_in, 1);
    } catch {
      return undefined;
    }
  })();
  const nights = (() => {
    try {
      return diffNights(form.check_in, form.check_out);
    } catch {
      return 0;
    }
  })();

  const split = computePaymentSplit(form.total_price);

  const toggleRequest = (tag: string) => {
    setForm((prev) => ({
      ...prev,
      special_requests: prev.special_requests.includes(tag)
        ? prev.special_requests.filter((t) => t !== tag)
        : [...prev.special_requests, tag],
    }));
  };

  const addCustomRequest = () => {
    const trimmed = customRequest.trim();
    if (!trimmed) return;
    if (!form.special_requests.includes(trimmed)) {
      setForm((prev) => ({
        ...prev,
        special_requests: [...prev.special_requests, trimmed],
      }));
    }
    setCustomRequest("");
  };

  const handleSubtotalChange = (nextSubtotal: number) => {
    const safeSub = Math.max(0, nextSubtotal);
    setForm((p) => ({
      ...p,
      subtotal_price: safeSub,
      total_price: Math.max(0, safeSub - p.manual_discount),
    }));
  };

  const handleManualDiscountChange = (nextDiscount: number) => {
    const safeDisc = Math.max(0, nextDiscount);
    setForm((p) => ({
      ...p,
      manual_discount: safeDisc,
      total_price: Math.max(0, p.subtotal_price - safeDisc),
    }));
  };

  const handleRecalculatePrice = async () => {
    setRecalculating(true);
    setError(null);
    try {
      const res = await apiFetch("/api/calculate", {
        method: "POST",
        body: JSON.stringify({
          checkIn: form.check_in,
          checkOut: form.check_out,
          adultsCount: form.adults_count,
          kids6To17Count: form.kids_6_17_count,
          kidsUnder6Count: form.kids_under_6_count,
          manualDiscount: form.manual_discount,
          excludeBookingId: form.id,
        }),
      });
      const data = (await res.json()) as {
        calculation?: {
          subtotalBeforeManualDiscount: number;
          manualDiscount: number;
          totalPrice: number;
        };
        isAvailable?: boolean;
        error?: string;
      };
      if (!res.ok || !data.calculation) {
        setError(data.error ?? "ไม่สามารถคำนวณราคาใหม่ได้");
        return;
      }
      setForm((prev) => ({
        ...prev,
        subtotal_price: data.calculation!.subtotalBeforeManualDiscount,
        manual_discount: data.calculation!.manualDiscount,
        total_price: data.calculation!.totalPrice,
      }));
      if (data.isAvailable === false) {
        setError("คำเตือน: ช่วงวันที่นี้ซ้อนทับกับการจองอื่นอยู่");
      }
    } catch {
      setError("เกิดข้อผิดพลาดในการคำนวณราคา");
    } finally {
      setRecalculating(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const res = await apiFetch("/api/bookings", {
        method: "POST",
        body: JSON.stringify({
          guest_name: form.guest_name,
          guest_phone: form.guest_phone || null,
          primary_channel: form.primary_channel,
          referral_source: form.referral_source || null,
          check_in: form.check_in,
          check_out: form.check_out,
          adults_count: form.adults_count,
          kids_6_17_count: form.kids_6_17_count,
          kids_under_6_count: form.kids_under_6_count,
          subtotal_price: form.subtotal_price,
          manual_discount: form.manual_discount,
          total_price: form.total_price,
          is_deposit_paid: form.is_deposit_paid,
          is_balance_paid: form.is_balance_paid,
          is_damage_deposit_paid: form.is_damage_deposit_paid,
          is_damage_deposit_refunded: Boolean(form.is_damage_deposit_refunded),
          status: form.status,
          special_requests: form.special_requests,
          remarks: form.remarks || null,
        }),
      });

      const data = (await res.json()) as { booking?: Booking; error?: string };
      if (!res.ok || !data.booking) {
        setError(data.error ?? "ไม่สามารถบันทึกการจองได้");
        return;
      }

      setCreatedBooking(data.booking);
      onSaved(data.booking);
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setSaving(false);
    }
  };

  // Slide 7: Post-creation summary + LINE OA copy screen
  if (createdBooking) {
    const paymentRequestText = buildBookingPaymentRequestText(
      createdBooking,
      bankAccountInfo,
    );

    const handleCopyPaymentText = async () => {
      await navigator.clipboard.writeText(paymentRequestText);
      setCopiedLineText(true);
      setTimeout(() => setCopiedLineText(false), 2200);
    };

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d1f18]/60 p-3 backdrop-blur-sm sm:p-4">
        <div className="animate-modal-in max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-[#C2A66E]/35 bg-[#F5F3EE] shadow-2xl">
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#C2A66E]/25 bg-[#132E25] px-5 py-4 text-[#F5F3EE]">
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-xs font-bold text-emerald-200">
                  {createdBooking.booking_no}
                </span>
                <h2 className="text-lg font-bold">บันทึกการจองสำเร็จแล้ว</h2>
              </div>
              <p className="mt-0.5 text-xs text-[#C2A66E]">
                ลงปฏิทินและตารางเรียบร้อย • คัดลอกข้อความด้านล่างส่งให้ลูกค้าทาง
                LINE OA ได้เลย
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-2.5 py-1 text-sm text-[#e3e7e4] transition hover:bg-white/10"
            >
              ✕
            </button>
          </div>

          <div className="space-y-4 p-5">
            <div className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs text-emerald-950">
              ✅ จองให้คุณ <strong>{createdBooking.guest_name}</strong> (
              {formatThaiDate(createdBooking.check_in, false)} –{" "}
              {formatThaiDate(createdBooking.check_out, false)}) ยอดรวม{" "}
              <strong>
                {formatThb(Number(createdBooking.total_price))} บาท
              </strong>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold text-[#132E25]">
                  ข้อความ LINE OA (รายละเอียดการจองและการชำระเงิน)
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyPaymentText()}
                  className="rounded-xl bg-[#132E25] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1d4336] active:scale-[0.98]"
                >
                  {copiedLineText ? "คัดลอกแล้ว ✓" : "📋 Copy ข้อความส่งลูกค้า"}
                </button>
              </div>

              <div className="max-h-[46vh] overflow-y-auto rounded-2xl border border-[#d7e2d5] bg-[#eef5ec] p-4">
                <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#132E25]">
                  {paymentRequestText}
                </pre>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-[#e1dacb] pt-3">
              <button
                type="button"
                onClick={() => void handleCopyPaymentText()}
                className="rounded-xl bg-[#6B7A3B] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#58652f] active:scale-[0.98]"
              >
                {copiedLineText
                  ? "คัดลอกข้อความเรียบร้อย ✓"
                  : "📋 คัดลอกข้อความส่งลูกค้า"}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[#e1dacb] bg-white px-4 py-2.5 text-sm font-medium text-[#132E25] transition hover:bg-[#FAF8F4]"
              >
                เสร็จสิ้น
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d1f18]/60 p-3 backdrop-blur-sm sm:p-4">
      <div className="animate-modal-in max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-[#C2A66E]/35 bg-[#F5F3EE] shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#C2A66E]/25 bg-[#132E25] px-5 py-4 text-[#F5F3EE]">
          <div>
            <h2 className="text-lg font-bold">+ สร้างการจองนี้</h2>
            <p className="text-xs text-[#C2A66E]">
              {nights > 0
                ? `ระยะเวลาเข้าพัก ${nights} คืน • ระบบจะสร้างรหัส MNW-XXXX อัตโนมัติ`
                : "กรุณาเลือกวันเข้าพัก"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-2.5 py-1 text-sm text-[#e3e7e4] transition hover:bg-white/10"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error && (
            <div className="rounded-2xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
              {error}
            </div>
          )}

          {/* Guest Name & Phone */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#132E25]">
                ชื่อผู้จอง *
              </label>
              <input
                type="text"
                required
                value={form.guest_name}
                onChange={(e) =>
                  setForm((p) => ({ ...p, guest_name: e.target.value }))
                }
                placeholder="เช่น คุณสมชาย"
                className="w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm outline-none transition focus:border-[#6B7A3B] focus:ring-2 focus:ring-[#6B7A3B]/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#132E25]">
                เบอร์โทรศัพท์
              </label>
              <input
                type="tel"
                value={form.guest_phone}
                onChange={(e) =>
                  setForm((p) => ({ ...p, guest_phone: e.target.value }))
                }
                placeholder="08X-XXX-XXXX"
                className="w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm outline-none transition focus:border-[#6B7A3B] focus:ring-2 focus:ring-[#6B7A3B]/20"
              />
            </div>
          </div>

          {/* Channels (Slide 6) */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#132E25]">
                ช่องทางหลักที่คุยกับลูกค้า *
              </label>
              <select
                value={form.primary_channel}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    primary_channel: e.target.value as PrimaryChannel,
                  }))
                }
                className="w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm font-medium outline-none transition focus:border-[#6B7A3B]"
              >
                {PRIMARY_CHANNELS.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#132E25]">
                เค้ารู้จักเราทางไหน{" "}
                <span className="font-normal text-[#5a6862]">(Optional)</span>
              </label>
              <select
                value={form.referral_source}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    referral_source: e.target.value as ReferralSource | "",
                  }))
                }
                className="w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm outline-none transition focus:border-[#6B7A3B]"
              >
                <option value="">— ไม่ระบุ —</option>
                {REFERRAL_SOURCES.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Check-in / Check-out */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#132E25]">
                วันเช็คอิน (15:00) *
              </label>
              <input
                type="date"
                required
                min={today}
                value={form.check_in}
                onChange={(e) => {
                  const nextIn = e.target.value;
                  setForm((p) => ({
                    ...p,
                    check_in: nextIn,
                    check_out:
                      nextIn && p.check_out && nextIn >= p.check_out
                        ? addDays(nextIn, 1)
                        : p.check_out,
                  }));
                }}
                className="w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm outline-none transition focus:border-[#6B7A3B] focus:ring-2 focus:ring-[#6B7A3B]/20"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#132E25]">
                วันเช็คเอาท์ (11:00) *
              </label>
              <input
                type="date"
                required
                min={minCheckOut}
                value={form.check_out}
                onChange={(e) =>
                  setForm((p) => ({ ...p, check_out: e.target.value }))
                }
                className="w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm outline-none transition focus:border-[#6B7A3B] focus:ring-2 focus:ring-[#6B7A3B]/20"
              />
            </div>
          </div>

          {/* Guest Counts */}
          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#132E25]">
                ผู้ใหญ่ (18+)
              </label>
              <input
                type="number"
                min={1}
                value={form.adults_count}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    adults_count: Math.max(1, Number(e.target.value) || 1),
                  }))
                }
                className="tabular-nums w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm outline-none transition focus:border-[#6B7A3B] focus:ring-2 focus:ring-[#6B7A3B]/20"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#132E25]">
                เด็ก (6–17)
              </label>
              <input
                type="number"
                min={0}
                value={form.kids_6_17_count}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    kids_6_17_count: Math.max(0, Number(e.target.value) || 0),
                  }))
                }
                className="tabular-nums w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm outline-none transition focus:border-[#6B7A3B] focus:ring-2 focus:ring-[#6B7A3B]/20"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#132E25]">
                เด็ก (&lt;6 ฟรี)
              </label>
              <input
                type="number"
                min={0}
                value={form.kids_under_6_count}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    kids_under_6_count: Math.max(
                      0,
                      Number(e.target.value) || 0,
                    ),
                  }))
                }
                className="tabular-nums w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm outline-none transition focus:border-[#6B7A3B] focus:ring-2 focus:ring-[#6B7A3B]/20"
              />
            </div>
          </div>

          {/* Pricing, Payment Split & 3 Checkboxes (Slide 6) */}
          <div className="space-y-3 rounded-2xl border border-[#e1dacb] bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#132E25]">
                ยอดเงินและการชำระเงิน
              </span>
              <button
                type="button"
                onClick={() => void handleRecalculatePrice()}
                disabled={recalculating}
                className="rounded-lg border border-[#e1dacb] bg-[#FAF8F4] px-2.5 py-1 text-xs font-medium text-[#132E25] transition hover:border-[#6B7A3B] hover:bg-[#F5F3EE] disabled:opacity-50"
              >
                {recalculating ? "กำลังคำนวณ..." : "คำนวณราคาอัตโนมัติ"}
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-[#5a6862]">
                  ยอดรวมก่อนลด (บาท)
                </label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={form.subtotal_price}
                  onChange={(e) =>
                    handleSubtotalChange(Number(e.target.value) || 0)
                  }
                  className="tabular-nums w-full rounded-xl border border-[#e1dacb] bg-[#FAF8F4] px-3 py-2 text-sm font-medium outline-none transition focus:border-[#6B7A3B] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#5a6862]">
                  ลดราคาพิเศษ (บาท)
                </label>
                <input
                  type="number"
                  min={0}
                  step="100"
                  value={form.manual_discount}
                  onChange={(e) =>
                    handleManualDiscountChange(Number(e.target.value) || 0)
                  }
                  className="tabular-nums w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm font-semibold text-emerald-700 outline-none transition focus:border-[#6B7A3B]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#5a6862]">
                  ยอดรวมทั้งหมด (บาท)
                </label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  required
                  value={form.total_price}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      total_price: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="tabular-nums w-full rounded-xl border border-[#132E25]/25 bg-[#132E25]/5 px-3 py-2 text-sm font-bold text-[#132E25] outline-none transition focus:border-[#6B7A3B] focus:bg-white"
                />
              </div>
            </div>

            {/* Payment Breakdown Summary */}
            <div className="rounded-xl border border-[#ece5d7] bg-[#FAF8F4] p-3 text-xs text-[#132E25]">
              <div className="flex flex-wrap justify-between gap-1 font-medium">
                <span>ชำระ 1: มัดจำ 50%</span>
                <span className="tabular-nums font-bold">
                  {formatThb(split.deposit50Amount)} บาท
                </span>
              </div>
              <div className="mt-1 flex flex-wrap justify-between gap-1 font-medium">
                <span>
                  ชำระ 2: ส่วนที่เหลือ 50% ({formatThb(split.remaining50Amount)}
                  ) + ประกันความเสียหาย {formatThb(DAMAGE_DEPOSIT_AMOUNT)}
                </span>
                <span className="tabular-nums font-bold text-[#6B7A3B]">
                  รวม {formatThb(split.remainingWithDamageDeposit)} บาท
                </span>
              </div>
            </div>

            {/* 3 Payment Checkboxes */}
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-[#132E25]">
                เช็คสถานะรายการที่ชำระแล้ว (Sync กับสถานะอัตโนมัติ)
              </span>
              <div className="grid gap-2 sm:grid-cols-3">
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#e1dacb] bg-[#FAF8F4] px-3 py-2 text-xs font-medium text-[#132E25] transition hover:border-[#6B7A3B]">
                  <input
                    type="checkbox"
                    checked={form.is_deposit_paid}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setForm((p) => {
                        const synced = updatePaymentFlagAndSyncStatus(
                          {
                            is_deposit_paid: p.is_deposit_paid,
                            is_balance_paid: p.is_balance_paid,
                            is_damage_deposit_paid: p.is_damage_deposit_paid,
                            is_damage_deposit_refunded: Boolean(
                              p.is_damage_deposit_refunded,
                            ),
                          },
                          "is_deposit_paid",
                          checked,
                        );
                        return { ...p, ...synced };
                      });
                    }}
                    className="h-4 w-4 accent-[#6B7A3B]"
                  />
                  <span>
                    เงินมัดจำ{" "}
                    <span className="tabular-nums text-[#5a6862]">
                      ({formatThb(split.deposit50Amount)})
                    </span>
                  </span>
                </label>

                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#e1dacb] bg-[#FAF8F4] px-3 py-2 text-xs font-medium text-[#132E25] transition hover:border-[#6B7A3B]">
                  <input
                    type="checkbox"
                    checked={form.is_balance_paid}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setForm((p) => {
                        const synced = updatePaymentFlagAndSyncStatus(
                          {
                            is_deposit_paid: p.is_deposit_paid,
                            is_balance_paid: p.is_balance_paid,
                            is_damage_deposit_paid: p.is_damage_deposit_paid,
                            is_damage_deposit_refunded: Boolean(
                              p.is_damage_deposit_refunded,
                            ),
                          },
                          "is_balance_paid",
                          checked,
                        );
                        return { ...p, ...synced };
                      });
                    }}
                    className="h-4 w-4 accent-[#6B7A3B]"
                  />
                  <span>
                    เงินส่วนที่เหลือ{" "}
                    <span className="tabular-nums text-[#5a6862]">
                      ({formatThb(split.remaining50Amount)})
                    </span>
                  </span>
                </label>

                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#e1dacb] bg-[#FAF8F4] px-3 py-2 text-xs font-medium text-[#132E25] transition hover:border-[#6B7A3B]">
                  <input
                    type="checkbox"
                    checked={form.is_damage_deposit_paid}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setForm((p) => {
                        const synced = updatePaymentFlagAndSyncStatus(
                          {
                            is_deposit_paid: p.is_deposit_paid,
                            is_balance_paid: p.is_balance_paid,
                            is_damage_deposit_paid: p.is_damage_deposit_paid,
                            is_damage_deposit_refunded: Boolean(
                              p.is_damage_deposit_refunded,
                            ),
                          },
                          "is_damage_deposit_paid",
                          checked,
                        );
                        return { ...p, ...synced };
                      });
                    }}
                    className="h-4 w-4 accent-[#6B7A3B]"
                  />
                  <span>
                    ค่าประกัน{" "}
                    <span className="tabular-nums text-[#5a6862]">
                      ({formatThb(DAMAGE_DEPOSIT_AMOUNT)})
                    </span>
                  </span>
                </label>
              </div>
              {!form.is_deposit_paid &&
                (form.is_balance_paid || form.is_damage_deposit_paid) && (
                  <p className="mt-1.5 text-[11px] text-amber-700">
                    * สถานะจะเป็น &ldquo;รอโอนมัดจำ&rdquo; จนกว่าจะติ๊กช่อง &ldquo;เงินมัดจำ&rdquo; (และต้องติ๊กครบทั้ง 3 ช่องจึงจะเป็น &ldquo;ชำระครบแล้ว&rdquo;)
                  </p>
                )}
              {form.is_deposit_paid &&
                form.is_balance_paid !== form.is_damage_deposit_paid && (
                  <p className="mt-1.5 text-[11px] text-[#5a6862]">
                    * ต้องติ๊กครบทั้ง 3 ช่อง (มัดจำ + ส่วนที่เหลือ + ค่าประกัน 5,000) จึงจะเปลี่ยนเป็น &ldquo;ชำระครบแล้ว&rdquo;
                  </p>
                )}
            </div>

            {/* Status Dropdown */}
            <div>
              <label className="mb-1 block text-xs text-[#5a6862]">
                สถานะการชำระ
              </label>
              <select
                value={form.status}
                onChange={(e) => {
                  const nextStatus = e.target.value as BookingStatus;
                  setForm((p) => {
                    const currentFlags: PaymentFlagsState = {
                      is_deposit_paid: p.is_deposit_paid,
                      is_balance_paid: p.is_balance_paid,
                      is_damage_deposit_paid: p.is_damage_deposit_paid,
                      is_damage_deposit_refunded: Boolean(
                        p.is_damage_deposit_refunded,
                      ),
                    };
                    return {
                      ...p,
                      ...syncPaymentFlagsWithStatus(nextStatus, currentFlags),
                    };
                  });
                }}
                className="w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm font-medium outline-none transition focus:border-[#6B7A3B]"
              >
                {BOOKING_STATUS_ORDER.map((key) => (
                  <option key={key} value={key}>
                    {BOOKING_STATUS_META[key].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Special Requests + Default House Complimentary Preview */}
          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-[#132E25]">
              คำขอพิเศษ (Special Requests)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_REQUESTS.map((tag) => {
                const active = form.special_requests.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleRequest(tag)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition active:scale-95 ${
                      active
                        ? "border-[#6B7A3B] bg-[#6B7A3B] text-white"
                        : "border-[#e1dacb] bg-white text-[#132E25] hover:border-[#6B7A3B]"
                    }`}
                  >
                    {active ? "✓ " : "+ "}
                    {tag}
                  </button>
                );
              })}
              {form.special_requests
                .filter((t) => !PRESET_REQUESTS.includes(t))
                .map((custom) => (
                  <button
                    key={custom}
                    type="button"
                    onClick={() => toggleRequest(custom)}
                    className="rounded-full border border-[#6B7A3B] bg-[#6B7A3B] px-3 py-1 text-xs font-medium text-white"
                  >
                    ✓ {custom} ×
                  </button>
                ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={customRequest}
                onChange={(e) => setCustomRequest(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustomRequest();
                  }
                }}
                placeholder="เพิ่มคำขออื่น ๆ..."
                className="flex-1 rounded-xl border border-[#e1dacb] bg-white px-3 py-1.5 text-xs outline-none transition focus:border-[#6B7A3B]"
              />
              <button
                type="button"
                onClick={addCustomRequest}
                className="rounded-xl border border-[#e1dacb] bg-white px-3 py-1.5 text-xs font-medium text-[#132E25] transition hover:bg-[#FAF8F4]"
              >
                เพิ่มแท็ก
              </button>
            </div>

            <div className="rounded-2xl border border-[#ece5d7] bg-white/75 px-3.5 py-2.5 text-[11px] leading-relaxed text-[#5a6862]">
              <div className="font-semibold text-[#132E25]">
                🎁 คำขอพื้นฐาน (เตรียมให้พิเศษจากที่พัก — แนบในข้อความยืนยันอัตโนมัติ)
              </div>
              {HOUSE_COMPLIMENTARY_ITEMS.map((line) => (
                <div key={line}>{line}</div>
              ))}
              <div className="mt-1">{SHEEP_ACTIVITY_NOTE}</div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#132E25]">
              หมายเหตุเพิ่มเติม (Remarks)
            </label>
            <textarea
              rows={2}
              value={form.remarks}
              onChange={(e) =>
                setForm((p) => ({ ...p, remarks: e.target.value }))
              }
              placeholder="บันทึกเพิ่มเติมสำหรับแอดมิน..."
              className="w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm outline-none transition focus:border-[#6B7A3B] focus:ring-2 focus:ring-[#6B7A3B]/20"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[#e1dacb] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#e1dacb] bg-white px-4 py-2 text-sm font-medium text-[#132E25] transition hover:bg-[#FAF8F4]"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#6B7A3B] px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#58652f] active:scale-[0.98] disabled:opacity-50"
            >
              {saving ? "กำลังบันทึก..." : "ยืนยันสร้างการจอง"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
