"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/AuthGuard";
import { BookingModal, type BookingDraft } from "@/components/BookingModal";
import { useLiffAuth } from "@/components/LiffAuthProvider";
import {
  addDays,
  diffNights,
  formatThaiDate,
  formatThb,
  getTodayBangkokIso,
} from "@/lib/dates";
import {
  BOOKING_STATUS_META,
  SPECIAL_DAY_TYPE_META,
} from "@/lib/status-meta";
import type {
  Booking,
  BookingStatus,
  SpecialDate,
  SpecialDayType,
} from "@/lib/types";

type AdminTab = "calendar" | "table" | "special_dates";

const THAI_MONTH_NAMES = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
];

const WEEKDAYS = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function getMonthRange(year: number, monthIndex: number) {
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const firstDay = `${year}-${pad2(monthIndex + 1)}-01`;
  const nextMonthStart =
    monthIndex === 11
      ? `${year + 1}-01-01`
      : `${year}-${pad2(monthIndex + 2)}-01`;
  return { firstDay, nextMonthStart, daysInMonth };
}

function bookingToDraft(b: Booking): BookingDraft {
  return {
    id: b.id,
    guest_name: b.guest_name,
    guest_phone: b.guest_phone ?? "",
    check_in: b.check_in,
    check_out: b.check_out,
    adults_count: b.adults_count,
    kids_6_17_count: b.kids_6_17_count,
    kids_under_6_count: b.kids_under_6_count,
    total_price: Number(b.total_price),
    deposit_amount: Number(b.deposit_amount ?? 0),
    status: b.status,
    special_requests: b.special_requests ?? [],
    remarks: b.remarks ?? "",
  };
}

function AdminContent() {
  const { apiFetch } = useLiffAuth();
  const today = getTodayBangkokIso();
  const [initYear, initMonth] = today.split("-").map(Number);

  const [tab, setTab] = useState<AdminTab>("calendar");
  const [year, setYear] = useState(initYear);
  const [monthIndex, setMonthIndex] = useState(initMonth - 1);
  const [statusFilter, setStatusFilter] = useState<"all" | BookingStatus>("all");

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [specialDates, setSpecialDates] = useState<SpecialDate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [modalDraft, setModalDraft] = useState<BookingDraft | null>(null);

  const [newSpecialDate, setNewSpecialDate] = useState(today);
  const [newSpecialType, setNewSpecialType] =
    useState<SpecialDayType>("holiday");
  const [newSpecialLabel, setNewSpecialLabel] = useState("");
  const [savingSpecial, setSavingSpecial] = useState(false);

  const { firstDay, nextMonthStart, daysInMonth } = useMemo(
    () => getMonthRange(year, monthIndex),
    [year, monthIndex],
  );

  const triggerReload = useCallback(() => {
    setLoading(true);
    setError(null);
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function fetchAdminData() {
      try {
        const bookingsUrl =
          tab === "table"
            ? `/api/bookings${statusFilter !== "all" ? `?status=${statusFilter}` : ""}`
            : `/api/bookings?from=${firstDay}&to=${nextMonthStart}${
                statusFilter !== "all" ? `&status=${statusFilter}` : ""
              }`;

        const [bookingsRes, specialRes] = await Promise.all([
          apiFetch(bookingsUrl),
          apiFetch("/api/special-dates"),
        ]);

        const bookingsData = (await bookingsRes.json()) as {
          bookings?: Booking[];
          error?: string;
        };
        const specialData = (await specialRes.json()) as {
          specialDates?: SpecialDate[];
          error?: string;
        };

        if (cancelled) return;

        if (!bookingsRes.ok) {
          setError(bookingsData.error ?? "ไม่สามารถโหลดข้อมูลการจองได้");
          return;
        }
        if (!specialRes.ok) {
          setError(specialData.error ?? "ไม่สามารถโหลดข้อมูลวันหยุดพิเศษได้");
          return;
        }

        setBookings(bookingsData.bookings ?? []);
        setSpecialDates(specialData.specialDates ?? []);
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

    void fetchAdminData();

    return () => {
      cancelled = true;
    };
  }, [apiFetch, firstDay, nextMonthStart, refreshKey, statusFilter, tab]);

  const specialMap = useMemo(
    () => new Map(specialDates.map((d) => [d.date, d])),
    [specialDates],
  );

  const kpi = useMemo(() => {
    const active = bookings.filter((b) => b.status !== "cancelled");
    const totalRevenue = active.reduce(
      (sum, b) => sum + Number(b.total_price),
      0,
    );
    const received = active.reduce(
      (sum, b) =>
        sum +
        (b.status === "fully_paid"
          ? Number(b.total_price)
          : Number(b.deposit_amount ?? 0)),
      0,
    );
    return {
      activeCount: active.length,
      totalRevenue,
      outstanding: Math.max(0, totalRevenue - received),
    };
  }, [bookings]);

  const changeMonth = (delta: number) => {
    const next = new Date(Date.UTC(year, monthIndex + delta, 1));
    setLoading(true);
    setYear(next.getUTCFullYear());
    setMonthIndex(next.getUTCMonth());
  };

  const openNewBooking = (checkInDate = today) => {
    setModalDraft({
      guest_name: "",
      guest_phone: "",
      check_in: checkInDate,
      check_out: addDays(checkInDate, 1),
      adults_count: 10,
      kids_6_17_count: 0,
      kids_under_6_count: 0,
      total_price: 13900,
      deposit_amount: 0,
      status: "pending_deposit",
      special_requests: [],
      remarks: "",
    });
  };

  const handleQuickStatusChange = async (
    bookingId: string,
    nextStatus: BookingStatus,
  ) => {
    setError(null);
    const res = await apiFetch(`/api/bookings/${bookingId}`, {
      method: "PATCH",
      body: JSON.stringify({ status: nextStatus }),
    });
    const data = (await res.json()) as { booking?: Booking; error?: string };
    if (!res.ok || !data.booking) {
      setError(data.error ?? "อัปเดตสถานะไม่สำเร็จ");
      return;
    }
    setBookings((prev) =>
      prev.map((b) => (b.id === bookingId ? data.booking! : b)),
    );
  };

  const handleSaveSpecialDate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSpecial(true);
    setError(null);
    try {
      const res = await apiFetch("/api/special-dates", {
        method: "POST",
        body: JSON.stringify({
          date: newSpecialDate,
          day_type: newSpecialType,
          label: newSpecialLabel || null,
        }),
      });
      const data = (await res.json()) as {
        specialDate?: SpecialDate;
        error?: string;
      };
      if (!res.ok || !data.specialDate) {
        setError(data.error ?? "บันทึกวันหยุดไม่สำเร็จ");
        return;
      }
      setNewSpecialLabel("");
      triggerReload();
    } finally {
      setSavingSpecial(false);
    }
  };

  const handleDeleteSpecialDate = async (date: string) => {
    setError(null);
    const res = await apiFetch(`/api/special-dates?date=${date}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const data = (await res.json()) as { error?: string };
      setError(data.error ?? "ลบวันหยุดไม่สำเร็จ");
      return;
    }
    setSpecialDates((prev) => prev.filter((d) => d.date !== date));
  };

  const firstDayDow = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  const calendarCells: Array<{ day: number | null; iso: string | null }> = [];
  for (let i = 0; i < firstDayDow; i += 1) {
    calendarCells.push({ day: null, iso: null });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    calendarCells.push({
      day,
      iso: `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`,
    });
  }

  return (
    <div className="animate-fade-up space-y-5">
      {/* Header & Actions */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C2A66E]/45 bg-[#eadfc7]/55 px-3 py-0.5 text-[11px] font-semibold text-[#132E25]">
            Admin Console • Manawa Lakeside
          </span>
          <h1 className="mt-2 text-2xl font-bold text-[#132E25] sm:text-3xl">
            ปฏิทิน &amp; รายการจอง
          </h1>
          <p className="text-sm text-[#5a6862]">
            จัดการการจอง อัปเดตสถานะมัดจำ และกำหนดวันหยุดพิเศษ
          </p>
        </div>

        <button
          type="button"
          onClick={() => openNewBooking(today)}
          className="rounded-xl bg-[#6B7A3B] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#58652f] active:scale-[0.98]"
        >
          + สร้างการจองใหม่
        </button>
      </div>

      {/* Compact KPI Summary */}
      {tab !== "special_dates" && (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="manawa-card rounded-2xl px-4 py-3.5">
            <div className="text-xs font-medium text-[#5a6862]">
              {tab === "calendar"
                ? `การจองเดือน${THAI_MONTH_NAMES[monthIndex]}`
                : "การจองทั้งหมดที่แสดง"}
            </div>
            <div className="tabular-nums mt-1 font-display text-2xl font-bold text-[#132E25]">
              {kpi.activeCount}{" "}
              <span className="font-sans text-xs font-medium text-[#5a6862]">
                รายการ (ไม่รวมยกเลิก)
              </span>
            </div>
          </div>

          <div className="manawa-card rounded-2xl px-4 py-3.5">
            <div className="text-xs font-medium text-[#5a6862]">
              ยอดรวมการจอง
            </div>
            <div className="tabular-nums mt-1 font-display text-2xl font-bold text-[#132E25]">
              ฿{formatThb(kpi.totalRevenue)}
            </div>
          </div>

          <div className="manawa-card rounded-2xl px-4 py-3.5">
            <div className="text-xs font-medium text-[#5a6862]">
              ยอดค้างรับ (หลังหักมัดจำ)
            </div>
            <div className="tabular-nums mt-1 font-display text-2xl font-bold text-[#6B7A3B]">
              ฿{formatThb(kpi.outstanding)}
            </div>
          </div>
        </div>
      )}

      {/* Tabs + Controls */}
      <div className="manawa-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "calendar", label: "📅 ปฏิทินรายเดือน" },
              { id: "table", label: "📋 ตารางรายการทั้งหมด" },
              { id: "special_dates", label: "✨ วันหยุดพิเศษ" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-xl px-3.5 py-1.5 text-sm font-semibold transition ${
                tab === item.id
                  ? "bg-[#132E25] text-white shadow-2xs"
                  : "text-[#132E25] hover:bg-[#FAF8F4]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab !== "special_dates" && (
          <div className="flex flex-wrap items-center gap-2">
            {tab === "calendar" && (
              <div className="flex items-center gap-1 rounded-xl border border-[#e1dacb] bg-[#FAF8F4] px-2 py-1">
                <button
                  type="button"
                  onClick={() => changeMonth(-1)}
                  className="rounded-lg px-2 py-0.5 text-sm font-bold text-[#132E25] transition hover:bg-white"
                >
                  ‹
                </button>
                <span className="min-w-[136px] text-center text-sm font-semibold text-[#132E25]">
                  {THAI_MONTH_NAMES[monthIndex]} {year + 543}
                </span>
                <button
                  type="button"
                  onClick={() => changeMonth(1)}
                  className="rounded-lg px-2 py-0.5 text-sm font-bold text-[#132E25] transition hover:bg-white"
                >
                  ›
                </button>
              </div>
            )}

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "all" | BookingStatus)
              }
              className="rounded-xl border border-[#e1dacb] bg-[#FAF8F4] px-3 py-1.5 text-xs font-semibold text-[#132E25] outline-none focus:border-[#6B7A3B]"
            >
              <option value="all">ทุกสถานะ</option>
              {(Object.keys(BOOKING_STATUS_META) as BookingStatus[]).map(
                (key) => (
                  <option key={key} value={key}>
                    {BOOKING_STATUS_META[key].label}
                  </option>
                ),
              )}
            </select>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Legend */}
      {tab === "calendar" && (
        <div className="flex flex-wrap items-center gap-3 text-xs text-[#5a6862]">
          {(Object.keys(BOOKING_STATUS_META) as BookingStatus[]).map((key) => (
            <span key={key} className="inline-flex items-center gap-1.5">
              <span
                className={`h-2.5 w-2.5 rounded-full ${BOOKING_STATUS_META[key].dotClass}`}
              />
              {BOOKING_STATUS_META[key].label}
            </span>
          ))}
        </div>
      )}

      {/* Calendar View */}
      {tab === "calendar" && (
        <div className="manawa-card overflow-x-auto rounded-3xl">
          <div className="min-w-[680px]">
            <div className="grid grid-cols-7 border-b border-[#e1dacb] bg-[#FAF8F4] text-center text-xs font-bold text-[#132E25]">
              {WEEKDAYS.map((w) => (
                <div key={w} className="py-3">
                  {w}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7">
              {calendarCells.map((cell, idx) => {
                if (!cell.day || !cell.iso) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="min-h-[110px] border-r border-b border-[#ece5d7] bg-[#faf8f4]/70"
                    />
                  );
                }

                const iso = cell.iso;
                const dayBookings = bookings.filter(
                  (b) => b.check_in <= iso && b.check_out > iso,
                );
                const special = specialMap.get(iso);
                const isToday = iso === today;

                return (
                  <div
                    key={iso}
                    onClick={() => {
                      if (dayBookings.length === 0) openNewBooking(iso);
                    }}
                    className={`min-h-[110px] border-r border-b border-[#ece5d7] p-2 transition-colors ${
                      dayBookings.length === 0
                        ? "cursor-pointer hover:bg-[#FAF8F4]"
                        : "bg-white"
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-1">
                      <span
                        className={`tabular-nums inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                          isToday
                            ? "bg-[#132E25] text-[#F5F3EE] ring-2 ring-[#C2A66E]"
                            : "text-[#132E25]"
                        }`}
                      >
                        {cell.day}
                      </span>
                      {special && (
                        <span
                          title={special.label ?? undefined}
                          className={`truncate rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${
                            SPECIAL_DAY_TYPE_META[special.day_type].badgeClass
                          }`}
                        >
                          {special.label ||
                            SPECIAL_DAY_TYPE_META[special.day_type].label}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1">
                      {dayBookings.map((b) => {
                        const meta = BOOKING_STATUS_META[b.status];
                        const isCheckInDay = b.check_in === iso;
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setModalDraft(bookingToDraft(b));
                            }}
                            className={`block w-full truncate rounded-lg border border-l-4 px-2 py-1 text-left text-[11px] font-semibold transition hover:brightness-95 ${meta.calendarClass}`}
                          >
                            {isCheckInDay ? "▶ " : ""}
                            {b.guest_name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Table / List View */}
      {tab === "table" && (
        <div className="manawa-card overflow-x-auto rounded-3xl">
          <table className="min-w-full divide-y divide-[#ece5d7] text-left text-xs">
            <thead className="bg-[#FAF8F4] text-[#132E25]">
              <tr>
                <th className="px-4 py-3.5 font-bold">เช็คอิน – เช็คเอาท์</th>
                <th className="px-4 py-3.5 font-bold">ชื่อผู้จอง / เบอร์โทร</th>
                <th className="px-4 py-3.5 font-bold">ผู้เข้าพัก</th>
                <th className="px-4 py-3.5 font-bold">ยอดรวม / มัดจำ</th>
                <th className="px-4 py-3.5 font-bold">สถานะ</th>
                <th className="px-4 py-3.5 font-bold">คำขอพิเศษ / หมายเหตุ</th>
                <th className="px-4 py-3.5 text-right font-bold">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ece5d7]">
              {loading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-[#5a6862]"
                  >
                    กำลังโหลดข้อมูล...
                  </td>
                </tr>
              ) : bookings.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-[#5a6862]"
                  >
                    ยังไม่มีรายการจองในตัวกรองนี้
                  </td>
                </tr>
              ) : (
                bookings.map((b) => {
                  const nights = diffNights(b.check_in, b.check_out);
                  const remaining = Math.max(
                    0,
                    Number(b.total_price) - Number(b.deposit_amount ?? 0),
                  );
                  return (
                    <tr
                      key={b.id}
                      className="transition-colors hover:bg-[#FAF8F4]"
                    >
                      <td className="tabular-nums whitespace-nowrap px-4 py-3.5">
                        <div className="font-semibold text-[#132E25]">
                          {formatThaiDate(b.check_in, false)}
                        </div>
                        <div className="text-[#5a6862]">
                          ถึง {formatThaiDate(b.check_out, false)} ({nights} คืน)
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-[#132E25]">
                          {b.guest_name}
                        </div>
                        {b.guest_phone && (
                          <div className="tabular-nums text-[#5a6862]">
                            {b.guest_phone}
                          </div>
                        )}
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-[#132E25]">
                        ผู้ใหญ่ {b.adults_count}
                        {b.kids_6_17_count > 0 && `, เด็ก ${b.kids_6_17_count}`}
                        {b.kids_under_6_count > 0 &&
                          `, เล็ก ${b.kids_under_6_count}`}
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-4 py-3.5">
                        <div className="font-bold text-[#132E25]">
                          {formatThb(Number(b.total_price))} ฿
                        </div>
                        <div className="text-[#5a6862]">
                          มัดจำ {formatThb(Number(b.deposit_amount ?? 0))} •
                          ค้าง {formatThb(remaining)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <select
                          value={b.status}
                          onChange={(e) =>
                            void handleQuickStatusChange(
                              b.id,
                              e.target.value as BookingStatus,
                            )
                          }
                          className={`rounded-xl border px-2.5 py-1 text-xs font-semibold outline-none ${
                            BOOKING_STATUS_META[b.status].badgeClass
                          }`}
                        >
                          {(
                            Object.keys(BOOKING_STATUS_META) as BookingStatus[]
                          ).map((key) => (
                            <option key={key} value={key}>
                              {BOOKING_STATUS_META[key].label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="max-w-[220px] px-4 py-3.5">
                        {b.special_requests?.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {b.special_requests.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-full border border-[#e1dacb] bg-[#FAF8F4] px-2 py-0.5 text-[10px] font-medium text-[#132E25]"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                        {b.remarks && (
                          <p className="mt-1 truncate text-[#5a6862]">
                            {b.remarks}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setModalDraft(bookingToDraft(b))}
                          className="rounded-xl border border-[#e1dacb] bg-white px-3 py-1.5 font-semibold text-[#132E25] transition hover:border-[#6B7A3B] hover:bg-[#FAF8F4]"
                        >
                          แก้ไข
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Special Dates Tab */}
      {tab === "special_dates" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveSpecialDate}
            className="manawa-card space-y-3.5 rounded-3xl p-5 sm:p-6 lg:col-span-5"
          >
            <h2 className="text-base font-bold text-[#132E25]">
              เพิ่ม / แก้ไขวันหยุดพิเศษ
            </h2>
            <p className="text-xs leading-relaxed text-[#5a6862]">
              วันที่กำหนดไว้ที่นี่จะคิดเรตวันหยุด/เทศกาล และงดใช้ส่วนลด 2+
              คืนอัตโนมัติ (ช่วง 30 ธ.ค.–3 ม.ค. ระบบนับเป็นปีใหม่อัตโนมัติอยู่แล้ว)
            </p>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#132E25]">
                วันที่
              </label>
              <input
                type="date"
                required
                value={newSpecialDate}
                onChange={(e) => setNewSpecialDate(e.target.value)}
                className="w-full rounded-xl border border-[#e1dacb] bg-[#FAF8F4] px-3 py-2 text-sm outline-none focus:border-[#6B7A3B]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#132E25]">
                ประเภทวัน
              </label>
              <select
                value={newSpecialType}
                onChange={(e) =>
                  setNewSpecialType(e.target.value as SpecialDayType)
                }
                className="w-full rounded-xl border border-[#e1dacb] bg-[#FAF8F4] px-3 py-2 text-sm outline-none focus:border-[#6B7A3B]"
              >
                {(
                  Object.keys(SPECIAL_DAY_TYPE_META) as SpecialDayType[]
                ).map((key) => (
                  <option key={key} value={key}>
                    {SPECIAL_DAY_TYPE_META[key].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#132E25]">
                ชื่อวันหยุด (ไม่บังคับ)
              </label>
              <input
                type="text"
                value={newSpecialLabel}
                onChange={(e) => setNewSpecialLabel(e.target.value)}
                placeholder="เช่น วันปิยมหาราช, สงกรานต์"
                className="w-full rounded-xl border border-[#e1dacb] bg-[#FAF8F4] px-3 py-2 text-sm outline-none focus:border-[#6B7A3B]"
              />
            </div>

            <button
              type="submit"
              disabled={savingSpecial}
              className="w-full rounded-xl bg-[#6B7A3B] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#58652f] active:scale-[0.98] disabled:opacity-50"
            >
              {savingSpecial ? "กำลังบันทึก..." : "บันทึกวันหยุดพิเศษ"}
            </button>
          </form>

          <div className="manawa-card rounded-3xl p-5 sm:p-6 lg:col-span-7">
            <h2 className="mb-3 text-base font-bold text-[#132E25]">
              รายการวันหยุดพิเศษในฐานข้อมูล ({specialDates.length})
            </h2>
            {specialDates.length === 0 ? (
              <p className="text-sm text-[#5a6862]">ยังไม่มีวันหยุดพิเศษ</p>
            ) : (
              <div className="divide-y divide-[#ece5d7]">
                {specialDates.map((sd) => (
                  <div
                    key={sd.date}
                    className="flex items-center justify-between gap-2 py-3 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#132E25]">
                        {formatThaiDate(sd.date)}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                          SPECIAL_DAY_TYPE_META[sd.day_type].badgeClass
                        }`}
                      >
                        {SPECIAL_DAY_TYPE_META[sd.day_type].label}
                      </span>
                      {sd.label && (
                        <span className="text-xs text-[#5a6862]">
                          {sd.label}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSpecialDate(sd.date)}
                      className="rounded-lg px-2.5 py-1 text-xs font-medium text-rose-700 transition hover:bg-rose-50"
                    >
                      ลบ
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {modalDraft && (
        <BookingModal
          open={Boolean(modalDraft)}
          initialData={modalDraft}
          onClose={() => setModalDraft(null)}
          onSaved={() => {
            setModalDraft(null);
            triggerReload();
          }}
          onDeleted={(deletedId) => {
            setModalDraft(null);
            setBookings((prev) => prev.filter((b) => b.id !== deletedId));
          }}
        />
      )}
    </div>
  );
}

export default function AdminPage() {
  return (
    <AuthGuard>
      <AdminContent />
    </AuthGuard>
  );
}
