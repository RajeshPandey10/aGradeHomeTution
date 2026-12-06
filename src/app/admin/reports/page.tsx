"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarClock, CalendarRange, Download, Eye, FileDown, FileText, Loader2, Printer, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/admin/DataTable";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { EmptyState, Loading } from "@/components/admin/UI";
import { useToast } from "@/hooks/useToast";
import { getErrorMessage } from "@/lib/errors";
import { formatRs } from "@/lib/money";
import { formatDayHeading, formatShortDate, formatTime, shiftDay, useToday } from "@/lib/nepalTime";
import {
  revenueService,
  type DailyReport,
  type GenerateRequest,
  type RangeReport,
  type ReportSettings,
} from "@/services/revenueService";

type ReportType = DailyReport["type"];
type AnyReport = DailyReport | RangeReport;
type GenerateMode = GenerateRequest["mode"];
type RangeMode = "upto" | "between";

const TYPES: readonly ReportType[] = ["prepayment", "postpayment"];

const TYPE_LABEL: Record<ReportType, string> = {
  prepayment: "Pre payments",
  postpayment: "Post payments",
};

const isDayReport = (r: AnyReport): r is DailyReport => "day" in r && !!r.day;

const sizeLabel = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/** Same names the server gives the files. */
const fileName = (r: AnyReport) => {
  const prefix = r.type === "prepayment" ? "pre-payments" : "post-payments";
  if (isDayReport(r)) return `${prefix}-${r.day}.pdf`;
  return r.from ? `${prefix}-${r.from}-to-${r.to}.pdf` : `${prefix}-up-to-${r.to}.pdf`;
};

/** "1 Nov 2026 – 30 Nov 2026" or "Up to 6 Dec 2026". */
const periodLabel = (r: { from: string | null; to: string }) =>
  r.from ? `${formatShortDate(r.from)} – ${formatShortDate(r.to)}` : `Up to ${formatShortDate(r.to)}`;

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;

const inputClass =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-[15px] text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500";

const GENERATE_HINT: Record<GenerateMode, string> = {
  day: "Makes (or remakes) both PDFs for one day.",
  upto: "One PDF of pre payments and one of post payments, covering everything up to the date.",
  between: "One PDF of pre payments and one of post payments, covering the days you choose.",
};

/** A small segmented control ("One day" · "Up to a date" · "Between dates"). */
function ModeToggle<V extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: V;
  options: readonly (readonly [V, string])[];
  onChange: (value: V) => void;
  label: string;
}) {
  return (
    <div className="inline-flex flex-wrap rounded-lg border border-slate-300 p-0.5 text-sm" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          onClick={() => onChange(v)}
          className={`cursor-pointer rounded-md px-3 py-1.5 font-medium ${value === v ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"}`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/** One stored PDF (or a dashed "not generated" slot) with open / print / download / delete. */
function ReportCard({
  type,
  report,
  busy,
  label,
  onOpen,
  onDelete,
}: {
  type: ReportType;
  report?: AnyReport;
  busy: string | null;
  /** For screen readers: what the buttons act on, e.g. "Pre payments 2026-12-06". */
  label: string;
  onOpen: (r: AnyReport, mode: "view" | "download" | "print") => void;
  onDelete: (r: AnyReport) => void;
}) {
  if (!report) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 px-3 py-2.5 text-sm text-slate-500">
        {TYPE_LABEL[type]}: not generated
      </div>
    );
  }
  const by = isDayReport(report) && report.auto ? "auto" : report.generatedBy?.name || "manual";
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5">
      <FileText size={20} className={type === "prepayment" ? "shrink-0 text-blue-600" : "shrink-0 text-violet-600"} />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold text-slate-900">{TYPE_LABEL[type]}</p>
        <p className="truncate text-[13px] text-slate-700">
          {report.count} {report.count === 1 ? "row" : "rows"} · {formatRs(report.total)} · {sizeLabel(report.size)}
        </p>
        <p className="truncate text-[13px] text-slate-500">
          {by} · {formatShortDate(report.generatedAt)}, {formatTime(report.generatedAt)}
        </p>
      </div>
      <div className="flex shrink-0 gap-1">
        {[
          { mode: "view" as const, icon: Eye, text: "Open" },
          { mode: "print" as const, icon: Printer, text: "Print" },
          { mode: "download" as const, icon: Download, text: "Download" },
        ].map((b) => (
          <button
            key={b.mode}
            type="button"
            onClick={() => onOpen(report, b.mode)}
            disabled={!!busy}
            title={b.text}
            aria-label={`${b.text} ${label}`}
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            {busy === `${report._id}:${b.mode}` ? <Loader2 size={15} className="animate-spin" /> : <b.icon size={15} />}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onDelete(report)}
          disabled={!!busy}
          title="Delete"
          aria-label={`Delete ${label}`}
          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-40"
        >
          <Trash2 size={15} />
        </button>
      </div>
    </div>
  );
}

/**
 * Payment reports: one A4 PDF of pre payments and one of post payments
 * (each filled tuition with the parent's and the teacher's name and number).
 * Day reports are made automatically at the set time, or on demand; period
 * reports (everything up to a date, or between two dates) on demand. All
 * are kept on the server until deleted.
 */
export default function ReportsPage() {
  const toast = useToast();
  const today = useToday();
  const [reports, setReports] = useState<DailyReport[]>([]);
  const [ranges, setRanges] = useState<RangeReport[]>([]);
  const [settings, setSettings] = useState<ReportSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [genMode, setGenMode] = useState<GenerateMode>("day");
  const [genDay, setGenDay] = useState("");
  const [genFrom, setGenFrom] = useState("");
  const [genTo, setGenTo] = useState("");
  const [generating, setGenerating] = useState(false);
  const [autoEnabled, setAutoEnabled] = useState(true);
  const [autoTime, setAutoTime] = useState("23:55");
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [deleteMode, setDeleteMode] = useState<RangeMode>("upto");
  const [delFrom, setDelFrom] = useState("");
  const [delTo, setDelTo] = useState("");
  const [confirmRange, setConfirmRange] = useState(false);
  const [confirmOne, setConfirmOne] = useState<AnyReport | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    try {
      const res = await revenueService.reports();
      setReports(res.data.reports);
      setRanges(res.data.ranges || []);
      setSettings(res.data.settings);
      setAutoEnabled(res.data.settings.autoEnabled);
      setAutoTime(res.data.settings.autoTime);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load reports"));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);
  useEffect(() => {
    if (!genDay) setGenDay(today);
    if (!genTo) setGenTo(today);
    if (!genFrom) setGenFrom(`${today.slice(0, 8)}01`);
    if (!delTo) setDelTo(shiftDay(today, 30));
  }, [today, genDay, genTo, genFrom, delTo]);

  const days = useMemo(() => {
    const map = new Map<string, DailyReport[]>();
    for (const r of reports) map.set(r.day, [...(map.get(r.day) || []), r]);
    return [...map.entries()].sort(([a], [b]) => b.localeCompare(a));
  }, [reports]);

  // One row per period, newest end first (the server sends them sorted)
  const periods = useMemo(() => {
    const map = new Map<string, RangeReport[]>();
    for (const r of ranges) {
      const key = `${r.from || ""}|${r.to}`;
      map.set(key, [...(map.get(key) || []), r]);
    }
    return [...map.values()];
  }, [ranges]);

  // Same rule as the server: day reports of those days, and period reports
  // whose whole period lies inside
  const inDeleteRange = useMemo(() => {
    const from = deleteMode === "between" ? delFrom : "";
    const dayCount = reports.filter((r) => r.day <= delTo && (!from || r.day >= from)).length;
    const rangeCount = ranges.filter((r) => r.to <= delTo && (!from || (!!r.from && r.from >= from))).length;
    return dayCount + rangeCount;
  }, [reports, ranges, delTo, delFrom, deleteMode]);

  const generateRequest = (): GenerateRequest | null => {
    if (genMode === "day") return genDay ? { mode: "day", day: genDay } : null;
    if (genMode === "upto") return genTo ? { mode: "upto", to: genTo } : null;
    return genFrom && genTo && genFrom <= genTo ? { mode: "between", from: genFrom, to: genTo } : null;
  };
  const request = generateRequest();

  const generate = async () => {
    if (!request) return;
    setGenerating(true);
    try {
      const res = await revenueService.generateReports(request);
      toast.success(res.message || "Reports are ready");
      fetchAll();
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't generate the reports"));
    } finally {
      setGenerating(false);
    }
  };

  const saveSchedule = async () => {
    setSavingSchedule(true);
    try {
      const res = await revenueService.saveReportSettings({ autoEnabled, autoTime });
      setSettings(res.data);
      toast.success(autoEnabled ? `Reports will be made every day at ${autoTime}` : "Automatic reports turned off");
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't save the schedule"));
    } finally {
      setSavingSchedule(false);
    }
  };

  /** Fetches the PDF (it needs the admin's token) and hands back a blob URL. */
  const blobUrl = async (r: AnyReport) => {
    const blob = await revenueService.reportFile(r._id);
    return URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
  };

  const open = async (r: AnyReport, mode: "view" | "download" | "print") => {
    setBusy(`${r._id}:${mode}`);
    // Opened before the await so pop-up blockers allow it
    const tab = mode === "view" ? window.open("", "_blank") : null;
    try {
      const url = await blobUrl(r);
      if (mode === "view") {
        if (tab) tab.location.href = url;
        else window.open(url, "_blank");
      } else if (mode === "download") {
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName(r);
        document.body.appendChild(a);
        a.click();
        a.remove();
      } else {
        const frame = document.createElement("iframe");
        frame.style.position = "fixed";
        frame.style.width = "0";
        frame.style.height = "0";
        frame.style.border = "0";
        frame.src = url;
        frame.onload = () => {
          try {
            frame.contentWindow?.focus();
            frame.contentWindow?.print();
          } catch {
            window.open(url, "_blank");
          }
          setTimeout(() => frame.remove(), 60_000);
        };
        document.body.appendChild(frame);
      }
      setTimeout(() => URL.revokeObjectURL(url), 120_000);
    } catch (err) {
      tab?.close();
      toast.error(getErrorMessage(err, "Couldn't open the report. Try generating it again."));
    } finally {
      setBusy(null);
    }
  };

  const deleteRange = async () => {
    setBusy("range");
    try {
      const res = await revenueService.deleteReports({ to: delTo, from: deleteMode === "between" ? delFrom || null : null });
      toast.success(res.message || "Reports deleted");
      setConfirmRange(false);
      fetchAll();
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't delete the reports"));
    } finally {
      setBusy(null);
    }
  };

  const deleteOne = async () => {
    if (!confirmOne) return;
    setBusy(`${confirmOne._id}:delete`);
    try {
      await revenueService.deleteReport(confirmOne._id);
      toast.success("Report deleted");
      setConfirmOne(null);
      fetchAll();
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't delete the report"));
    } finally {
      setBusy(null);
    }
  };

  const describe = (r: AnyReport) =>
    isDayReport(r)
      ? r.day
      : r.from
        ? `${formatShortDate(r.from)} – ${formatShortDate(r.to)}`
        : `everything up to ${formatShortDate(r.to)}`;

  return (
    <div>
      <PageHeader title="Daily Reports" subtitle="A4 PDFs of pre payments and post payments — for a day, up to a date or between dates — kept until you delete them" />

      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <FileDown size={18} className="text-blue-600" /> Generate now
          </h2>
          <div className="mt-2">
            <ModeToggle
              label="What to generate"
              value={genMode}
              onChange={setGenMode}
              options={[
                ["day", "One day"],
                ["upto", "Up to a date"],
                ["between", "Between dates"],
              ]}
            />
          </div>
          <p className="mt-2 text-sm text-slate-600">{GENERATE_HINT[genMode]}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-600">
            {genMode === "day" && (
              <input type="date" value={genDay} max={today} onChange={(e) => setGenDay(e.target.value)} className={inputClass} aria-label="Day" />
            )}
            {genMode === "upto" && (
              <>
                <span>Everything up to</span>
                <input type="date" value={genTo} max={today} onChange={(e) => setGenTo(e.target.value)} className={inputClass} aria-label="Up to" />
              </>
            )}
            {genMode === "between" && (
              <>
                <input type="date" value={genFrom} max={genTo || today} onChange={(e) => setGenFrom(e.target.value)} className={inputClass} aria-label="From" />
                to
                <input type="date" value={genTo} min={genFrom || undefined} max={today} onChange={(e) => setGenTo(e.target.value)} className={inputClass} aria-label="To" />
              </>
            )}
            <button
              type="button"
              onClick={generate}
              disabled={generating || !request}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-[15px] font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
            >
              {generating ? <Loader2 size={16} className="animate-spin" /> : <FileDown size={16} />} Generate
            </button>
          </div>
          {genMode === "between" && genFrom && genTo && genFrom > genTo && (
            <p className="mt-2 text-sm text-red-600">The first day must be on or before the last day.</p>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <CalendarClock size={18} className="text-blue-600" /> Automatic every day
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Each day&apos;s two reports are made at this time (Nepal time).
            {settings?.lastAutoDay ? ` Last made for ${settings.lastAutoDay}.` : ""}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[15px] text-slate-800">
              <input type="checkbox" checked={autoEnabled} onChange={(e) => setAutoEnabled(e.target.checked)} className="h-4 w-4 accent-blue-600" />
              On
            </label>
            <input type="time" value={autoTime} onChange={(e) => setAutoTime(e.target.value)} disabled={!autoEnabled} className={`${inputClass} disabled:opacity-50`} aria-label="Time" />
            <button
              type="button"
              onClick={saveSchedule}
              disabled={savingSchedule || !/^\d{2}:\d{2}$/.test(autoTime)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-[15px] font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-40"
            >
              {savingSchedule && <Loader2 size={16} className="animate-spin" />} Save
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Trash2 size={18} className="text-red-600" /> Delete from the server
          </h2>
          <div className="mt-2">
            <ModeToggle
              label="What to delete"
              value={deleteMode}
              onChange={setDeleteMode}
              options={[
                ["upto", "Up to a date"],
                ["between", "Between dates"],
              ]}
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-600">
            {deleteMode === "between" && (
              <>
                <input type="date" value={delFrom} max={delTo} onChange={(e) => setDelFrom(e.target.value)} className={inputClass} aria-label="Delete from" />
                to
              </>
            )}
            {deleteMode === "upto" && <span>Everything up to</span>}
            <input type="date" value={delTo} min={deleteMode === "between" ? delFrom : undefined} onChange={(e) => setDelTo(e.target.value)} className={inputClass} aria-label="Delete to" />
            <button
              type="button"
              onClick={() => setConfirmRange(true)}
              disabled={!delTo || (deleteMode === "between" && !delFrom) || inDeleteRange === 0}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-[15px] font-semibold text-white hover:bg-red-700 disabled:opacity-40"
            >
              Delete {inDeleteRange || ""}
            </button>
          </div>
          <p className="mt-2 text-[13px] text-slate-500">Period reports go too when their whole period is inside these dates.</p>
        </section>
      </div>

      {loading ? (
        <Loading />
      ) : days.length === 0 && periods.length === 0 ? (
        <EmptyState message="No reports yet. Generate one above — or they'll appear here after the daily run." />
      ) : (
        <div className="space-y-6">
          {periods.length > 0 && (
            <section aria-labelledby="period-reports">
              <h2 id="period-reports" className="mb-2 flex items-center gap-2 text-base font-semibold text-slate-900">
                <CalendarRange size={18} className="text-indigo-600" /> Period reports
              </h2>
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <ul className="divide-y divide-slate-100">
                  {periods.map((list) => {
                    const first = list[0];
                    return (
                      <li key={`${first.from || ""}|${first.to}`} className="flex flex-col gap-3 px-4 py-3 lg:flex-row lg:items-center">
                        <div className="w-64 shrink-0">
                          <p className="text-[15px] font-semibold text-slate-900">{periodLabel(first)}</p>
                          <p className="text-[13px] text-slate-500">
                            {first.from ? `${daysBetween(first.from, first.to)} days` : "Everything up to that day"}
                          </p>
                        </div>
                        <div className="grid flex-1 grid-cols-1 gap-2 md:grid-cols-2">
                          {TYPES.map((type) => (
                            <ReportCard
                              key={type}
                              type={type}
                              report={list.find((x) => x.type === type)}
                              busy={busy}
                              label={`${TYPE_LABEL[type]} ${periodLabel(first)}`}
                              onOpen={open}
                              onDelete={setConfirmOne}
                            />
                          ))}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </section>
          )}

          {days.length > 0 && (
            <section aria-labelledby="day-reports">
              <h2 id="day-reports" className="mb-2 flex items-center gap-2 text-base font-semibold text-slate-900">
                <FileText size={18} className="text-blue-600" /> Daily reports
              </h2>
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <ul className="divide-y divide-slate-100">
                  {days.map(([day, list]) => (
                    <li key={day} className="flex flex-col gap-3 px-4 py-3 lg:flex-row lg:items-center">
                      <div className="w-64 shrink-0">
                        <p className="text-[15px] font-semibold text-slate-900">{formatDayHeading(day)}</p>
                        <p className="text-[13px] text-slate-500">{day === today ? "Today" : day}</p>
                      </div>
                      <div className="grid flex-1 grid-cols-1 gap-2 md:grid-cols-2">
                        {TYPES.map((type) => (
                          <ReportCard
                            key={type}
                            type={type}
                            report={list.find((x) => x.type === type)}
                            busy={busy}
                            label={`${TYPE_LABEL[type]} ${day}`}
                            onOpen={open}
                            onDelete={setConfirmOne}
                          />
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmRange}
        onClose={() => setConfirmRange(false)}
        onConfirm={deleteRange}
        title="Delete reports"
        message={`Delete ${inDeleteRange} report${inDeleteRange === 1 ? "" : "s"} ${deleteMode === "between" ? `from ${delFrom} to ${delTo}` : `up to ${delTo}`} from the server? This can't be undone (you can generate them again).`}
        confirmLabel="Delete"
        confirmColor="red"
        loading={busy === "range"}
      />
      <ConfirmDialog
        open={!!confirmOne}
        onClose={() => setConfirmOne(null)}
        onConfirm={deleteOne}
        title="Delete report"
        message={confirmOne ? `Delete the ${TYPE_LABEL[confirmOne.type].toLowerCase()} report for ${describe(confirmOne)}?` : ""}
        confirmLabel="Delete"
        confirmColor="red"
        loading={!!confirmOne && busy === `${confirmOne._id}:delete`}
      />
    </div>
  );
}
