import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { handleSupabaseError } from "../api-utils";
import {
  MAX_NUMERIC_10_2,
  validateCreateBookingPayload,
  validateDateRange,
  validateUpdateBookingPayload,
} from "../booking-validation";

const FIXED_TODAY = "2026-12-12";

describe("booking-validation: positive cases", () => {
  it("accepts a valid future booking and trims text fields", () => {
    const res = validateCreateBookingPayload(
      {
        guest_name: "  คุณสมชาย  ",
        guest_phone: " 0812345678 ",
        check_in: "2026-12-20",
        check_out: "2026-12-22",
        adults_count: 10,
        kids_6_17_count: 2,
        kids_under_6_count: 1,
        deposit_amount: 5000,
        status: "pending_deposit",
        special_requests: [" หมูกระทะ ", "", "  "],
        remarks: " มาถึง 15:30 ",
      },
      FIXED_TODAY,
    );

    assert.equal(res.ok, true);
    if (!res.ok) return;
    assert.equal(res.data.guest_name, "คุณสมชาย");
    assert.equal(res.data.guest_phone, "0812345678");
    assert.equal(res.data.total_price, null);
    assert.deepEqual(res.data.special_requests, ["หมูกระทะ"]);
    assert.equal(res.data.remarks, "มาถึง 15:30");
  });

  it("allows PATCH status/remarks on an existing past booking when check_in is unchanged", () => {
    const res = validateUpdateBookingPayload(
      { status: "fully_paid", deposit_amount: 13900 },
      { check_in: "2026-12-01", check_out: "2026-12-02" },
      FIXED_TODAY,
    );
    assert.equal(res.ok, true);
  });
});

describe("booking-validation: negative cases (weird & invalid inputs)", () => {
  it("rejects past check_in date on create", () => {
    const res = validateCreateBookingPayload(
      {
        guest_name: "Guest",
        check_in: "2026-12-01",
        check_out: "2026-12-03",
        adults_count: 4,
      },
      FIXED_TODAY,
    );
    assert.equal(res.ok, false);
  });

  it("rejects PATCH moving check_in into the past", () => {
    const res = validateUpdateBookingPayload(
      { check_in: "2026-12-10" },
      { check_in: "2026-12-15", check_out: "2026-12-17" },
      FIXED_TODAY,
    );
    assert.equal(res.ok, false);
  });

  it("rejects PATCH moving check_out on or before existing check_in", () => {
    const res = validateUpdateBookingPayload(
      { check_out: "2026-12-15" },
      { check_in: "2026-12-15", check_out: "2026-12-17" },
      FIXED_TODAY,
    );
    assert.equal(res.ok, false);
  });

  it("rejects blank or whitespace-only guest_name", () => {
    for (const badName of ["", "   ", null, 123]) {
      const res = validateCreateBookingPayload(
        {
          guest_name: badName,
          check_in: "2026-12-20",
          check_out: "2026-12-21",
        },
        FIXED_TODAY,
      );
      assert.equal(res.ok, false);
    }
  });

  it("rejects impossible calendar dates and reversed ranges", () => {
    assert.equal(
      validateDateRange("2026-02-30", "2026-03-01").ok,
      false,
    );
    assert.equal(
      validateDateRange("2026-12-20", "2026-12-19").ok,
      false,
    );
    assert.equal(validateDateRange("bad-date", "2026-12-21").ok, false);
  });

  it("rejects NaN, floats, strings, and negative guest counts", () => {
    const base = {
      guest_name: "Test",
      check_in: "2026-12-20",
      check_out: "2026-12-21",
    };

    for (const badAdults of [0, -1, 1.5, Number.NaN, "4"]) {
      assert.equal(
        validateCreateBookingPayload(
          { ...base, adults_count: badAdults },
          FIXED_TODAY,
        ).ok,
        false,
      );
    }

    for (const badKids of [-1, 2.5, Number.NaN, "0"]) {
      assert.equal(
        validateCreateBookingPayload(
          { ...base, kids_6_17_count: badKids },
          FIXED_TODAY,
        ).ok,
        false,
      );
      assert.equal(
        validateCreateBookingPayload(
          { ...base, kids_under_6_count: badKids },
          FIXED_TODAY,
        ).ok,
        false,
      );
    }
  });

  it("rejects negative, NaN, or non-numeric prices and deposits", () => {
    const base = {
      guest_name: "Test",
      check_in: "2026-12-20",
      check_out: "2026-12-21",
    };

    for (const badMoney of [-1, -0.01, Number.NaN, Number.POSITIVE_INFINITY, "13900"]) {
      assert.equal(
        validateCreateBookingPayload(
          { ...base, total_price: badMoney },
          FIXED_TODAY,
        ).ok,
        false,
      );
      assert.equal(
        validateCreateBookingPayload(
          { ...base, deposit_amount: badMoney },
          FIXED_TODAY,
        ).ok,
        false,
      );
    }
  });

  it("rejects removed inquiry status and arbitrary statuses", () => {
    for (const badStatus of ["inquiry", "paid", "", 123]) {
      const res = validateCreateBookingPayload(
        {
          guest_name: "Test",
          check_in: "2026-12-20",
          check_out: "2026-12-21",
          status: badStatus,
        },
        FIXED_TODAY,
      );
      assert.equal(res.ok, false);
    }
  });
});

describe("booking-validation: boundary cases & DB error mapping", () => {
  it("allows check_in === today and rejects check_in === yesterday", () => {
    const todayBooking = validateCreateBookingPayload(
      {
        guest_name: "Today Guest",
        check_in: "2026-12-12",
        check_out: "2026-12-13",
      },
      FIXED_TODAY,
    );
    assert.equal(todayBooking.ok, true);

    const yesterdayBooking = validateCreateBookingPayload(
      {
        guest_name: "Yesterday Guest",
        check_in: "2026-12-11",
        check_out: "2026-12-13",
      },
      FIXED_TODAY,
    );
    assert.equal(yesterdayBooking.ok, false);
  });

  it("rejects 0-night stay (check_out === check_in) and allows 1-night stay", () => {
    assert.equal(
      validateDateRange("2026-12-20", "2026-12-20").ok,
      false,
    );
    const oneNight = validateDateRange("2026-12-20", "2026-12-21");
    assert.equal(oneNight.ok, true);
    if (oneNight.ok) assert.equal(oneNight.data.nights, 1);
  });

  it("enforces NUMERIC(10, 2) max boundary (99,999,999.99 allowed vs 100,000,000 rejected)", () => {
    const base = {
      guest_name: "Whale Guest",
      check_in: "2026-12-20",
      check_out: "2026-12-21",
    };

    assert.equal(
      validateCreateBookingPayload(
        { ...base, total_price: MAX_NUMERIC_10_2 },
        FIXED_TODAY,
      ).ok,
      true,
    );
    assert.equal(
      validateCreateBookingPayload(
        { ...base, total_price: 100_000_000 },
        FIXED_TODAY,
      ).ok,
      false,
    );
  });

  it("maps DB exclusion, trigger, check, and overflow error codes accurately", async () => {
    const conflictRes = handleSupabaseError({ code: "23P01" }, "fallback");
    assert.equal(conflictRes.status, 409);

    const pastRes = handleSupabaseError({ code: "P0001" }, "fallback");
    assert.equal(pastRes.status, 400);

    const checkRes = handleSupabaseError({ code: "23514" }, "fallback");
    assert.equal(checkRes.status, 400);

    const overflowRes = handleSupabaseError({ code: "22003" }, "fallback");
    assert.equal(overflowRes.status, 400);
  });
});
