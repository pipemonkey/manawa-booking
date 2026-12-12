const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = Date.UTC(year, month - 1, day);
  const d = new Date(utc);
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

export function parseIsoDateToUtcMs(dateStr: string): number {
  if (!isValidIsoDate(dateStr)) {
    throw new Error(`Invalid ISO date: "${dateStr}"`);
  }
  const [y, m, d] = dateStr.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function formatUtcMsToIsoDate(utcMs: number): string {
  const d = new Date(utcMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDays(dateStr: string, days: number): string {
  const ms = parseIsoDateToUtcMs(dateStr);
  return formatUtcMsToIsoDate(ms + days * MS_PER_DAY);
}

export function diffNights(checkIn: string, checkOut: string): number {
  const start = parseIsoDateToUtcMs(checkIn);
  const end = parseIsoDateToUtcMs(checkOut);
  return Math.round((end - start) / MS_PER_DAY);
}

export function eachNight(checkIn: string, checkOut: string): string[] {
  const nights = diffNights(checkIn, checkOut);
  if (nights <= 0) return [];
  const result: string[] = [];
  for (let i = 0; i < nights; i += 1) {
    result.push(addDays(checkIn, i));
  }
  return result;
}

export function getDayOfWeek(dateStr: string): number {
  const ms = parseIsoDateToUtcMs(dateStr);
  return new Date(ms).getUTCDay(); // 0 = Sun ... 6 = Sat
}

/**
 * Half-open interval overlap check: [startA, endA) overlaps [startB, endB).
 * Matches PostgreSQL `daterange(check_in, check_out, '[)') && ...` so same-day turnover is allowed.
 */
export function rangesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): boolean {
  return startA < endB && endA > startB;
}

export function getTodayBangkokIso(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function formatThaiDate(dateStr: string, includeWeekday = true): string {
  const ms = parseIsoDateToUtcMs(dateStr);
  const options: Intl.DateTimeFormatOptions = {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(includeWeekday ? { weekday: "short" } : {}),
  };
  return new Intl.DateTimeFormat("th-TH", options).format(new Date(ms));
}

export function formatThb(amount: number): string {
  return new Intl.NumberFormat("th-TH").format(amount);
}
