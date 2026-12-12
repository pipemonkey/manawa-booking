import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  findOverlappingBookings,
  suggestNearbyAvailableDates,
} from "../availability";
import { calculateBookingPrice, buildMasterText } from "../pricing";
import type { BookingDateSlot, SpecialDate } from "../types";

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
    assert.equal(res.totalPrice, 13900);
  });

  it("calculates Fri-Sat weekend with 2+ nights discount and extra guests", () => {
    // 2026-12-18 (Fri) + 2026-12-19 (Sat), check-out 2026-12-20 (Sun)
    const res = calculateBookingPrice({
      checkIn: "2026-12-18",
      checkOut: "2026-12-20",
      adultsCount: 12,
      kids6To17Count: 2, // 14 billable => 2 extra
      kidsUnder6Count: 1,
    });

    assert.equal(res.nights, 2);
    assert.equal(res.baseSubtotal, 16900 * 2);
    assert.equal(res.extraGuests, 2);
    assert.equal(res.extraGuestTotal, 2 * 900 * 2); // 3,600
    assert.equal(res.discountAmount, 2000);
    assert.equal(res.totalPrice, 33800 + 3600 - 2000); // 35,400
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

  it("builds Thai Master Text with bank info when provided", () => {
    const calc = calculateBookingPrice({
      checkIn: "2026-12-18",
      checkOut: "2026-12-20",
      adultsCount: 10,
      kids6To17Count: 0,
      kidsUnder6Count: 0,
    });
    const text = buildMasterText(calc, {
      isAvailable: true,
      bankAccountInfo: "กสิกร 123-4-56789-0",
    });

    assert.match(text, /Manawa Lakeside/);
    assert.match(text, /31,800 บาท/);
    assert.match(text, /กสิกร 123-4-56789-0/);
  });

  it("handles 12 vs 13 billable guests boundary and ignores kids <6 in quota", () => {
    // 2026-12-14 (Mon) -> 1 night weekday (13,900)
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
    // Nights stayed: Dec 28 (Mon), Dec 29 (Tue) -> neither is Dec 30 New Year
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

    // Nights stayed: Dec 29 (Tue), Dec 30 (Wed New Year) -> blocks discount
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
  ];

  it("allows same-day checkout/checkin turnover and ignores cancelled bookings", () => {
    // Contiguous before: [16, 18) vs [18, 20)
    assert.equal(
      findOverlappingBookings("2026-12-16", "2026-12-18", bookings).length,
      0,
    );

    // Contiguous after: [20, 22) vs [18, 20), also touches cancelled b2
    assert.equal(
      findOverlappingBookings("2026-12-20", "2026-12-22", bookings).length,
      0,
    );

    // Partial start overlap [17, 19), partial end overlap [19, 21), exact [18, 20)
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

    // Editing the booking itself excludes its own ID from conflicts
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
