/**
 * Bikram Sambat (Nepali) dates. Dates are stored, sent and compared as AD
 * (YYYY-MM-DD keys of Nepal days); this only turns them into the BS dates
 * shown in the panel, and back for the date pickers. The backend has the same
 * table in src/utils/bsDate.js — keep the two in step.
 *
 * Month lengths follow the published calendar (there is no formula for
 * them). A date outside the table falls back to its AD form.
 */

export const BS_MONTHS = [
  "Baisakh", "Jestha", "Ashadh", "Shrawan", "Bhadra", "Ashwin",
  "Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra",
] as const;
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

const DAY_MS = 24 * 60 * 60 * 1000;
export const FIRST_BS_YEAR = 2070;
// 1 Baisakh 2070
const FIRST_DAY = Date.UTC(2013, 3, 14) / DAY_MS;
const MONTH_DAYS: Record<number, number[]> = {
  2070: [31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30],
  2071: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2072: [31, 32, 31, 32, 31, 30, 30, 29, 30, 29, 30, 30],
  2073: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31],
  2074: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30],
  2075: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2076: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2077: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2078: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30],
  2079: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2080: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2081: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2082: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2084: [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30],
  2085: [31, 32, 31, 32, 30, 31, 30, 30, 29, 30, 30, 30],
  2086: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
  2087: [31, 31, 32, 31, 31, 31, 30, 30, 29, 30, 30, 30],
  2088: [30, 31, 32, 32, 30, 31, 30, 30, 29, 30, 30, 30],
  2089: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
  2090: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
};
export const LAST_BS_YEAR = Math.max(...Object.keys(MONTH_DAYS).map(Number));

export interface BsDate {
  year: number;
  /** 1 (Baisakh) to 12 (Chaitra) */
  month: number;
  day: number;
  monthName: string;
  weekday: string;
}

const indexOfKey = (key: string) => Math.floor(Date.parse(`${key}T00:00:00Z`) / DAY_MS);
const keyOfIndex = (index: number) => new Date(index * DAY_MS).toISOString().slice(0, 10);

/** The BS date of an AD day (YYYY-MM-DD), or null outside the table. */
export function toBs(key: string): BsDate | null {
  const index = indexOfKey(key);
  let left = index - FIRST_DAY;
  if (!Number.isFinite(left) || left < 0) return null;
  for (let year = FIRST_BS_YEAR; MONTH_DAYS[year]; year += 1) {
    for (let m = 0; m < 12; m += 1) {
      const length = MONTH_DAYS[year][m];
      if (left < length) {
        return {
          year,
          month: m + 1,
          day: left + 1,
          monthName: BS_MONTHS[m],
          weekday: WEEKDAYS[new Date(index * DAY_MS).getUTCDay()],
        };
      }
      left -= length;
    }
  }
  return null;
}

export const daysInBsMonth = (year: number, month: number) => MONTH_DAYS[year]?.[month - 1] ?? 0;

/** The AD day (YYYY-MM-DD) of a BS date, or "" outside the table. */
export function fromBs(year: number, month: number, day: number): string {
  if (!MONTH_DAYS[year] || month < 1 || month > 12) return "";
  let index = FIRST_DAY;
  for (let y = FIRST_BS_YEAR; y < year; y += 1) index += MONTH_DAYS[y].reduce((a, b) => a + b, 0);
  for (let m = 1; m < month; m += 1) index += MONTH_DAYS[year][m - 1];
  return keyOfIndex(index + day - 1);
}

/** The BS month `n` months after (negative: before) a given one. */
export function shiftBsMonth(year: number, month: number, n: number) {
  const index = year * 12 + (month - 1) + n;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** First and last AD day of a BS month. */
export const bsMonthRange = (year: number, month: number) => ({
  from: fromBs(year, month, 1),
  to: fromBs(year, month, daysInBsMonth(year, month)),
});

/** "24 Poush 2083" */
export function formatBsDate(key: string): string {
  const d = toBs(key);
  return d ? `${d.day} ${d.monthName} ${d.year}` : key;
}

/** "Saturday, 24 Poush, 2083" */
export function formatBsHeading(key: string): string {
  const d = toBs(key);
  return d ? `${d.weekday}, ${d.day} ${d.monthName}, ${d.year}` : key;
}

/** "Poush 20" */
export function formatBsDay(key: string): string {
  const d = toBs(key);
  return d ? `${d.monthName} ${d.day}` : key;
}
