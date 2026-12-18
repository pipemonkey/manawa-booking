"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/AuthGuard";
import { BookingDetailModal } from "@/components/BookingDetailModal";
import { BookingModal, type BookingDraft } from "@/components/BookingModal";
import { CalendarBookingPopup } from "@/components/CalendarBookingPopup";
import { useLiffAuth } from "@/components/LiffAuthProvider";
import { buildBookingsCsv } from "@/lib/csv-export";
import {
  addDays,
  diffNights,
  formatThaiDate,
  formatThb,
  getTodayBangkokIso,
} from "@/lib/dates";
import { computePaymentSplit } from "@/lib/pricing";
import {
  BOOKING_STATUS_META,
  BOOKING_STATUS_ORDER,
  SPECIAL_DAY_TYPE_META,
  isDateBlockingStatus,
  isInactiveBookingStatus,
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

function getPaidRoomAmount(b: Booking): number {
  const total = Number(b.total_price);
  const split = computePaymentSplit(total);
  if (
    b.is_balance_paid ||
    b.status === "fully_paid" ||
    b.status === "completed"
  ) {
    return total;
  }
  if (
    b.is_deposit_paid ||
    b.status === "deposit_paid" ||
    b.status === "pay_at_checkin"
  ) {
    return split.deposit50Amount;
  }
  if (Number(b.deposit_amount ?? 0) > 0) {
    return Math.min(total, Number(b.deposit_amount));
  }
  return 0;
}

function AdminContent() {
  const { apiFetch } = useLiffAuth();
  const today = getTodayBangkokIso();
  const [initYear, initMonth] = today.split("-").map(Number);

  const [tab, setTab] = useState<AdminTab>("calendar");
  const [year, setYear] = useState(initYear);
  const [monthIndex, setMonthIndex] = useState(initMonth - 1);

  // Table-specific filters (Slide 10: Month/Year dropdown + Search)
  const [tableYearFilter, setTableYearFilter] = useState<"all" | number>("all");
  const [tableMonthFilter, setTableMonthFilter] = useState<"all" | number>(
    "all",
  );
  const [statusFilter, setStatusFilter] = useState<"all" | BookingStatus>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [specialDates, setSpecialDates] = useState<SpecialDate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Popups: Create new booking, Read-only Calendar Popup (Slide 9), Detailed Report Popup (Slide 10)
  const [createDraft, setCreateDraft] = useState<BookingDraft | null>(null);
  const [calendarPopupBooking, setCalendarPopupBooking] =
    useState<Booking | null>(null);
  const [detailBooking, setDetailBooking] = useState<Booking | null>(null);

  const [newSpecialDate, setNewSpecialDate] = useState(today);
  const [newSpecialType, setNewSpecialType] =
    useState<SpecialDayType>("holiday");
  const [newSpecialLabel, setNewSpecialLabel] = useState("");
  const [savingSpecial, setSavingSpecial] = useState(false);

  const yearOptions = useMemo(() => {
    const start = initYear - 3;
    const end = initYear + 4;
    const list: number[] = [];
    for (let y = start; y <= end; y += 1) {
      list.push(y);
    }
    return list;
  }, [initYear]);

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

  // Filtered bookings for Table View (Month / Year / Search)
  const displayedBookings = useMemo(() => {
    if (tab !== "table") return bookings;

    const q = searchQuery.trim().toLowerCase();
    return bookings.filter((b) => {
      const [bYearStr, bMonthStr] = b.check_in.split("-");
      const bYear = Number(bYearStr);
      const bMonthIndex = Number(bMonthStr) - 1;

      if (tableYearFilter !== "all" && bYear !== tableYearFilter) {
        return false;
      }
      if (tableMonthFilter !== "all" && bMonthIndex !== tableMonthFilter) {
        return false;
      }
      if (!q) return true;

      const haystack = [
        b.booking_no,
        b.guest_name,
        b.guest_phone,
        b.primary_channel,
        b.referral_source,
        ...(b.special_requests ?? []),
        b.remarks,
        b.deposit_slip_note,
        b.balance_slip_note,
        b.damage_refund_note,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [bookings, searchQuery, tab, tableMonthFilter, tableYearFilter]);

  // Single-row KPI metrics (Slide 8: จำนวนรายการ | จำนวนคืนรวม | ยอดรวมการจอง | ยอดค้างรับ)
  const kpi = useMemo(() => {
    const source = tab === "table" ? displayedBookings : bookings;
    const active = source.filter((b) => !isInactiveBookingStatus(b.status));
    const totalNights = active.reduce(
      (sum, b) => sum + Math.max(0, diffNights(b.check_in, b.check_out)),
      0,
    );
    const totalRevenue = active.reduce(
      (sum, b) => sum + Number(b.total_price),
      0,
    );
    const received = active.reduce((sum, b) => sum + getPaidRoomAmount(b), 0);

    return {
      activeCount: active.length,
      totalNights,
      totalRevenue,
      outstanding: Math.max(0, totalRevenue - received),
    };
  }, [bookings, displayedBookings, tab]);

  const openNewBooking = (checkInDate = today) => {
    const safeCheckIn = checkInDate < today ? today : checkInDate;
    setCreateDraft({
      guest_name: "",
      guest_phone: "",
      primary_channel: "LINE OA",
      referral_source: "",
      check_in: safeCheckIn,
      check_out: addDays(safeCheckIn, 1),
      adults_count: 10,
      kids_6_17_count: 0,
      kids_under_6_count: 0,
      subtotal_price: 13900,
      manual_discount: 0,
      total_price: 13900,
      is_deposit_paid: false,
      is_balance_paid: false,
      is_damage_deposit_paid: false,
      status: "pending_deposit",
      special_requests: [],
      remarks: "",
    });
  };

  const handleExportCsv = () => {
    const csvContent = buildBookingsCsv(displayedBookings);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `manawa-bookings-${today}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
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
    <div className="animate-fade-up space-y-4">
      {/* Compact Header (no create button so calendar stays top-most) */}
      <div>
        <h1 className="text-xl font-bold text-[#132E25] sm:text-2xl">
          ปฏิทิน &amp; รายการจอง
        </h1>
        <p className="text-xs text-[#5a6862]">
          คลิกปฏิทินเพื่อดูสรุป/ก๊อปข้อความ • คลิกแถวในตารางเพื่อดู Detailed
          Report และแก้ไข
        </p>
      </div>

      {/* Tabs + Controls */}
      <div className="manawa-card flex flex-wrap items-center justify-between gap-2.5 rounded-2xl p-2.5">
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
              onClick={() => {
                setLoading(true);
                setTab(item.id);
              }}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
                tab === item.id
                  ? "bg-[#132E25] text-white shadow-2xs"
                  : "text-[#132E25] hover:bg-[#FAF8F4]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Calendar Controls: Month Dropdown + Year Dropdown + Status */}
        {tab === "calendar" && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={monthIndex}
              onChange={(e) => {
                setLoading(true);
                setMonthIndex(Number(e.target.value));
              }}
              aria-label="เลือกเดือน"
              className="rounded-xl border border-[#e1dacb] bg-[#FAF8F4] px-3 py-1.5 text-xs font-semibold text-[#132E25] outline-none focus:border-[#6B7A3B] sm:text-sm"
            >
              {THAI_MONTH_NAMES.map((mName, idx) => (
                <option key={mName} value={idx}>
                  {mName}
                </option>
              ))}
            </select>

            <select
              value={year}
              onChange={(e) => {
                setLoading(true);
                setYear(Number(e.target.value));
              }}
              aria-label="เลือกปี"
              className="tabular-nums rounded-xl border border-[#e1dacb] bg-[#FAF8F4] px-3 py-1.5 text-xs font-semibold text-[#132E25] outline-none focus:border-[#6B7A3B] sm:text-sm"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  พ.ศ. {y + 543}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setLoading(true);
                setStatusFilter(e.target.value as "all" | BookingStatus);
              }}
              className="rounded-xl border border-[#e1dacb] bg-[#FAF8F4] px-3 py-1.5 text-xs font-semibold text-[#132E25] outline-none focus:border-[#6B7A3B]"
            >
              <option value="all">ทุกสถานะ</option>
              {BOOKING_STATUS_ORDER.map((key) => (
                <option key={key} value={key}>
                  {BOOKING_STATUS_META[key].label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Table Controls: Search + Month/Year Dropdown + Status + CSV Export (Slide 10) */}
        {tab === "table" && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="🔍 ค้นหาชื่อ, Booking No., เบอร์, คำขอ..."
              className="w-52 rounded-xl border border-[#e1dacb] bg-[#FAF8F4] px-3 py-1.5 text-xs text-[#132E25] outline-none transition focus:border-[#6B7A3B] focus:bg-white sm:w-60"
            />

            <select
              value={tableMonthFilter}
              onChange={(e) =>
                setTableMonthFilter(
                  e.target.value === "all" ? "all" : Number(e.target.value),
                )
              }
              className="rounded-xl border border-[#e1dacb] bg-[#FAF8F4] px-2.5 py-1.5 text-xs font-semibold text-[#132E25] outline-none focus:border-[#6B7A3B]"
            >
              <option value="all">ทุกเดือน</option>
              {THAI_MONTH_NAMES.map((mName, idx) => (
                <option key={mName} value={idx}>
                  {mName}
                </option>
              ))}
            </select>

            <select
              value={tableYearFilter}
              onChange={(e) =>
                setTableYearFilter(
                  e.target.value === "all" ? "all" : Number(e.target.value),
                )
              }
              className="tabular-nums rounded-xl border border-[#e1dacb] bg-[#FAF8F4] px-2.5 py-1.5 text-xs font-semibold text-[#132E25] outline-none focus:border-[#6B7A3B]"
            >
              <option value="all">ทุกปี</option>
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  พ.ศ. {y + 543}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setLoading(true);
                setStatusFilter(e.target.value as "all" | BookingStatus);
              }}
              className="rounded-xl border border-[#e1dacb] bg-[#FAF8F4] px-2.5 py-1.5 text-xs font-semibold text-[#132E25] outline-none focus:border-[#6B7A3B]"
            >
              <option value="all">ทุกสถานะ</option>
              {BOOKING_STATUS_ORDER.map((key) => (
                <option key={key} value={key}>
                  {BOOKING_STATUS_META[key].label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={displayedBookings.length === 0}
              className="rounded-xl border border-[#132E25]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#132E25] transition hover:border-[#6B7A3B] hover:bg-[#FAF8F4] disabled:opacity-40"
            >
              ⬇ Export CSV
            </button>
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
          {BOOKING_STATUS_ORDER.map((key) => (
            <span key={key} className="inline-flex items-center gap-1.5">
              <span
                className={`h-2.5 w-2.5 rounded-full ${BOOKING_STATUS_META[key].dotClass}`}
              />
              {BOOKING_STATUS_META[key].label}
            </span>
          ))}
        </div>
      )}

      {/* Calendar View (Read-only booking click -> CalendarBookingPopup) */}
      {tab === "calendar" && (
        <div className="manawa-card overflow-x-auto rounded-3xl">
          <div className="min-w-[680px]">
            <div className="grid grid-cols-7 border-b border-[#e1dacb] bg-[#FAF8F4] text-center text-xs font-bold text-[#132E25]">
              {WEEKDAYS.map((w) => (
                <div key={w} className="py-2.5">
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
                      className="min-h-[104px] border-r border-b border-[#ece5d7] bg-[#faf8f4]/70"
                    />
                  );
                }

                const iso = cell.iso;
                const dayBookings = bookings.filter(
                  (b) => b.check_in <= iso && b.check_out > iso,
                );
                const hasBlockingBooking = dayBookings.some((b) =>
                  isDateBlockingStatus(b.status),
                );
                const special = specialMap.get(iso);
                const isToday = iso === today;

                return (
                  <div
                    key={iso}
                    onClick={() => {
                      if (!hasBlockingBooking && iso >= today) {
                        openNewBooking(iso);
                      }
                    }}
                    className={`min-h-[104px] border-r border-b border-[#ece5d7] p-2 transition-colors ${
                      !hasBlockingBooking && iso >= today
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
                              setCalendarPopupBooking(b);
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

      {/* Compact 4-Column Table View (Slide 10: Booking No., ชื่อ, สถานะ, เช็คอิน-เอาท์ จำนวนคืน + Row Click Detailed Report) */}
      {tab === "table" && (
        <div className="manawa-card overflow-x-auto rounded-3xl">
          <table className="min-w-full divide-y divide-[#ece5d7] text-left text-xs sm:text-sm">
            <thead className="bg-[#FAF8F4] text-xs text-[#132E25]">
              <tr>
                <th className="px-4 py-3.5 font-bold">Booking No.</th>
                <th className="px-4 py-3.5 font-bold">ชื่อ</th>
                <th className="px-4 py-3.5 font-bold">สถานะ</th>
                <th className="px-4 py-3.5 font-bold">
                  เช็คอิน – เช็คเอาท์ (จำนวนคืน)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ece5d7]">
              {loading ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-10 text-center text-xs text-[#5a6862]"
                  >
                    กำลังโหลดข้อมูล...
                  </td>
                </tr>
              ) : displayedBookings.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-10 text-center text-xs text-[#5a6862]"
                  >
                    ไม่พบรายการจองในตัวกรองนี้
                  </td>
                </tr>
              ) : (
                displayedBookings.map((b) => {
                  const nights = diffNights(b.check_in, b.check_out);
                  const statusMeta = BOOKING_STATUS_META[b.status];
                  return (
                    <tr
                      key={b.id}
                      onClick={() => setDetailBooking(b)}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setDetailBooking(b);
                        }
                      }}
                      className="cursor-pointer transition-colors hover:bg-[#FAF8F4] focus:bg-[#FAF8F4] focus:outline-none"
                    >
                      <td className="tabular-nums whitespace-nowrap px-4 py-3.5 font-bold text-[#132E25]">
                        {b.booking_no || b.id.slice(0, 8)}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-[#132E25]">
                        {b.guest_name}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-4 py-3.5 text-[#132E25]">
                        {formatThaiDate(b.check_in, false)} –{" "}
                        {formatThaiDate(b.check_out, false)}{" "}
                        <span className="font-semibold text-[#6B7A3B]">
                          ({nights} คืน)
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Single-Row Horizontal KPI Bar (moved below Calendar & Table) */}
      {tab !== "special_dates" && (
        <div className="manawa-card grid grid-cols-2 divide-y divide-[#ece5d7] rounded-2xl sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="px-4 py-2.5">
            <div className="text-[11px] font-medium text-[#5a6862]">
              {tab === "calendar"
                ? `รวมรายการ (${THAI_MONTH_NAMES[monthIndex]})`
                : "รวมรายการที่แสดง"}
            </div>
            <div className="tabular-nums mt-0.5 text-lg font-bold text-[#132E25] sm:text-xl">
              {kpi.activeCount}{" "}
              <span className="text-xs font-normal text-[#5a6862]">รายการ</span>
            </div>
          </div>

          <div className="px-4 py-2.5">
            <div className="text-[11px] font-medium text-[#5a6862]">
              รวมจำนวนคืน
            </div>
            <div className="tabular-nums mt-0.5 text-lg font-bold text-[#132E25] sm:text-xl">
              {kpi.totalNights}{" "}
              <span className="text-xs font-normal text-[#5a6862]">คืน</span>
            </div>
          </div>

          <div className="px-4 py-2.5">
            <div className="text-[11px] font-medium text-[#5a6862]">
              ยอดรวมการจอง
            </div>
            <div className="tabular-nums mt-0.5 text-lg font-bold text-[#132E25] sm:text-xl">
              ฿{formatThb(kpi.totalRevenue)}
            </div>
          </div>

          <div className="px-4 py-2.5">
            <div className="text-[11px] font-medium text-[#5a6862]">
              ยอดค้างรับ
            </div>
            <div className="tabular-nums mt-0.5 text-lg font-bold text-[#6B7A3B] sm:text-xl">
              ฿{formatThb(kpi.outstanding)}
            </div>
          </div>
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

      {/* Create Booking Modal (Slides 6 & 7) */}
      {createDraft && (
        <BookingModal
          open={Boolean(createDraft)}
          initialData={createDraft}
          onClose={() => setCreateDraft(null)}
          onSaved={() => {
            triggerReload();
          }}
        />
      )}

      {/* Calendar Read-Only Popup (Slide 9) */}
      {calendarPopupBooking && (
        <CalendarBookingPopup
          booking={calendarPopupBooking}
          onClose={() => setCalendarPopupBooking(null)}
          onOpenInTable={(b) => {
            setCalendarPopupBooking(null);
            setTab("table");
            setDetailBooking(b);
          }}
        />
      )}

      {/* Table Detailed Report & Edit Modal (Slide 10) */}
      {detailBooking && (
        <BookingDetailModal
          booking={detailBooking}
          onClose={() => setDetailBooking(null)}
          onUpdated={(updated) => {
            setDetailBooking(null);
            setBookings((prev) =>
              prev.map((b) => (b.id === updated.id ? updated : b)),
            );
            triggerReload();
          }}
          onDeleted={(deletedId) => {
            setDetailBooking(null);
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
