import { addDays, diffNights, getTodayBangkokIso, rangesOverlap } from "./dates";
import { calculateBookingPrice } from "./pricing";
import { isDateBlockingStatus } from "./status-meta";
import type {
  BookingDateSlot,
  NearbyDateSuggestion,
  PriceInput,
  SpecialDate,
} from "./types";

export function findOverlappingBookings(
  checkIn: string,
  checkOut: string,
  bookings: readonly BookingDateSlot[],
  excludeBookingId?: string,
): BookingDateSlot[] {
  return bookings.filter((b) => {
    if (!isDateBlockingStatus(b.status)) return false;
    if (excludeBookingId && b.id === excludeBookingId) return false;
    return rangesOverlap(checkIn, checkOut, b.check_in, b.check_out);
  });
}

export function findOverlappingPendingBookings(
  checkIn: string,
  checkOut: string,
  bookings: readonly BookingDateSlot[],
  excludeBookingId?: string,
): BookingDateSlot[] {
  return bookings.filter((b) => {
    if (b.status !== "pending_deposit") return false;
    if (excludeBookingId && b.id === excludeBookingId) return false;
    return rangesOverlap(checkIn, checkOut, b.check_in, b.check_out);
  });
}

export function suggestNearbyAvailableDates(
  input: PriceInput,
  bookings: readonly BookingDateSlot[],
  specialDates: readonly SpecialDate[] = [],
  maxSuggestions = 4,
  searchWindowDays = 21,
): NearbyDateSuggestion[] {
  const nights = diffNights(input.checkIn, input.checkOut);
  if (nights <= 0) return [];

  const today = getTodayBangkokIso();
  const candidates: Array<{ offset: number; checkIn: string; checkOut: string }> = [];

  for (let delta = 1; delta <= searchWindowDays; delta += 1) {
    const afterStart = addDays(input.checkIn, delta);
    candidates.push({
      offset: delta,
      checkIn: afterStart,
      checkOut: addDays(afterStart, nights),
    });

    const beforeStart = addDays(input.checkIn, -delta);
    if (beforeStart >= today) {
      candidates.push({
        offset: delta,
        checkIn: beforeStart,
        checkOut: addDays(beforeStart, nights),
      });
    }
  }

  const results: NearbyDateSuggestion[] = [];
  for (const candidate of candidates) {
    if (results.length >= maxSuggestions) break;
    const conflicts = findOverlappingBookings(
      candidate.checkIn,
      candidate.checkOut,
      bookings,
    );
    if (conflicts.length === 0) {
      const calc = calculateBookingPrice(
        {
          ...input,
          checkIn: candidate.checkIn,
          checkOut: candidate.checkOut,
        },
        specialDates,
      );
      results.push({
        checkIn: candidate.checkIn,
        checkOut: candidate.checkOut,
        nights,
        totalPrice: calc.totalPrice,
      });
    }
  }

  return results;
}
