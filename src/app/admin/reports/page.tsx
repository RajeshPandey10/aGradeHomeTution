"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarClock, Download, Eye, FileDown, FileText, Loader2, Printer, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/admin/DataTable";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { EmptyState, Loading } from "@/components/admin/UI";
import { useToast } from "@/hooks/useToast";
import { getErrorMessage } from "@/lib/errors";
import { formatRs } from "@/lib/money";
import { formatDayHeading, formatShortDate, formatTime, shiftDay, useToday } from "@/lib/nepalTime";
import { revenueService, type DailyReport, type ReportSettings } from "@/services/revenueService";

const TYPE_LABEL: Record<DailyReport["type"], string> = {
  prepayment: "Pre payments",
  postpayment: "Post payments",
};

const sizeLabel = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

const fileName = (r: DailyReport) => `${r.type === "prepayment" ? "pre-payments" : "post-payments"}-${r.day}.pdf`;

const inputClass = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500";

/**
 * Daily payment reports: one A4 PDF of the day's pre payments and one of its
 * post payments (each filled tuition with the parent's and the teacher's
 * name and number). Made automatically at the set time, or on demand; kept
 * on the server until deleted.
 */
export default function ReportsPage() {
  const toast = useToast();
  const today = useToday();
  const [reports, setReports] = useState<DailyReport[]>([]);
  const [settings, setSettings] = useState<ReportSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [genDay, setGenDay] = useState("");
  const [generating, setGenerating] = useState(false);
  const [autoEnabled, setAutoEnabled] = useState(true);
  const [autoTime, setAutoTime] = useState("23:55");
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [deleteMode, setDeleteMode] = useState<"upto" | "between">("upto");
  const [delFrom, setDelFrom] = useState("");
  const [delTo, setDelTo] = useState("");
  const [confirmRange, setConfirmRange] = useState(false);
  const [confirmOne, setConfirmOne] = useState<DailyReport | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    try {
      const res = await revenueService.reports();
      setReports(res.data.reports);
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
    if (!delTo) setDelTo(shiftDay(today, 30));
  }, [today, genDay, delTo]);

  const days = useMemo(() => {
    const map = new Map<string, DailyReport[]>();
    for (const r of reports) map.set(r.day, [...(map.get(r.day) || []), r]);
    return [...map.entries()].sort(([a], [b]) => b.localeCompare(a));
  }, [reports]);

  const inDeleteRange = useMemo(
    () => reports.filter((r) => r.day <= delTo && (deleteMode === "upto" || !delFrom || r.day >= delFrom)).length,
    [reports, delTo, delFrom, deleteMode],
  );

  const generate = async () => {
    setGenerating(true);
    try {
      await revenueService.generateReports(genDay || today);
      toast.success(`Reports for ${genDay || today} are ready`);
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
  const blobUrl = async (r: DailyReport) => {
    const blob = await revenueService.reportFile(r._id);
    return URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
  };

  const open = async (r: DailyReport, mode: "view" | "download" | "print") => {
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
      toast.error(getErrorMessage(err, "Couldn't open the report. Try generating that day again."));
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

  return (
    <div>
      <PageHeader title="Daily Reports" subtitle="A4 PDFs of each day's pre payments and post payments — kept until you delete them" />

      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <FileDown size={16} className="text-blue-600" /> Generate now
          </h2>
          <p className="mt-1 text-xs text-slate-500">Makes (or remakes) both PDFs for a day.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <input type="date" value={genDay} max={today} onChange={(e) => setGenDay(e.target.value)} className={inputClass} aria-label="Day" />
            <button
              type="button"
              onClick={generate}
              disabled={generating || !genDay}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
            >
              {generating ? <Loader2 size={15} className="animate-spin" /> : <FileDown size={15} />} Generate
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <CalendarClock size={16} className="text-blue-600" /> Automatic every day
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Made at this time (Nepal time) each day.
            {settings?.lastAutoDay ? ` Last made for ${settings.lastAutoDay}.` : ""}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={autoEnabled} onChange={(e) => setAutoEnabled(e.target.checked)} className="h-4 w-4 accent-blue-600" />
              On
            </label>
            <input type="time" value={autoTime} onChange={(e) => setAutoTime(e.target.value)} disabled={!autoEnabled} className={`${inputClass} disabled:opacity-50`} aria-label="Time" />
            <button
              type="button"
              onClick={saveSchedule}
              disabled={savingSchedule || !/^\d{2}:\d{2}$/.test(autoTime)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              {savingSchedule && <Loader2 size={15} className="animate-spin" />} Save
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Trash2 size={16} className="text-red-600" /> Delete from the server
          </h2>
          <div className="mt-2 inline-flex rounded-lg border border-slate-300 p-0.5 text-xs">
            {(
              [
                ["upto", "Up to a date"],
                ["between", "Between dates"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setDeleteMode(value)}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-medium ${deleteMode === value ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            {deleteMode === "between" && (
              <>
                <input type="date" value={delFrom} max={delTo} onChange={(e) => setDelFrom(e.target.value)} className={inputClass} aria-label="From" />
                to
              </>
            )}
            {deleteMode === "upto" && <span>Everything up to</span>}
            <input type="date" value={delTo} min={deleteMode === "between" ? delFrom : undefined} onChange={(e) => setDelTo(e.target.value)} className={inputClass} aria-label="To" />
            <button
              type="button"
              onClick={() => setConfirmRange(true)}
              disabled={!delTo || (deleteMode === "between" && !delFrom) || inDeleteRange === 0}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-40"
            >
              Delete {inDeleteRange || ""}
            </button>
          </div>
        </section>
      </div>

      {loading ? (
        <Loading />
      ) : days.length === 0 ? (
        <EmptyState message="No reports yet. Generate one above — or they'll appear here after the daily run." />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <ul className="divide-y divide-slate-100">
            {days.map(([day, list]) => (
              <li key={day} className="flex flex-col gap-3 px-4 py-3 lg:flex-row lg:items-center">
                <div className="w-64 shrink-0">
                  <p className="font-semibold text-slate-900">{formatDayHeading(day)}</p>
                  <p className="text-xs text-slate-400">{day === today ? "Today" : day}</p>
                </div>
                <div className="grid flex-1 grid-cols-1 gap-2 md:grid-cols-2">
                  {(["prepayment", "postpayment"] as const).map((type) => {
                    const r = list.find((x) => x.type === type);
                    if (!r) {
                      return (
                        <div key={type} className="rounded-xl border border-dashed border-slate-200 px-3 py-2 text-xs text-slate-400">
                          {TYPE_LABEL[type]}: not generated
                        </div>
                      );
                    }
                    return (
                      <div key={type} className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2">
                        <FileText size={18} className={type === "prepayment" ? "text-blue-600" : "text-violet-600"} />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-slate-900">{TYPE_LABEL[type]}</p>
                          <p className="truncate text-xs text-slate-500">
                            {r.count} {r.count === 1 ? "row" : "rows"} · {formatRs(r.total)} · {sizeLabel(r.size)} · {r.auto ? "auto" : r.generatedBy?.name || "manual"} {formatShortDate(r.generatedAt)}, {formatTime(r.generatedAt)}
                          </p>
                        </div>
                        <div className="flex shrink-0 gap-1">
                          {[
                            { mode: "view" as const, icon: Eye, label: "Open" },
                            { mode: "print" as const, icon: Printer, label: "Print" },
                            { mode: "download" as const, icon: Download, label: "Download" },
                          ].map((b) => (
                            <button
                              key={b.mode}
                              type="button"
                              onClick={() => open(r, b.mode)}
                              disabled={!!busy}
                              title={b.label}
                              aria-label={`${b.label} ${TYPE_LABEL[type]} ${day}`}
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                            >
                              {busy === `${r._id}:${b.mode}` ? <Loader2 size={14} className="animate-spin" /> : <b.icon size={14} />}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setConfirmOne(r)}
                            disabled={!!busy}
                            title="Delete"
                            aria-label={`Delete ${TYPE_LABEL[type]} ${day}`}
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-40"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ConfirmDialog
        open={confirmRange}
        onClose={() => setConfirmRange(false)}
        onConfirm={deleteRange}
        title="Delete reports"
        message={`Delete ${inDeleteRange} report${inDeleteRange === 1 ? "" : "s"} ${deleteMode === "between" ? `from ${delFrom} to ${delTo}` : `up to ${delTo}`} from the server? This can't be undone (you can generate a day again).`}
        confirmLabel="Delete"
        confirmColor="red"
        loading={busy === "range"}
      />
      <ConfirmDialog
        open={!!confirmOne}
        onClose={() => setConfirmOne(null)}
        onConfirm={deleteOne}
        title="Delete report"
        message={confirmOne ? `Delete the ${TYPE_LABEL[confirmOne.type].toLowerCase()} report for ${confirmOne.day}?` : ""}
        confirmLabel="Delete"
        confirmColor="red"
        loading={!!confirmOne && busy === `${confirmOne._id}:delete`}
      />
    </div>
  );
}
