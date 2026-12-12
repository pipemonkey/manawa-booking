"use client";

import React, { useState } from "react";
import { addDays, diffNights, formatThb, getTodayBangkokIso } from "@/lib/dates";
import { BOOKING_STATUS_META } from "@/lib/status-meta";
import type { Booking, BookingStatus } from "@/lib/types";
import { useLiffAuth } from "./LiffAuthProvider";

const PRESET_REQUESTS = [
  "หมูกระทะ",
  "ขอเตียงเสริม",
  "เข้าพักก่อนเวลา",
  "เช็คเอาท์สาย",
  "จัดวันเกิด / ปาร์ตี้",
  "นำสัตว์เลี้ยงเข้าพัก",
];

export interface BookingDraft {
  id?: string;
  guest_name: string;
  guest_phone: string;
  check_in: string;
  check_out: string;
  adults_count: number;
  kids_6_17_count: number;
  kids_under_6_count: number;
  total_price: number;
  deposit_amount: number;
  status: BookingStatus;
  special_requests: string[];
  remarks: string;
}

interface BookingModalProps {
  open: boolean;
  initialData: BookingDraft;
  onClose: () => void;
  onSaved: (booking: Booking, mode: "created" | "updated") => void;
  onDeleted?: (bookingId: string) => void;
}

export function BookingModal({
  open,
  initialData,
  onClose,
  onSaved,
  onDeleted,
}: BookingModalProps) {
  const { apiFetch } = useLiffAuth();
  const [form, setForm] = useState<BookingDraft>(initialData);
  const [customRequest, setCustomRequest] = useState("");
  const [saving, setSaving] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const isEdit = Boolean(form.id);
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
          excludeBookingId: form.id,
        }),
      });
      const data = (await res.json()) as {
        calculation?: { totalPrice: number };
        isAvailable?: boolean;
        error?: string;
      };
      if (!res.ok || !data.calculation) {
        setError(data.error ?? "ไม่สามารถคำนวณราคาใหม่ได้");
        return;
      }
      setForm((prev) => ({
        ...prev,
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
      const url = isEdit ? `/api/bookings/${form.id}` : "/api/bookings";
      const method = isEdit ? "PATCH" : "POST";

      const res = await apiFetch(url, {
        method,
        body: JSON.stringify({
          guest_name: form.guest_name,
          guest_phone: form.guest_phone || null,
          check_in: form.check_in,
          check_out: form.check_out,
          adults_count: form.adults_count,
          kids_6_17_count: form.kids_6_17_count,
          kids_under_6_count: form.kids_under_6_count,
          total_price: form.total_price,
          deposit_amount: form.deposit_amount,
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

      onSaved(data.booking, isEdit ? "updated" : "created");
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!form.id) return;
    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch(`/api/bookings/${form.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { deleted?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error ?? "ไม่สามารถลบการจองได้");
        return;
      }
      onDeleted?.(form.id);
    } catch {
      setError("ไม่สามารถลบการจองได้");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d1f18]/60 p-3 backdrop-blur-sm sm:p-4">
      <div className="animate-modal-in max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-[#C2A66E]/35 bg-[#F5F3EE] shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#C2A66E]/25 bg-[#132E25] px-5 py-4 text-[#F5F3EE]">
          <div>
            <h2 className="text-lg font-bold">
              {isEdit ? "แก้ไขข้อมูลการจอง" : "สร้างการจองใหม่"}
            </h2>
            <p className="text-xs text-[#C2A66E]">
              {nights > 0 ? `ระยะเวลาเข้าพัก ${nights} คืน` : "กรุณาเลือกวันเข้าพัก"}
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

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#132E25]">
                ชื่อผู้จอง / ชื่อ LINE *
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

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#132E25]">
                วันเช็คอิน (15:00) *
              </label>
              <input
                type="date"
                required
                min={isEdit ? undefined : today}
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

          <div className="rounded-2xl border border-[#e1dacb] bg-white p-4 shadow-2xs">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-bold text-[#132E25]">
                ยอดเงินและการชำระเงิน
              </span>
              <button
                type="button"
                onClick={handleRecalculatePrice}
                disabled={recalculating}
                className="rounded-lg border border-[#e1dacb] bg-[#FAF8F4] px-2.5 py-1 text-xs font-medium text-[#132E25] transition hover:border-[#6B7A3B] hover:bg-[#F5F3EE] disabled:opacity-50"
              >
                {recalculating ? "กำลังคำนวณ..." : "คำนวณราคาอัตโนมัติ"}
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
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
                  className="tabular-nums w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm font-semibold outline-none transition focus:border-[#6B7A3B]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#5a6862]">
                  มัดจำที่รับแล้ว (บาท)
                </label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={form.deposit_amount}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      deposit_amount: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="tabular-nums w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm outline-none transition focus:border-[#6B7A3B]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[#5a6862]">
                  สถานะการชำระ
                </label>
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      status: e.target.value as BookingStatus,
                    }))
                  }
                  className="w-full rounded-xl border border-[#e1dacb] bg-white px-3 py-2 text-sm font-medium outline-none transition focus:border-[#6B7A3B]"
                >
                  {(
                    Object.keys(BOOKING_STATUS_META) as BookingStatus[]
                  ).map((key) => (
                    <option key={key} value={key}>
                      {BOOKING_STATUS_META[key].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <p className="tabular-nums mt-2.5 text-right text-xs text-[#5a6862]">
              ยอดคงเหลือ:{" "}
              <span className="font-bold text-[#132E25]">
                {formatThb(Math.max(0, form.total_price - form.deposit_amount))}{" "}
                บาท
              </span>
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#132E25]">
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

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e1dacb] pt-3">
            {isEdit && onDeleted ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDelete}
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
              )
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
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
                {saving
                  ? "กำลังบันทึก..."
                  : isEdit
                    ? "บันทึกการแก้ไข"
                    : "ยืนยันสร้างการจอง"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
