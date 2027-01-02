import { memo } from "react";
import { dayKey, formatDayHeading, shiftDay } from "@/lib/nepalTime";

export interface DayGroup<T> {
  /** YYYY-MM-DD, Nepal time; "" for items without a date. */
  key: string;
  items: T[];
}

/**
 * Groups items into one bucket per Nepal calendar day, newest day first
 * (or oldest first with `ascending`). Item order inside a day is kept, so
 * sort before grouping.
 */
export function groupByDay<T>(
  items: T[],
  getDate: (item: T) => string | Date | null | undefined,
  ascending = false,
): DayGroup<T>[] {
  const buckets = new Map<string, T[]>();
  for (const item of items) {
    const key = dayKey(getDate(item));
    const bucket = buckets.get(key);
    if (bucket) bucket.push(item);
    else buckets.set(key, [item]);
  }
  return [...buckets.entries()]
    .sort(([a], [b]) => {
      if (!a) return 1; // undated last
      if (!b) return -1;
      return ascending ? a.localeCompare(b) : b.localeCompare(a);
    })
    .map(([key, groupItems]) => ({ key, items: groupItems }));
}

export interface DayStat {
  label: string;
  value: string;
  tone?: "emerald" | "amber" | "red" | "slate" | "blue" | "violet" | "teal";
}

const toneClass: Record<NonNullable<DayStat["tone"]>, string> = {
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  amber: "bg-amber-50 text-amber-700 ring-amber-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  slate: "bg-slate-50 text-slate-600 ring-slate-200",
  blue: "bg-blue-50 text-blue-700 ring-blue-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
  teal: "bg-teal-50 text-teal-700 ring-teal-200",
};

/**
 * One day's block. The header is the Nepali date; a page can add how many
 * rows and the day's figures after it.
 */
export const DayBlock = memo(function DayBlock({
  day,
  today,
  count,
  countLabel,
  stats = [],
  children,
}: {
  day: string;
  today: string;
  count?: number;
  /** e.g. ["post payment", "post payments"] */
  countLabel?: [string, string];
  stats?: DayStat[];
  children: React.ReactNode;
}) {
  const relative = !day
    ? "No date"
    : day === today
      ? "Today"
      : day === shiftDay(today, 1)
        ? "Yesterday"
        : null;
  return (
    <section aria-label={day ? formatDayHeading(day) : "No date"} className="rounded-2xl border border-slate-200 bg-white/60 p-2.5 sm:p-3">
      <header className="mb-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 px-1">
        <h2 className="text-[15px] font-semibold text-slate-900 sm:text-base">
          {day ? formatDayHeading(day) : "Undated"}
        </h2>
        {relative && (
          <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">{relative}</span>
        )}
        {typeof count === "number" && countLabel && (
          <span className="text-sm text-slate-600">
            {count} {count === 1 ? countLabel[0] : countLabel[1]}
          </span>
        )}
        {stats.map((stat) => (
          <span
            key={stat.label}
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[13px] ring-1 ring-inset ${toneClass[stat.tone || "slate"]}`}
          >
            <span className="opacity-80">{stat.label}</span>
            <span className="font-semibold tabular-nums">{stat.value}</span>
          </span>
        ))}
        <span className="hidden h-px flex-1 bg-linear-to-r from-slate-200 to-transparent sm:block" aria-hidden />
      </header>
      {children}
    </section>
  );
});
