import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  findOverlappingBookings,
  findOverlappingPendingBookings,
  suggestNearbyAvailableDates,
} from "../availability";
import { buildBookingsCsv } from "../csv-export";
import {
  JOURNEY_STEPS,
  buildBookingConfirmedText,
  buildBookingPaymentRequestText,
  buildGreetingInquiryText,
  buildPreArrivalReminderText,
} from "../line-messages";
import {
  buildMasterText,
  calculateBookingPrice,
  computePaymentSplit,
} from "../pricing";
import type { Booking, BookingDateSlot, SpecialDate } from "../types";

describe("calculateBookingPrice", () => {
  it("calculates single weekday night (Sun-Thu) for up to 12 guests", () => {
    // 2026-12-14 is Monday
    const res = calculateBookingPrice({
      checkIn: "2026-12-14",
      checkOut: "2026-12-15",
      adultsCount: 10,
      kids6To17Count: 2,
      kidsUnder6Count: 3, // kids < 6 are free
    });

    assert.equal(res.nights, 1);
    assert.equal(res.billableGuests, 12);
    assert.equal(res.extraGuests, 0);
    assert.equal(res.baseSubtotal, 13900);
    assert.equal(res.discountAmount, 0);
    assert.equal(res.manualDiscount, 0);
    assert.equal(res.totalPrice, 13900);
    assert.equal(res.deposit50Amount, 6950);
    assert.equal(res.remaining50Amount, 6950);
    assert.equal(res.remainingWithDamageDeposit, 11950);
  });

  it("calculates Fri-Sat weekend with 2+ nights discount, extra guests, and manual special discount", () => {
    // 2026-12-18 (Fri) + 2026-12-19 (Sat), check-out 2026-12-20 (Sun)
    const res = calculateBookingPrice({
      checkIn: "2026-12-18",
      checkOut: "2026-12-20",
      adultsCount: 12,
      kids6To17Count: 2, // 14 billable => 2 extra
      kidsUnder6Count: 1,
      manualDiscount: 1400,
    });

    assert.equal(res.nights, 2);
    assert.equal(res.baseSubtotal, 16900 * 2);
    assert.equal(res.extraGuests, 2);
    assert.equal(res.extraGuestTotal, 2 * 900 * 2); // 3,600
    assert.equal(res.discountAmount, 2000);
    assert.equal(res.subtotalBeforeManualDiscount, 35400);
    assert.equal(res.manualDiscount, 1400);
    assert.equal(res.totalPrice, 34000);
    assert.equal(res.deposit50Amount, 17000);
    assert.equal(res.remainingWithDamageDeposit, 22000);
  });

  it("clamps manual discount so total price never goes below zero", () => {
    const res = calculateBookingPrice({
      checkIn: "2026-12-14",
      checkOut: "2026-12-15",
      adultsCount: 4,
      kids6To17Count: 0,
      kidsUnder6Count: 0,
      manualDiscount: 50000,
    });

    assert.equal(res.subtotalBeforeManualDiscount, 13900);
    assert.equal(res.manualDiscount, 13900);
    assert.equal(res.totalPrice, 0);
  });

  it("handles odd total price cleanly in computePaymentSplit", () => {
    const split = computePaymentSplit(13901);
    assert.equal(split.deposit50Amount + split.remaining50Amount, 13901);
    assert.equal(split.remainingWithDamageDeposit, split.remaining50Amount + 5000);
  });

  it("disables 2+ night discount when stay includes a special_dates holiday/long_weekend", () => {
    const specialDates: SpecialDate[] = [
      { date: "2026-12-10", day_type: "holiday", label: "วันรัฐธรรมนูญ" },
    ];
    // 2026-12-10 (Thu holiday) + 2026-12-11 (Fri)
    const res = calculateBookingPrice(
      {
        checkIn: "2026-12-10",
        checkOut: "2026-12-12",
        adultsCount: 8,
        kids6To17Count: 0,
        kidsUnder6Count: 0,
      },
      specialDates,
    );

    assert.equal(res.hasSpecialDate, true);
    assert.equal(res.nightsBreakdown[0].baseRate, 16900);
    assert.equal(res.nightsBreakdown[1].baseRate, 16900);
    assert.equal(res.discountAmount, 0);
    assert.equal(res.totalPrice, 33800);
  });

  it("applies 19,900 THB/night and blocks discount for New Year (Dec 30 - Jan 3)", () => {
    const res = calculateBookingPrice({
      checkIn: "2026-12-30",
      checkOut: "2027-01-01",
      adultsCount: 12,
      kids6To17Count: 0,
      kidsUnder6Count: 0,
    });

    assert.equal(res.nights, 2);
    assert.equal(res.hasSpecialDate, true);
    assert.equal(res.nightsBreakdown[0].rateType, "new_year");
    assert.equal(res.nightsBreakdown[1].rateType, "new_year");
    assert.equal(res.baseSubtotal, 19900 * 2);
    assert.equal(res.discountAmount, 0);
    assert.equal(res.totalPrice, 39800);
  });

  it("builds revamped Slide 5 Master Text with manual discount and without bank info", () => {
    const calc = calculateBookingPrice({
      checkIn: "2026-12-18",
      checkOut: "2026-12-20",
      adultsCount: 13,
      kids6To17Count: 1,
      kidsUnder6Count: 2,
      manualDiscount: 1000,
    });
    const text = buildMasterText(calc, { isAvailable: true });

    assert.match(text, /<< อัพเดทวันและราคา >>/);
    assert.match(text, /บ้านพักว่างพร้อมเข้าพัก/);
    assert.match(text, /• ผู้ใหญ่ 13 ท่าน/);
    assert.match(text, /• ส่วนลดพิเศษ: -1,000 บาท/);
    assert.match(text, /✨ ยอดรวม: 34,400 บาท/);
    assert.doesNotMatch(text, /ช่องทางโอนมัดจำ/);
  });

  it("builds Slide 7 payment request and Slide 9 confirmed LINE OA messages", () => {
    const sampleBooking: Booking = {
      id: "uuid-1",
      booking_no: "MNW-0001",
      guest_name: "คุณมายด์",
      guest_phone: "0812345678",
      primary_channel: "LINE OA",
      referral_source: "IG",
      check_in: "2026-12-24",
      check_out: "2026-12-26",
      adults_count: 13,
      kids_6_17_count: 1,
      kids_under_6_count: 1,
      subtotal_price: 33400,
      manual_discount: 1000,
      total_price: 32400,
      deposit_amount: 16200,
      is_deposit_paid: true,
      deposit_slip_note: "SCB 16,200",
      is_balance_paid: false,
      balance_slip_note: null,
      is_damage_deposit_paid: false,
      is_damage_deposit_refunded: false,
      damage_refund_note: null,
      status: "deposit_paid",
      special_requests: ["หมูกระทะ"],
      remarks: "แก้วไวน์แตก 100.-",
      created_at: "2026-12-01T00:00:00Z",
      updated_at: "2026-12-01T00:00:00Z",
    };

    const slide7 = buildBookingPaymentRequestText(
      sampleBooking,
      "ธนาคารทดสอบ\\nชื่อบัญชี ทดสอบ\\nเลขบัญชี 000-0-00000-0",
    );
    assert.match(slide7, /\[รายละเอียดการจองและการชำระเงิน\]/);
    assert.match(slide7, /ยอดจ่ายมัดจำเพื่อคอนเฟิร์มการจอง: 16,200 บาท/);
    assert.match(slide7, /ยอดจ่ายส่วนที่เหลือ\+ประกันความเสียหาย 21,200 บาท/);
    assert.match(slide7, /ธนาคารทดสอบ\nชื่อบัญชี ทดสอบ/);

    const slide9 = buildBookingConfirmedText(sampleBooking);
    assert.match(slide9, /\[Booking Confirmed\]/);
    assert.match(slide9, /ชำระเงินมัดจำเรียบร้อยแล้ว/);
    assert.match(slide9, /จำนวน 21,200 บาท ก่อนวันเข้าพัก/);
    assert.match(slide9, /เตรียมให้พิเศษจากที่พัก/);
    assert.match(slide9, /กิจกรรมให้อาหารแกะ/);

    const csv = buildBookingsCsv([sampleBooking]);
    assert.ok(csv.startsWith("\uFEFF"));
    assert.match(csv, /MNW-0001/);
    assert.match(csv, /แก้วไวน์แตก 100\.-/);
  });

  it("builds Slide 3 greeting, Slide 12 pre-arrival reminder, and all 7 Journey steps", () => {
    const sampleBooking: Booking = {
      id: "uuid-2",
      booking_no: "MNW-0002",
      guest_name: "คุณเอิร์ธ",
      guest_phone: "0899999999",
      primary_channel: "LINE OA",
      referral_source: null,
      check_in: "2026-12-24",
      check_out: "2026-12-26",
      adults_count: 10,
      kids_6_17_count: 2,
      kids_under_6_count: 1,
      subtotal_price: 31800,
      manual_discount: 0,
      total_price: 31800,
      deposit_amount: 15900,
      is_deposit_paid: true,
      deposit_slip_note: null,
      is_balance_paid: false,
      balance_slip_note: null,
      is_damage_deposit_paid: false,
      is_damage_deposit_refunded: false,
      damage_refund_note: null,
      status: "deposit_paid",
      special_requests: [],
      remarks: null,
      created_at: "2026-12-01T00:00:00Z",
      updated_at: "2026-12-01T00:00:00Z",
    };

    const greeting = buildGreetingInquiryText();
    assert.match(greeting, /Manawa Lakeside/);
    assert.match(greeting, /สอบถามราคา\/เช็กวันว่าง/);

    const preArrivalNoGuide = buildPreArrivalReminderText(sampleBooking, {
      bankAccountInfo: "SCB 123-4-56789-0",
      includeGuide: false,
    });
    assert.match(preArrivalNoGuide, /สวัสดีค่ะคุณ คุณเอิร์ธ/);
    assert.match(preArrivalNoGuide, /ยอดเงิน 20,900 บาท/);
    assert.match(preArrivalNoGuide, /SCB 123-4-56789-0/);
    assert.doesNotMatch(preArrivalNoGuide, /Your Manawa Guide/);

    const preArrivalWithGuide = buildPreArrivalReminderText(sampleBooking, {
      bankAccountInfo: "SCB 123-4-56789-0",
      includeGuide: true,
      guideUrl: "https://example.com/guide",
    });
    assert.match(preArrivalWithGuide, /Your Manawa Guide/);
    assert.match(preArrivalWithGuide, /https:\/\/example\.com\/guide/);

    assert.equal(JOURNEY_STEPS.length, 7);
    for (const step of JOURNEY_STEPS) {
      const msg = step.buildMessage(sampleBooking, {
        bankAccountInfo: "SCB 123",
        includeGuide: true,
      });
      assert.ok(msg.length > 20);
      const fallbackMsg = step.buildMessage(null, {});
      assert.ok(fallbackMsg.length > 20);
    }
  });

  it("handles 12 vs 13 billable guests boundary and ignores kids <6 in quota", () => {
    const atQuota = calculateBookingPrice({
      checkIn: "2026-12-14",
      checkOut: "2026-12-15",
      adultsCount: 10,
      kids6To17Count: 2,
      kidsUnder6Count: 5,
    });
    assert.equal(atQuota.extraGuests, 0);
    assert.equal(atQuota.totalPrice, 13900);

    const overByOne = calculateBookingPrice({
      checkIn: "2026-12-14",
      checkOut: "2026-12-15",
      adultsCount: 10,
      kids6To17Count: 3,
      kidsUnder6Count: 5,
    });
    assert.equal(overByOne.extraGuests, 1);
    assert.equal(overByOne.extraGuestTotal, 900);
    assert.equal(overByOne.totalPrice, 14800);
  });

  it("handles New Year boundary (checkout on Dec 30 keeps discount; staying night of Dec 30 blocks discount)", () => {
    const beforeNewYear = calculateBookingPrice({
      checkIn: "2026-12-28",
      checkOut: "2026-12-30",
      adultsCount: 12,
      kids6To17Count: 0,
      kidsUnder6Count: 0,
    });
    assert.equal(beforeNewYear.hasSpecialDate, false);
    assert.equal(beforeNewYear.discountAmount, 2000);
    assert.equal(beforeNewYear.totalPrice, 13900 * 2 - 2000);

    const touchesNewYear = calculateBookingPrice({
      checkIn: "2026-12-29",
      checkOut: "2026-12-31",
      adultsCount: 12,
      kids6To17Count: 0,
      kidsUnder6Count: 0,
    });
    assert.equal(touchesNewYear.hasSpecialDate, true);
    assert.equal(touchesNewYear.discountAmount, 0);
    assert.equal(touchesNewYear.totalPrice, 13900 + 19900);
  });
});

describe("availability & nearby dates", () => {
  const bookings: BookingDateSlot[] = [
    {
      id: "b1",
      guest_name: "Test Guest",
      check_in: "2026-12-18",
      check_out: "2026-12-20",
      status: "deposit_paid",
    },
    {
      id: "b2",
      guest_name: "Cancelled Guest",
      check_in: "2026-12-20",
      check_out: "2026-12-22",
      status: "cancelled",
    },
    {
      id: "b3",
      guest_name: "No-show Guest",
      check_in: "2026-12-22",
      check_out: "2026-12-24",
      status: "no_show",
    },
    {
      id: "b4",
      guest_name: "Pending Deposit Guest",
      check_in: "2026-12-24",
      check_out: "2026-12-26",
      status: "pending_deposit",
    },
  ];

  it("allows same-day checkout/checkin turnover and ONLY blocks once deposit is paid (pending_deposit, cancelled, no_show do NOT block)", () => {
    assert.equal(
      findOverlappingBookings("2026-12-16", "2026-12-18", bookings).length,
      0,
    );

    // cancelled (20-22), no_show (22-24), and pending_deposit (24-26) must NOT block
    assert.equal(
      findOverlappingBookings("2026-12-20", "2026-12-26", bookings).length,
      0,
    );

    // pending_deposit is surfaced separately as a non-blocking inquiry
    assert.equal(
      findOverlappingPendingBookings("2026-12-24", "2026-12-26", bookings).length,
      1,
    );

    assert.equal(
      findOverlappingBookings("2026-12-17", "2026-12-19", bookings).length,
      1,
    );
    assert.equal(
      findOverlappingBookings("2026-12-19", "2026-12-21", bookings).length,
      1,
    );
    assert.equal(
      findOverlappingBookings("2026-12-18", "2026-12-20", bookings).length,
      1,
    );

    assert.equal(
      findOverlappingBookings("2026-12-18", "2026-12-20", bookings, "b1").length,
      0,
    );
  });

  it("suggests nearby non-overlapping date ranges", () => {
    const suggestions = suggestNearbyAvailableDates(
      {
        checkIn: "2026-12-18",
        checkOut: "2026-12-20",
        adultsCount: 10,
        kids6To17Count: 0,
        kidsUnder6Count: 0,
      },
      bookings,
      [],
      3,
    );

    assert.equal(suggestions.length, 3);
    for (const s of suggestions) {
      assert.equal(s.nights, 2);
      assert.equal(
        findOverlappingBookings(s.checkIn, s.checkOut, bookings).length,
        0,
      );
    }
  });
});
