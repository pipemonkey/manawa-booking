"use client";

import React, { useState } from "react";
import { diffNights, formatThaiDate, formatThb } from "@/lib/dates";
import {
  HOUSE_COMPLIMENTARY_ITEMS,
  SHEEP_ACTIVITY_NOTE,
  buildBookingConfirmedText,
  buildBookingPaymentRequestText,
  formatGuestCountSummary,
} from "@/lib/line-messages";
import { BOOKING_STATUS_META } from "@/lib/status-meta";
import type { Booking } from "@/lib/types";
import { useLiffAuth } from "./LiffAuthProvider";

interface CalendarBookingPopupProps {
  booking: Booking;
  onClose: () => void;
  onOpenInTable?: (booking: Booking) => void;
}

export function CalendarBookingPopup({
  booking,
  onClose,
  onOpenInTable,
}: CalendarBookingPopupProps) {
  const { bankAccountInfo } = useLiffAuth();
  const [templateMode, setTemplateMode] = useState<"confirmed" | "payment">(
    booking.status === "pending_deposit" && !booking.is_deposit_paid
      ? "confirmed"
      : "confirmed",
  );
  const [copied, setCopied] = useState(false);

  const nights = diffNights(booking.check_in, booking.check_out);
  const { totalGuests, breakdownText } = formatGuestCountSummary(booking);
  const statusMeta = BOOKING_STATUS_META[booking.status];

  const messageText =
    templateMode === "confirmed"
      ? buildBookingConfirmedText(booking)
      : buildBookingPaymentRequestText(booking, bankAccountInfo);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(messageText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d1f18]/60 p-3 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-modal-in max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-[#C2A66E]/35 bg-[#F5F3EE] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#C2A66E]/25 bg-[#132E25] px-5 py-4 text-[#F5F3EE]">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="tabular-nums rounded-lg bg-white/15 px-2.5 py-0.5 text-xs font-bold text-[#C2A66E]">
                {booking.booking_no || booking.id.slice(0, 8)}
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
              >
                {statusMeta.label}
              </span>
            </div>
            <h2 className="mt-1 text-lg font-bold">{booking.guest_name}</h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-2.5 py-1 text-sm text-[#e3e7e4] transition hover:bg-white/10"
          >
            ✕
          </button>
        </div>

        {/* Read-only Summary Details (Slide 9) */}
        <div className="space-y-4 p-5">
          <div className="grid gap-2.5 rounded-2xl border border-[#e1dacb] bg-white p-4 text-xs text-[#132E25] sm:grid-cols-2">
            <div>
              <span className="text-[#5a6862]">ชื่อผู้จอง:</span>{" "}
              <span className="font-semibold">{booking.guest_name}</span>
            </div>
            <div>
              <span className="text-[#5a6862]">เบอร์ติดต่อ:</span>{" "}
              <span className="tabular-nums font-semibold">
                {booking.guest_phone || "-"}
              </span>
            </div>
            <div>
              <span className="text-[#5a6862]">ช่องทางติดต่อ:</span>{" "}
              <span className="font-semibold">
                {booking.primary_channel || "LINE OA"}
              </span>
              {booking.referral_source && (
                <span className="text-[#5a6862]">
                  {" "}
                  (รู้จักจาก {booking.referral_source})
                </span>
              )}
            </div>
            <div>
              <span className="text-[#5a6862]">ยอดรวมที่พัก:</span>{" "}
              <span className="tabular-nums font-bold">
                ฿{formatThb(Number(booking.total_price))}
              </span>
            </div>
            <div className="sm:col-span-2">
              <span className="text-[#5a6862]">Check-in / Check-out:</span>{" "}
              <span className="font-semibold">
                {formatThaiDate(booking.check_in)} (15:00) –{" "}
                {formatThaiDate(booking.check_out)} (11:00) • {nights} คืน
              </span>
            </div>
            <div className="sm:col-span-2">
              <span className="text-[#5a6862]">จำนวนผู้เข้าพัก:</span>{" "}
              <span className="font-semibold">
                {totalGuests} ท่าน ({breakdownText})
              </span>
            </div>
          </div>

          {/* Special Requests & House Complimentary */}
          <div className="space-y-2 rounded-2xl border border-[#e1dacb] bg-white p-4 text-xs">
            <div className="font-bold text-[#132E25]">
              เตรียมให้พิเศษจากที่พัก &amp; คำขอพิเศษ
            </div>

            {booking.special_requests?.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pb-1">
                {booking.special_requests.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-[#6B7A3B]/40 bg-[#6B7A3B]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#132E25]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}

            <div className="space-y-0.5 text-[#5a6862]">
              {HOUSE_COMPLIMENTARY_ITEMS.map((item) => (
                <div key={item}>{item}</div>
              ))}
              <div className="pt-1 text-[11px]">{SHEEP_ACTIVITY_NOTE}</div>
            </div>

            {booking.remarks && (
              <div className="mt-2 border-t border-[#ece5d7] pt-2 text-[#132E25]">
                <span className="font-semibold text-[#5a6862]">Note: </span>
                {booking.remarks}
              </div>
            )}
          </div>

          {/* Copy Text Box (Slide 9) */}
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTemplateMode("confirmed")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    templateMode === "confirmed"
                      ? "bg-[#132E25] text-white"
                      : "bg-white text-[#132E25] border border-[#e1dacb]"
                  }`}
                >
                  ข้อความยืนยันมัดจำแล้ว
                </button>
                <button
                  type="button"
                  onClick={() => setTemplateMode("payment")}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    templateMode === "payment"
                      ? "bg-[#132E25] text-white"
                      : "bg-white text-[#132E25] border border-[#e1dacb]"
                  }`}
                >
                  ข้อความแจ้งยอดโอน
                </button>
              </div>

              <button
                type="button"
                onClick={() => void handleCopy()}
                className="rounded-xl bg-[#6B7A3B] px-4 py-1.5 text-xs font-bold text-white shadow-2xs transition hover:bg-[#58652f] active:scale-[0.98]"
              >
                {copied ? "คัดลอกแล้ว ✓" : "📋 Copy Text"}
              </button>
            </div>

            <div className="max-h-[34vh] overflow-y-auto rounded-2xl border border-[#d7e2d5] bg-[#eef5ec] p-3.5">
              <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#132E25]">
                {messageText}
              </pre>
            </div>
          </div>

          {/* Footer (Read-only reminder + close) */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e1dacb] pt-3">
            <span className="text-[11px] text-[#5a6862]">
              โหมดดูข้อมูลจากปฏิทิน (แก้ไขข้อมูลได้ที่แท็บตารางรายการทั้งหมด)
            </span>
            <div className="flex items-center gap-2">
              {onOpenInTable && (
                <button
                  type="button"
                  onClick={() => onOpenInTable(booking)}
                  className="rounded-xl border border-[#e1dacb] bg-white px-3 py-1.5 text-xs font-semibold text-[#132E25] transition hover:border-[#6B7A3B] hover:bg-[#FAF8F4]"
                >
                  ไปที่ตารางเพื่อแก้ไข →
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-[#132E25] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1d4336]"
              >
                ปิด
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
