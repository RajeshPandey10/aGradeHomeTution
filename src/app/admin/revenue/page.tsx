"use client";

import { BS_MONTHS, formatBsDate, formatBsDay, fromBs, shiftBsMonth, toBs } from "@/lib/bsDate";
import { BsDateInput } from "@/components/admin/BsDateInput";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, CalendarRange, Lightbulb, Minus, RefreshCw, Table2 } from "lucide-react";
import { PageHeader } from "@/components/admin/DataTable";
import { Dropdown, Toolbar, ToolbarSpacer } from "@/components/admin/Toolbar";
import { EmptyState, Loading } from "@/components/admin/UI";
import {
  Columns,
  HBars,
  Legend,
  LineChart,
  RevenueColumns,
  SERIES_COLORS,
  SegmentedBar,
} from "@/components/admin/revenue/charts";
import { useToast } from "@/hooks/useToast";
import { getErrorMessage } from "@/lib/errors";
import { formatRs, formatRsCompact } from "@/lib/money";
import { shiftDay, useToday } from "@/lib/nepalTime";
import { useRealtimeRefresh } from "@/lib/socket";
import { revenueService, type Granularity, type RevenueOverview } from "@/services/revenueService";

type Preset = "7d" | "30d" | "90d" | "mtd" | "ytd" | "12m" | "years" | "custom";

const PRESETS: { value: Preset; label: string }[] = [
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "mtd", label: "This month" },
  { value: "ytd", label: "This year" },
  { value: "12m", label: "Last 12 months" },
  { value: "years", label: "All years" },
  { value: "custom", label: "Custom range" },
];

const GRANULARITIES: { value: Granularity; label: string }[] = [
  { value: "day", label: "By day" },
  { value: "month", label: "By month" },
  { value: "year", label: "By year" },
];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const SERIES = [
  { key: "prepaid", label: "App pre-pay", color: SERIES_COLORS.prepaid },
  { key: "qr", label: "QR pay", color: SERIES_COLORS.qr },
  { key: "postpaid", label: "Post-pay collected", color: SERIES_COLORS.postpaid },
  { key: "unsold", label: "Unsold", color: SERIES_COLORS.unsold },
];
const REFUNDS = { key: "refunds", label: "Refunds", color: SERIES_COLORS.refunds };
const NET = { key: "net", label: "Net revenue", color: SERIES_COLORS.net };

// Months and years are Nepali: the server's keys are "2083" and "2083-09"
const periodLabel = (key: string, g: Granularity) =>
  g === "year" ? key : g === "month" ? `${BS_MONTHS[Number(key.slice(5)) - 1] ?? key} ${key.slice(0, 4)}` : formatBsDay(key);

/** The first day of the Nepali month `back` months ago, or of the Nepali year. */
const monthStart = (today: string, back: number) => {
  const bs = toBs(today);
  if (!bs) return `${today.slice(0, 8)}01`;
  const m = shiftBsMonth(bs.year, bs.month, -back);
  return fromBs(m.year, m.month, 1);
};
const yearStart = (today: string) => fromBs(toBs(today)?.year ?? 2083, 1, 1);

function rangeFor(preset: Preset, today: string, custom: { from: string; to: string }): { from: string; to: string; granularity: Granularity } {
  switch (preset) {
    case "7d":
      return { from: shiftDay(today, 6), to: today, granularity: "day" };
    case "30d":
      return { from: shiftDay(today, 29), to: today, granularity: "day" };
    case "90d":
      return { from: shiftDay(today, 89), to: today, granularity: "day" };
    case "mtd":
      return { from: monthStart(today, 0), to: today, granularity: "day" };
    case "ytd":
      return { from: yearStart(today), to: today, granularity: "month" };
    case "12m":
      return { from: monthStart(today, 11), to: today, granularity: "month" };
    case "years":
      return { from: "2024-01-01", to: today, granularity: "year" };
    default:
      return { from: custom.from || shiftDay(today, 29), to: custom.to || today, granularity: "day" };
  }
}

function Delta({ value, upIsGood = true }: { value: number | null; upIsGood?: boolean }) {
  if (value === null) return <span className="text-xs text-slate-400">no earlier data</span>;
  if (value === 0)
    return (
      <span className="inline-flex items-center gap-0.5 text-xs text-slate-500">
        <Minus size={12} /> same as before
      </span>
    );
  const up = value > 0;
  const good = up === upIsGood;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-medium ${good ? "text-emerald-700" : "text-red-700"}`}>
      <Icon size={13} />
      {Math.abs(value)}% vs previous
    </span>
  );
}

function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-slate-900">{value}</p>
      <div className="mt-1 min-h-4">{sub}</div>
    </div>
  );
}

function Card({ title, subtitle, action, children }: { title: string; subtitle?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
          {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/**
 * Revenue: every rupee from app pre-payments, QR payments, post payments
 * and unsold collections, less refunds — by day, month or year, live.
 */
export default function RevenuePage() {
  const toast = useToast();
  const today = useToday();
  const [preset, setPreset] = useState<Preset>("30d");
  const [granularity, setGranularity] = useState<Granularity>("day");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const [data, setData] = useState<RevenueOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showTable, setShowTable] = useState(false);

  const range = useMemo(() => rangeFor(preset, today, custom), [preset, today, custom]);
  // A preset suggests its own grouping; the admin can still change it
  useEffect(() => setGranularity(range.granularity), [preset]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchData = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await revenueService.overview({ from: range.from, to: range.to, granularity });
      setData(res.data);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load revenue"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [range.from, range.to, granularity, toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);
  // Live: any payment, refund or request change re-draws the page
  useRealtimeRefresh(
    fetchData,
    [
      "revenue:updated",
      "post-payment:created",
      "post-payment:updated",
      "post-payment:deleted",
      "request:fulfilled",
      "request:available",
      "parent-request:status-updated",
      "parent-request:created",
      "parent-request:deleted",
    ],
    800,
  );

  const points = useMemo(
    () =>
      (data?.series || []).map((p) => ({
        key: p.key,
        label: periodLabel(p.key, data!.range.granularity),
        values: { prepaid: p.prepaid, qr: p.qr, postpaid: p.postpaid, unsold: p.unsold, refunds: -p.refunds, net: p.net, requests: p.requests, deals: p.deals },
      })),
    [data],
  );

  const highlights = useMemo(() => {
    if (!data) return [];
    const out: string[] = [];
    const t = data.totals;
    if (data.change.net !== null) {
      out.push(`Net revenue is ${data.change.net >= 0 ? "up" : "down"} ${Math.abs(data.change.net)}% on the previous ${data.range.granularity === "day" ? "period" : "range"} (${formatRs(data.previous.net)} → ${formatRs(t.net)}).`);
    }
    const best = [...data.series].sort((a, b) => b.net - a.net)[0];
    if (best && best.net > 0) out.push(`Best ${data.range.granularity}: ${periodLabel(best.key, data.range.granularity)} with ${formatRs(best.net)} net.`);
    const topDay = [...data.weekdays].sort((a, b) => b.amount - a.amount)[0];
    if (topDay && topDay.amount > 0) out.push(`${WEEKDAY_NAMES[topDay.day]} brings in the most (${formatRs(topDay.amount)}).`);
    const mix = [...data.mix].sort((a, b) => b.amount - a.amount)[0];
    if (mix && t.gross > 0) out.push(`${mix.label} is ${Math.round((mix.amount / t.gross) * 100)}% of money collected.`);
    if (data.topAreas[0] && data.topAreas[0].amount > 0) out.push(`Top area: ${data.topAreas[0].area} (${formatRs(data.topAreas[0].amount)}).`);
    if (data.postPayments.overdue > 0) out.push(`${data.postPayments.overdue} post payment${data.postPayments.overdue === 1 ? " is" : "s are"} overdue — ${formatRs(data.postPayments.overdueRevenue)} late.`);
    if (data.refundRate > 10) out.push(`Refund rate is ${data.refundRate}% of deals — worth a look.`);
    if (data.requests.vacant > 0) out.push(`${data.requests.vacant} vacant request${data.requests.vacant === 1 ? "" : "s"} waiting for a teacher right now.`);
    return out;
  }, [data]);

  const rangeText = data ? `${formatBsDate(data.range.from)} to ${formatBsDate(data.range.to)}` : "";

  return (
    <div>
      <PageHeader
        title="Revenue"
        subtitle="App pre-pay + QR pay + post-pay collected + unsold collections − refunds. Updates live."
        action={
          <button
            type="button"
            onClick={() => fetchData()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} /> Refresh
          </button>
        }
      />

      <Toolbar>
        <Dropdown
          label={PRESETS.find((p) => p.value === preset)?.label || "Range"}
          icon={CalendarRange}
          options={PRESETS}
          value={preset}
          onChange={(v) => {
            setPreset(v);
            if (v === "custom" && !custom.from) setCustom({ from: shiftDay(today, 29), to: today });
          }}
          active
        />
        {preset === "custom" && (
          <span className="flex items-center gap-1.5 text-xs text-slate-500">
            <BsDateInput value={custom.from} max={custom.to || today} onChange={(v) => setCustom((c) => ({ ...c, from: v }))} className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm text-slate-700" aria-label="From" />
            to
            <BsDateInput value={custom.to} min={custom.from} max={today} onChange={(v) => setCustom((c) => ({ ...c, to: v }))} className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm text-slate-700" aria-label="To" />
          </span>
        )}
        <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5" role="group" aria-label="Group by">
          {GRANULARITIES.map((g) => (
            <button
              key={g.value}
              type="button"
              aria-pressed={granularity === g.value}
              onClick={() => setGranularity(g.value)}
              className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium ${granularity === g.value ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}
            >
              {g.label}
            </button>
          ))}
        </div>
        <ToolbarSpacer />
        <span className="text-xs text-slate-400">{rangeText}</span>
      </Toolbar>

      {loading || !data ? (
        <Loading />
      ) : (
        <div className={`space-y-4 transition-opacity ${refreshing ? "opacity-60" : ""}`}>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
            <Stat label="Net revenue" value={formatRsCompact(data.totals.net)} sub={<Delta value={data.change.net} />} />
            <Stat label="Collected" value={formatRsCompact(data.totals.gross)} sub={<Delta value={data.change.gross} />} />
            <Stat label="Refunds" value={formatRsCompact(data.totals.refunds)} sub={<Delta value={data.change.refunds} upIsGood={false} />} />
            <Stat label="Deals closed" value={data.totals.deals} sub={<Delta value={data.change.deals} />} />
            <Stat label="Average per deal" value={formatRsCompact(data.averageDeal)} sub={<span className="text-xs text-slate-500">money ÷ deals</span>} />
            <Stat label="Refund rate" value={`${data.refundRate}%`} sub={<span className="text-xs text-slate-500">{data.totals.refundCount} refund{data.totals.refundCount === 1 ? "" : "s"}</span>} />
          </div>

          <Card
            title={`Revenue ${granularity === "day" ? "by day" : granularity === "month" ? "by month" : "by year"}`}
            subtitle="Money in, stacked by source; refunds below the line; net as the dark line"
            action={
              <button
                type="button"
                onClick={() => setShowTable((s) => !s)}
                aria-pressed={showTable}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <Table2 size={13} /> {showTable ? "Chart" : "Table"}
              </button>
            }
          >
            {showTable ? (
              <div className="max-h-96 overflow-auto rounded-lg border border-slate-200">
                <table className="table-text w-full min-w-[640px] text-lg">
                  <thead className="sticky top-0 bg-slate-50 text-left text-[13px] text-slate-500">
                    <tr>
                      <th className="px-3 py-3 font-medium">Period</th>
                      {SERIES.map((s) => (
                        <th key={s.key} className="px-3 py-3 text-right font-medium">{s.label}</th>
                      ))}
                      <th className="px-3 py-3 text-right font-medium">Refunds</th>
                      <th className="px-3 py-3 text-right font-medium">Net</th>
                      <th className="px-3 py-3 text-right font-medium">Deals</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {data.series.map((p) => (
                      <tr key={p.key}>
                        <td className="px-3 py-4 text-slate-700">{periodLabel(p.key, data.range.granularity)}</td>
                        {SERIES.map((s) => (
                          <td key={s.key} className="px-3 py-4 text-right text-slate-700">{formatRs(p[s.key as "prepaid"])}</td>
                        ))}
                        <td className="px-3 py-4 text-right text-slate-700">{p.refunds ? `− ${formatRs(p.refunds)}` : formatRs(0)}</td>
                        <td className="px-3 py-4 text-right font-semibold text-slate-900">{formatRs(p.net)}</td>
                        <td className="px-3 py-4 text-right text-slate-700">{p.deals}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : data.totals.gross === 0 && data.totals.refunds === 0 ? (
              <EmptyState message="No money moved in this range" />
            ) : (
              <>
                <RevenueColumns points={points} series={SERIES} negative={REFUNDS} line={NET} />
                <div className="mt-3">
                  <Legend
                    items={[
                      ...[...SERIES, REFUNDS].map((s) => ({ label: s.label, color: s.color, kind: "box" as const })),
                      { label: NET.label, color: NET.color, kind: "line" as const },
                    ]}
                  />
                </div>
              </>
            )}
          </Card>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card title="Where the money came from" subtitle="Share of money collected in this range">
              <SegmentedBar parts={data.mix.map((m) => ({ key: m.kind, label: m.label, value: m.amount, color: SERIES_COLORS[m.kind] }))} />
            </Card>
            <Card title="Post-payment health" subtitle="Everything still owed, right now (not just this range)">
              <SegmentedBar
                parts={[
                  { key: "collected", label: "Collected", value: data.postPayments.collected, color: "#0aac23" },
                  { key: "pending", label: "Still to collect", value: data.postPayments.pendingRevenue - data.postPayments.overdueRevenue, color: "#fbb315" },
                  { key: "overdue", label: "Overdue", value: data.postPayments.overdueRevenue, color: "#f18a59" },
                  { key: "bad", label: "Bad debt", value: data.postPayments.badDebt, color: "#dc3c3d" },
                ]}
              />
              <p className="mt-3 text-xs text-slate-500">
                {data.postPayments.converted} converted · {data.postPayments.pending} pending ({data.postPayments.overdue} overdue) · {data.postPayments.rejected} rejected ·{" "}
                {data.postPayments.blacklisted} blacklisted
                {data.postPayments.collectionRate !== null && ` · ${data.postPayments.collectionRate}% of decided ones converted`}
              </p>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card title="Demand vs deals" subtitle="Requests created and tuitions closed in each period">
              <LineChart
                points={points}
                series={[
                  { key: "requests", label: "Requests created", color: SERIES_COLORS.prepaid },
                  { key: "deals", label: "Deals closed", color: SERIES_COLORS.qr },
                ]}
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <Legend
                  items={[
                    { label: "Requests created", color: SERIES_COLORS.prepaid, kind: "line" },
                    { label: "Deals closed", color: SERIES_COLORS.qr, kind: "line" },
                  ]}
                />
                <span className="text-xs text-slate-500">
                  {data.requests.created} created · {data.requests.fulfilledFromRange} of them fulfilled
                  {data.requests.fulfillmentRate !== null && ` (${data.requests.fulfillmentRate}%)`}
                </span>
              </div>
            </Card>
            <Card title="Best days of the week" subtitle="Net revenue by weekday (Nepal time)">
              <Columns
                rows={data.weekdays.map((w) => ({ key: String(w.day), label: WEEKDAYS[w.day], value: w.amount, sub: String(w.deals) }))}
                highlight={String([...data.weekdays].sort((a, b) => b.amount - a.amount)[0]?.day)}
              />
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Card title="Top teachers" subtitle="Net money paid in this range">
              <HBars rows={data.topTeachers.map((t) => ({ key: t.teacherId, label: t.name, value: t.amount, sub: `${t.deals} deal${t.deals === 1 ? "" : "s"}` }))} />
            </Card>
            <Card title="Top areas" subtitle="Net revenue by the first part of the address">
              <HBars rows={data.topAreas.map((a) => ({ key: a.area, label: a.area, value: a.amount, sub: `${a.deals} deal${a.deals === 1 ? "" : "s"}` }))} />
            </Card>
            <Card title="Highlights" subtitle="What stands out in this range">
              {highlights.length === 0 ? (
                <p className="text-sm text-slate-400">Nothing stands out yet.</p>
              ) : (
                <ul className="space-y-2.5 text-sm text-slate-700">
                  {highlights.map((h) => (
                    <li key={h} className="flex gap-2">
                      <Lightbulb size={15} className="mt-0.5 shrink-0 text-amber-500" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Stat label="All-time net revenue" value={formatRsCompact(data.allTimeNet)} />
            <Stat label="Long-term tuitions" value={formatRsCompact(data.durations.find((d) => d.duration === "Long term")?.amount || 0)} sub={<span className="text-xs text-slate-500">in this range</span>} />
            <Stat label="Short-term tuitions" value={formatRsCompact(data.durations.find((d) => d.duration === "Short term")?.amount || 0)} sub={<span className="text-xs text-slate-500">in this range</span>} />
            <Stat label="Vacant now" value={data.requests.vacant} sub={<span className="text-xs text-slate-500">waiting for a teacher</span>} />
            <Stat label="Awaiting approval" value={data.requests.pending} sub={<span className="text-xs text-slate-500">{data.requests.underReview} {data.requests.underReview === 1 ? "booking" : "bookings"} to review</span>} />
            <Stat label="Bad debt" value={formatRsCompact(data.postPayments.badDebt)} sub={<span className="text-xs text-slate-500">from blacklisted post payments</span>} />
          </div>
        </div>
      )}
    </div>
  );
}
