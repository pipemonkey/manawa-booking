"use client";

import React, { useState } from "react";
import { addDays, diffNights, formatThb } from "@/lib/dates";
import {
  buildBookingConfirmedText,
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
import { PRESET_REQUESTS } from "./BookingModal";
import { useLiffAuth } from "./LiffAuthProvider";

interface BookingDetailModalProps {
  booking: Booking;
  onClose: () => void;
  onUpdated: (booking: Booking) => void;
  onDeleted: (bookingId: string) => void;
}

export function BookingDetailModal({
  booking,
  onClose,
  onUpdated,
  onDeleted,
}: BookingDetailModalProps) {
  const { apiFetch, bankAccountInfo } = useLiffAuth();

  const initialTotal = Number(booking.total_price);
  const initialDiscount = Number(booking.manual_discount ?? 0);
  const initialSubtotal =
    Number(booking.subtotal_price ?? 0) > 0
      ? Number(booking.subtotal_price)
      : initialTotal + initialDiscount;

  const [guestName, setGuestName] = useState(booking.guest_name);
  const [guestPhone, setGuestPhone] = useState(booking.guest_phone ?? "");
  const [primaryChannel, setPrimaryChannel] = useState<PrimaryChannel>(
    booking.primary_channel ?? "LINE OA",
  );
  const [referralSource, setReferralSource] = useState<ReferralSource | "">(
    booking.referral_source ?? "",
  );
  const [checkIn, setCheckIn] = useState(booking.check_in);
  const [checkOut, setCheckOut] = useState(booking.check_out);
  const [adultsCount, setAdultsCount] = useState(booking.adults_count);
  const [kids6To17Count, setKids6To17Count] = useState(booking.kids_6_17_count);
  const [kidsUnder6Count, setKidsUnder6Count] = useState(
    booking.kids_under_6_count,
  );

  const [subtotalPrice, setSubtotalPrice] = useState(initialSubtotal);
  const [manualDiscount, setManualDiscount] = useState(initialDiscount);
  const [totalPrice, setTotalPrice] = useState(initialTotal);

  const [isDepositPaid, setIsDepositPaid] = useState(
    Boolean(booking.is_deposit_paid),
  );
  const [depositSlipNote, setDepositSlipNote] = useState(
    booking.deposit_slip_note ?? "",
  );
  const [isBalancePaid, setIsBalancePaid] = useState(
    Boolean(booking.is_balance_paid),
  );
  const [balanceSlipNote, setBalanceSlipNote] = useState(
    booking.balance_slip_note ?? "",
  );
  const [isDamageDepositPaid, setIsDamageDepositPaid] = useState(
    Boolean(booking.is_damage_deposit_paid),
  );
  const [isDamageDepositRefunded, setIsDamageDepositRefunded] = useState(
    Boolean(booking.is_damage_deposit_refunded),
  );
  const [damageRefundNote, setDamageRefundNote] = useState(
    booking.damage_refund_note ?? "",
  );

  const [status, setStatus] = useState<BookingStatus>(booking.status);
  const [specialRequests, setSpecialRequests] = useState<string[]>(
    booking.special_requests ?? [],
  );
  const [customRequest, setCustomRequest] = useState("");
  const [remarks, setRemarks] = useState(booking.remarks ?? "");

  const [saving, setSaving] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copiedType, setCopiedType] = useState<"payment" | "confirmed" | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  const nights = (() => {
    try {
      return diffNights(checkIn, checkOut);
    } catch {
      return 0;
    }
  })();

  const minCheckOut = (() => {
    try {
      return addDays(checkIn, 1);
    } catch {
      return undefined;
    }
  })();

  const totalGuests = adultsCount + kids6To17Count + kidsUnder6Count;
  const split = computePaymentSplit(totalPrice);

  const applyPaymentFlagChange = (
    field: keyof PaymentFlagsState,
    checked: boolean,
  ) => {
    const synced = updatePaymentFlagAndSyncStatus(
      {
        is_deposit_paid: isDepositPaid,
        is_balance_paid: isBalancePaid,
        is_damage_deposit_paid: isDamageDepositPaid,
        is_damage_deposit_refunded: isDamageDepositRefunded,
      },
      field,
      checked,
    );
    setIsDepositPaid(synced.is_deposit_paid);
    setIsBalancePaid(synced.is_balance_paid);
    setIsDamageDepositPaid(synced.is_damage_deposit_paid);
    setIsDamageDepositRefunded(synced.is_damage_deposit_refunded);
    setStatus(synced.status);
  };

  const applyStatusChange = (nextStatus: BookingStatus) => {
    const synced = syncPaymentFlagsWithStatus(nextStatus, {
      is_deposit_paid: isDepositPaid,
      is_balance_paid: isBalancePaid,
      is_damage_deposit_paid: isDamageDepositPaid,
      is_damage_deposit_refunded: isDamageDepositRefunded,
    });
    setIsDepositPaid(synced.is_deposit_paid);
    setIsBalancePaid(synced.is_balance_paid);
    setIsDamageDepositPaid(synced.is_damage_deposit_paid);
    setIsDamageDepositRefunded(synced.is_damage_deposit_refunded);
    setStatus(synced.status);
  };

  const toggleRequest = (tag: string) => {
    setSpecialRequests((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const addCustomRequest = () => {
    const trimmed = customRequest.trim();
    if (!trimmed) return;
    if (!specialRequests.includes(trimmed)) {
      setSpecialRequests((prev) => [...prev, trimmed]);
    }
    setCustomRequest("");
  };

  const handleRecalculatePrice = async () => {
    setRecalculating(true);
    setError(null);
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
          excludeBookingId: booking.id,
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
      setSubtotalPrice(data.calculation.subtotalBeforeManualDiscount);
      setManualDiscount(data.calculation.manualDiscount);
      setTotalPrice(data.calculation.totalPrice);
      if (data.isAvailable === false) {
        setError("คำเตือน: ช่วงวันที่นี้ซ้อนทับกับการจองอื่นอยู่");
      }
    } catch {
      setError("เกิดข้อผิดพลาดในการคำนวณราคา");
    } finally {
      setRecalculating(false);
    }
  };

  const currentSnapshot = {
    guest_name: guestName,
    guest_phone: guestPhone || null,
    check_in: checkIn,
    check_out: checkOut,
    adults_count: adultsCount,
    kids_6_17_count: kids6To17Count,
    kids_under_6_count: kidsUnder6Count,
    total_price: totalPrice,
    special_requests: specialRequests,
    is_balance_paid: isBalancePaid,
    is_damage_deposit_paid: isDamageDepositPaid,
    status,
  };

  const handleCopyTemplate = async (type: "payment" | "confirmed") => {
    const text =
      type === "payment"
        ? buildBookingPaymentRequestText(currentSnapshot, bankAccountInfo)
        : buildBookingConfirmedText(currentSnapshot);
    await navigator.clipboard.writeText(text);
    setCopiedType(type);
    setTimeout(() => setCopiedType(null), 2000);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const derivedDepositAmount = isBalancePaid
      ? totalPrice
      : isDepositPaid
        ? split.deposit50Amount
        : 0;

    try {
      const res = await apiFetch(`/api/bookings/${booking.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          guest_name: guestName,
          guest_phone: guestPhone || null,
          primary_channel: primaryChannel,
          referral_source: referralSource || null,
          check_in: checkIn,
          check_out: checkOut,
          adults_count: adultsCount,
          kids_6_17_count: kids6To17Count,
          kids_under_6_count: kidsUnder6Count,
          subtotal_price: subtotalPrice,
          manual_discount: manualDiscount,
          total_price: totalPrice,
          deposit_amount: derivedDepositAmount,
          is_deposit_paid: isDepositPaid,
          deposit_slip_note: depositSlipNote || null,
          is_balance_paid: isBalancePaid,
          balance_slip_note: balanceSlipNote || null,
          is_damage_deposit_paid: isDamageDepositPaid,
          is_damage_deposit_refunded: isDamageDepositRefunded,
          damage_refund_note: damageRefundNote || null,
          status,
          special_requests: specialRequests,
          remarks: remarks || null,
        }),
      });

      const data = (await res.json()) as { booking?: Booking; error?: string };
      if (!res.ok || !data.booking) {
        setError(data.error ?? "ไม่สามารถบันทึกการแก้ไขได้");
        return;
      }

      onUpdated(data.booking);
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/bookings/${booking.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { deleted?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error ?? "ไม่สามารถลบรายการได้");
        return;
      }
      onDeleted(booking.id);
    } catch {
      setError("ไม่สามารถลบรายการได้");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d1f18]/60 p-3 backdrop-blur-sm sm:p-4">
      <div className="animate-modal-in max-h-[93vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#C2A66E]/35 bg-[#F5F3EE] shadow-2xl">
        {/* Sticky Top Header */}
        <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-[#C2A66E]/25 bg-[#132E25] px-5 py-4 text-[#F5F3EE]">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="tabular-nums rounded-lg bg-white/15 px-2.5 py-0.5 text-xs font-bold text-[#C2A66E]">
                {booking.booking_no || booking.id.slice(0, 8)}
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${BOOKING_STATUS_META[status].badgeClass}`}
              >
                {BOOKING_STATUS_META[status].label}
              </span>
            </div>
            <h2 className="mt-1 text-lg font-bold">
              Detailed Report • รายละเอียดการจอง
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyTemplate("payment")}
              className="rounded-xl border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-[#F5F3EE] transition hover:bg-white/20"
            >
              {copiedType === "payment" ? "ก๊อปแล้ว ✓" : "📋 Copy แจ้งยอด"}
            </button>
            <button
              type="button"
              onClick={() => void handleCopyTemplate("confirmed")}
              className="rounded-xl bg-[#6B7A3B] px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#58652f]"
            >
              {copiedType === "confirmed"
                ? "ก๊อปแล้ว ✓"
                : "📋 Copy ยืนยันมัดจำ"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-2.5 py-1 text-sm text-[#e3e7e4] transition hover:bg-white/10"
            >
              ✕
            </button>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-5 p-5">
          {error && (
            <div className="rounded-2xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800">
              {error}
            </div>
          )}

          {/* Section 1: Guest, Channels & Stay Info */}
          <div className="space-y-3.5 rounded-2xl border border-[#e1dacb] bg-white p-4 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ece5d7] pb-2.5">
              <span className="text-xs font-bold text-[#132E25]">
                1. ข้อมูลลูกค้า &amp; การเข้าพัก
              </span>
              <span className="tabular-nums text-xs font-semibold text-[#5a6862]">
                รวม {nights} คืน • ผู้เข้าพักทั้งหมด {totalGuests} ท่าน
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#132E25]">
                  ชื่อผู้จอง *
                </label>
                <input
                  type="text"
                  required
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  className="w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm outline-none focus:border-[#6B7A3B]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#132E25]">
                  เบอร์โทรศัพท์
                </label>
                <input
                  type="tel"
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  placeholder="08X-XXX-XXXX"
                  className="tabular-nums w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm outline-none focus:border-[#6B7A3B]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#132E25]">
                  สถานะการจอง
                </label>
                <select
                  value={status}
                  onChange={(e) =>
                    applyStatusChange(e.target.value as BookingStatus)
                  }
                  className="w-full rounded-xl border border-[#e1dacb] bg-[#FAF8F4] px-3 py-2 text-sm font-semibold text-[#132E25] outline-none focus:border-[#6B7A3B]"
                >
                  {BOOKING_STATUS_ORDER.map((key) => (
                    <option key={key} value={key}>
                      {BOOKING_STATUS_META[key].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#132E25]">
                  ช่องทางติดต่อหลัก
                </label>
                <select
                  value={primaryChannel}
                  onChange={(e) =>
                    setPrimaryChannel(e.target.value as PrimaryChannel)
                  }
                  className="w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm outline-none focus:border-[#6B7A3B]"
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
                  เค้ารู้จักเราทางไหน (Optional)
                </label>
                <select
                  value={referralSource}
                  onChange={(e) =>
                    setReferralSource(e.target.value as ReferralSource | "")
                  }
                  className="w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm outline-none focus:border-[#6B7A3B]"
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

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#132E25]">
                  วันเช็คอิน (15:00) *
                </label>
                <input
                  type="date"
                  required
                  value={checkIn}
                  onChange={(e) => {
                    const nextIn = e.target.value;
                    setCheckIn(nextIn);
                    if (nextIn && checkOut && nextIn >= checkOut) {
                      setCheckOut(addDays(nextIn, 1));
                    }
                  }}
                  className="w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm outline-none focus:border-[#6B7A3B]"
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
                  value={checkOut}
                  onChange={(e) => setCheckOut(e.target.value)}
                  className="w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm outline-none focus:border-[#6B7A3B]"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#132E25]">
                  ผู้ใหญ่ (18+)
                </label>
                <input
                  type="number"
                  min={1}
                  value={adultsCount}
                  onChange={(e) =>
                    setAdultsCount(Math.max(1, Number(e.target.value) || 1))
                  }
                  className="tabular-nums w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm outline-none focus:border-[#6B7A3B]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#132E25]">
                  เด็ก (6–17)
                </label>
                <input
                  type="number"
                  min={0}
                  value={kids6To17Count}
                  onChange={(e) =>
                    setKids6To17Count(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="tabular-nums w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm outline-none focus:border-[#6B7A3B]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#132E25]">
                  เด็ก (&lt;6 ฟรี)
                </label>
                <input
                  type="number"
                  min={0}
                  value={kidsUnder6Count}
                  onChange={(e) =>
                    setKidsUnder6Count(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="tabular-nums w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm outline-none focus:border-[#6B7A3B]"
                />
              </div>
            </div>

            {/* Special Requests */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#132E25]">
                คำขอพิเศษ (Special Requests)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_REQUESTS.map((tag) => {
                  const active = specialRequests.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleRequest(tag)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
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
                {specialRequests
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
              <div className="mt-2 flex gap-2">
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
                  className="flex-1 rounded-xl border border-[#e1dacb] bg-white px-3 py-1.5 text-xs outline-none focus:border-[#6B7A3B]"
                />
                <button
                  type="button"
                  onClick={addCustomRequest}
                  className="rounded-xl border border-[#e1dacb] bg-[#FAF8F4] px-3 py-1.5 text-xs font-medium text-[#132E25] hover:bg-[#F5F3EE]"
                >
                  เพิ่มแท็ก
                </button>
              </div>
            </div>
          </div>

          {/* Section 2: Financial Breakdown, 3 Checkboxes, Slip Notes & Damage Refund (Slide 10) */}
          <div className="space-y-4 rounded-2xl border border-[#e1dacb] bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between border-b border-[#ece5d7] pb-2.5">
              <span className="text-xs font-bold text-[#132E25]">
                2. รายละเอียดการชำระเงิน สลิปโอนเงิน &amp; ประกันความเสียหาย
              </span>
              <button
                type="button"
                onClick={() => void handleRecalculatePrice()}
                disabled={recalculating}
                className="rounded-lg border border-[#e1dacb] bg-[#FAF8F4] px-2.5 py-1 text-xs font-medium text-[#132E25] transition hover:border-[#6B7A3B] disabled:opacity-50"
              >
                {recalculating ? "กำลังคำนวณ..." : "คำนวณราคาอัตโนมัติ"}
              </button>
            </div>

            {/* Subtotal / Discount / Total */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-[#5a6862]">
                  ยอดรวมก่อนลด (บาท)
                </label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={subtotalPrice}
                  onChange={(e) => {
                    const nextSub = Math.max(0, Number(e.target.value) || 0);
                    setSubtotalPrice(nextSub);
                    setTotalPrice(Math.max(0, nextSub - manualDiscount));
                  }}
                  className="tabular-nums w-full rounded-xl border border-[#e1dacb] bg-[#FAF8F4] px-3 py-2 text-sm font-medium outline-none focus:border-[#6B7A3B] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#5a6862]">
                  ราคาลด / ลดพิเศษ (บาท)
                </label>
                <input
                  type="number"
                  min={0}
                  step="100"
                  value={manualDiscount}
                  onChange={(e) => {
                    const nextDisc = Math.max(0, Number(e.target.value) || 0);
                    setManualDiscount(nextDisc);
                    setTotalPrice(Math.max(0, subtotalPrice - nextDisc));
                  }}
                  className="tabular-nums w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm font-semibold text-emerald-700 outline-none focus:border-[#6B7A3B]"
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
                  value={totalPrice}
                  onChange={(e) =>
                    setTotalPrice(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="tabular-nums w-full rounded-xl border border-[#132E25]/25 bg-[#132E25]/5 px-3 py-2 text-sm font-bold text-[#132E25] outline-none focus:border-[#6B7A3B] focus:bg-white"
                />
              </div>
            </div>

            {/* Installment 1: 50% Deposit + Slip Note */}
            <div className="space-y-2 rounded-2xl border border-[#ece5d7] bg-[#FAF8F4] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-[#132E25]">
                  <input
                    type="checkbox"
                    checked={isDepositPaid}
                    onChange={(e) =>
                      applyPaymentFlagChange(
                        "is_deposit_paid",
                        e.target.checked,
                      )
                    }
                    className="h-4 w-4 accent-[#6B7A3B]"
                  />
                  <span>1) เงินมัดจำ 50%</span>
                </label>
                <span className="tabular-nums text-xs font-bold text-[#132E25]">
                  ฿{formatThb(split.deposit50Amount)} บาท
                </span>
              </div>
              <input
                type="text"
                value={depositSlipNote}
                onChange={(e) => setDepositSlipNote(e.target.value)}
                placeholder="โน้ตสลิปมัดจำ 50% แรก (ชื่อผู้โอน / ยอดเงิน / แบงก์ / วัน-เวลาโอน)"
                className="w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-xs outline-none focus:border-[#6B7A3B]"
              />
            </div>

            {/* Installment 2: Remaining 50% + 5,000 Damage Deposit + Slip Note */}
            <div className="space-y-2.5 rounded-2xl border border-[#ece5d7] bg-[#FAF8F4] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#132E25]">
                  2) ยอดก่อนเข้าพัก: ส่วนที่เหลือ 50% (
                  {formatThb(split.remaining50Amount)}) + ประกัน{" "}
                  {formatThb(DAMAGE_DEPOSIT_AMOUNT)}
                </span>
                <span className="tabular-nums text-xs font-bold text-[#6B7A3B]">
                  รวม ฿{formatThb(split.remainingWithDamageDeposit)} บาท
                </span>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-xs font-semibold text-[#132E25]">
                  <input
                    type="checkbox"
                    checked={isBalancePaid}
                    onChange={(e) =>
                      applyPaymentFlagChange(
                        "is_balance_paid",
                        e.target.checked,
                      )
                    }
                    className="h-4 w-4 accent-[#6B7A3B]"
                  />
                  <span>
                    เงินส่วนที่เหลือ 50% (฿{formatThb(split.remaining50Amount)})
                  </span>
                </label>

                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-xs font-semibold text-[#132E25]">
                  <input
                    type="checkbox"
                    checked={isDamageDepositPaid}
                    onChange={(e) =>
                      applyPaymentFlagChange(
                        "is_damage_deposit_paid",
                        e.target.checked,
                      )
                    }
                    className="h-4 w-4 accent-[#6B7A3B]"
                  />
                  <span>
                    ค่าประกันความเสียหาย (฿{formatThb(DAMAGE_DEPOSIT_AMOUNT)})
                  </span>
                </label>
              </div>

              {!isDepositPaid && (isBalancePaid || isDamageDepositPaid) && (
                <p className="text-[11px] text-amber-700">
                  * สถานะจะเป็น &ldquo;รอโอนมัดจำ&rdquo; จนกว่าจะติ๊กช่อง &ldquo;เงินมัดจำ 50%&rdquo; (และต้องติ๊กครบทั้ง 3 ช่องจึงจะเป็น &ldquo;ชำระครบแล้ว&rdquo;)
                </p>
              )}
              {isDepositPaid && isBalancePaid !== isDamageDepositPaid && (
                <p className="text-[11px] text-[#5a6862]">
                  * ต้องติ๊กครบทั้ง 3 ช่อง (มัดจำ + ส่วนที่เหลือ + ค่าประกัน 5,000) จึงจะเปลี่ยนเป็น &ldquo;ชำระครบแล้ว&rdquo;
                </p>
              )}

              <input
                type="text"
                value={balanceSlipNote}
                onChange={(e) => setBalanceSlipNote(e.target.value)}
                placeholder="โน้ตสลิปเงินส่วนที่เหลือ & เงินประกัน (ชื่อผู้โอน / ยอดเงิน / แบงก์ / วัน-เวลาโอน)"
                className="w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-xs outline-none focus:border-[#6B7A3B]"
              />
            </div>

            {/* Damage Deposit Refund Tracking */}
            <div className="space-y-2 rounded-2xl border border-[#ece5d7] bg-[#FAF8F4] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-[#132E25]">
                  <input
                    type="checkbox"
                    checked={isDamageDepositRefunded}
                    onChange={(e) =>
                      applyPaymentFlagChange(
                        "is_damage_deposit_refunded",
                        e.target.checked,
                      )
                    }
                    className="h-4 w-4 accent-[#6B7A3B]"
                  />
                  <span>คืนเงินประกันความเสียหายแล้ว (หลัง Check-out)</span>
                </label>
                <span className="text-[11px] text-[#5a6862]">
                  {isDamageDepositRefunded ? "✅ โอนคืนแล้ว" : "⏳ ยังไม่ได้คืน"}
                </span>
              </div>
              <input
                type="text"
                value={damageRefundNote}
                onChange={(e) => setDamageRefundNote(e.target.value)}
                placeholder="โน้ตสลิปโอนประกันคืน (เช่น โอนคืนเต็ม 5,000.- SCB 16:20 หรือหักค่าเสียหาย)"
                className="w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-xs outline-none focus:border-[#6B7A3B]"
              />
            </div>
          </div>

          {/* Section 3: Remarks (e.g. แก้วไวน์แตก 100.-) */}
          <div className="rounded-2xl border border-[#e1dacb] bg-white p-4 shadow-2xs">
            <label className="mb-1.5 block text-xs font-bold text-[#132E25]">
              3. Remark / หมายเหตุ (เช่น ของเสียหาย แก้วไวน์แตก 100.-)
            </label>
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="เช่น แก้วไวน์แตก 100.- หรือบันทึกเพิ่มเติมสำหรับแอดมิน..."
              className="w-full rounded-xl border border-[#e1dacb] bg-[#FAF8F4] px-3 py-2 text-sm outline-none transition focus:border-[#6B7A3B] focus:bg-white"
            />
          </div>

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e1dacb] pt-3">
            {confirmDelete ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  disabled={saving}
                  className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  ยืนยันลบถาวร
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="text-xs text-[#5a6862] hover:underline"
                >
                  ยกเลิก
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="rounded-xl px-3 py-2 text-xs font-medium text-rose-700 transition hover:bg-rose-50"
              >
                ลบรายการนี้
              </button>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[#e1dacb] bg-white px-4 py-2 text-sm font-medium text-[#132E25] transition hover:bg-[#FAF8F4]"
              >
                ปิด
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-[#6B7A3B] px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#58652f] active:scale-[0.98] disabled:opacity-50"
              >
                {saving ? "กำลังบันทึก..." : "บันทึกการแก้ไข"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
