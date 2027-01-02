"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DailyTable, sumDays } from "@/components/admin/DailyTable";
import { PageHeader } from "@/components/admin/PageHeader";
import { Loading } from "@/components/admin/UI";
import { useToast } from "@/hooks/useToast";
import { BS_MONTHS, bsMonthRange, daysInBsMonth, formatBsDay, fromBs, shiftBsMonth, toBs } from "@/lib/bsDate";
import { getErrorMessage } from "@/lib/errors";
import { formatRs } from "@/lib/money";
import { todayKey, useToday } from "@/lib/nepalTime";
import { useRealtimeRefresh } from "@/lib/socket";
import { revenueService, type DailyFigures } from "@/services/revenueService";

const thisMonth = () => {
  const bs = toBs(todayKey());
  return bs ? { year: bs.year, month: bs.month } : { year: 2083, month: 1 };
};

/** A whole Nepali month, day by day, in four weeks (the last runs to the month's end). */
export default function MonthlyPage() {
  const toast = useToast();
  const today = useToday();
  const [month, setMonth] = useState(thisMonth);
  const [rows, setRows] = useState<DailyFigures[] | null>(null);

  const load = useCallback(async () => {
    try {
      setRows((await revenueService.daily(bsMonthRange(month.year, month.month))).data);
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't load the month"));
    }
  }, [month, toast]);
  useEffect(() => {
    setRows(null);
    void load();
  }, [load]);
  useRealtimeRefresh(load, ["revenue:updated", "post-payment:updated", "parent-request:created", "teacher-profile:created"], 800);

  const next = shiftBsMonth(month.year, month.month, 1);
  const canGoOn = bsMonthRange(next.year, next.month).from <= today;
  const length = daysInBsMonth(month.year, month.month);
  const weeks = [[1, 7], [8, 14], [15, 21], [22, length]].map(([a, b]) => {
    const [from, to] = [fromBs(month.year, month.month, a), fromBs(month.year, month.month, b)];
    return { from, to, rows: (rows ?? []).filter((r) => r.day >= from && r.day <= to && r.day <= today) };
  });
  const total = sumDays(rows ?? []);
  const arrow = "flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-30";

  return (
    <div>
      <PageHeader
        title="Monthly figures"
        subtitle="Every day of the month"
        center={
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Previous month" className={arrow} onClick={() => setMonth(shiftBsMonth(month.year, month.month, -1))}><ChevronLeft size={18} /></button>
            <span className="w-36 text-center font-semibold text-slate-900">{BS_MONTHS[month.month - 1]} {month.year}</span>
            <button type="button" aria-label="Next month" className={arrow} disabled={!canGoOn} onClick={() => setMonth(next)}><ChevronRight size={18} /></button>
          </div>
        }
      />
      {!rows ? (
        <Loading />
      ) : (
        <>
          <p className="mb-4 text-sm text-slate-600">
            <span className="font-semibold text-slate-900">{formatRs(total.net)}</span> net this month: {formatRs(total.prepay)} pre-pay and {formatRs(total.postpay)} post-pay, from {total.requests} parent {total.requests === 1 ? "request" : "requests"}
          </p>
          <div className="grid grid-cols-1 gap-6 2xl:grid-cols-2">
            {weeks.map((w, i) => (
              <section key={w.from} aria-label={`Week ${i + 1}`} className="min-w-0">
                <h2 className="mb-2 text-sm font-semibold text-slate-900">
                  Week {i + 1} <span className="font-normal text-slate-500">{formatBsDay(w.from)} to {formatBsDay(w.to)}</span>
                </h2>
                {w.rows.length ? <DailyTable rows={w.rows} /> : <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-500">Not reached yet</p>}
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
