"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, Eye, FileText, ExternalLink, Mail, QrCode, RotateCcw, Smartphone } from "lucide-react";
import { DataTable, PageHeader, type Column } from "@/components/admin/DataTable";
import { DayBlock, groupByDay, type DayStat } from "@/components/admin/DayBlocks";
import { Modal } from "@/components/admin/Modal";
import { CompactSearch, Dropdown, FilterPills, Toolbar, ToolbarSpacer, ViewToggle } from "@/components/admin/Toolbar";
import { ActionButton, EmptyState, Loading, StatusBadge } from "@/components/admin/UI";
import { DirectRefundDialog } from "@/components/admin/parent-requests/RequestDialogs";
import { TeacherDetailsModal } from "@/components/admin/teachers/TeacherDetailsModal";
import { useToast } from "@/hooks/useToast";
import { getErrorMessage } from "@/lib/errors";
import { getImageUrl } from "@/lib/image";
import { formatRs, formatRsCompact } from "@/lib/money";
import { formatShortDate, formatTime, useToday } from "@/lib/nepalTime";
import { matchesSearch } from "@/lib/search";
import { useRealtimeRefresh } from "@/lib/socket";
import { parentService, type ParentProfile } from "@/services/parentService";
import {
  revenueService,
  type AwaitingBooking,
  type PrepaymentEntry,
  type PrepaymentStatus,
} from "@/services/revenueService";

type Row =
  | ({ rowKind: "payment" } & PrepaymentEntry)
  | ({ rowKind: "awaiting" } & AwaitingBooking & { at: string });

type StatusFilter = "all" | PrepaymentStatus | "awaiting";
type KindFilter = "" | "prepaid" | "qr";

const STATUS_LABEL: Record<PrepaymentStatus | "awaiting", string> = {
  paid: "Paid",
  refund_requested: "Refund requested",
  refunded: "Refunded",
  awaiting: "Awaiting review",
};
const STATUS_COLOR: Record<PrepaymentStatus | "awaiting", string> = {
  paid: "settled",
  refund_requested: "refund_requested",
  refunded: "refunded",
  awaiting: "awaiting_review",
};

const statusOf = (r: Row): PrepaymentStatus | "awaiting" => (r.rowKind === "awaiting" ? "awaiting" : r.status);
const amountOf = (r: Row) => (r.rowKind === "awaiting" ? Number(r.paymentSlip?.paymentAmount) || 0 : r.amount);
const tuitionName = (r: Row) => (r.rowKind === "awaiting" ? r.name : r.tuitionSnapshot?.name || r.tuitionRequest?.name);
const tuitionPlace = (r: Row) => (r.rowKind === "awaiting" ? r.location : r.tuitionSnapshot?.location || r.tuitionRequest?.location);
const teacherName = (r: Row) => (r.rowKind === "awaiting" ? r.teacher?.name : r.teacherSnapshot?.name);
const teacherPhone = (r: Row) => (r.rowKind === "awaiting" ? r.teacher?.phoneNumber : r.teacherSnapshot?.phoneNumber);
const MEDIUM: Record<string, string> = { esewa: "eSewa", manual: "Manual", coupon: "Coupon (free)", qr: "QR" };

const VIEW_KEY = "admin.prepayments.grouped";

function Info({ label, value }: { label: string; value?: React.ReactNode }) {
  if (value === undefined || value === null || value === "") return null;
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">{label}</p>
      <div className="mt-0.5 break-words text-sm text-slate-900">{value}</div>
    </div>
  );
}

/**
 * Pre payments: tuitions a teacher paid for up front — in the app (eSewa /
 * manual slip) or by QR — read from the revenue ledger, so a payment stays
 * listed (as Paid or Refunded) whatever later happens to its request.
 * Bookings paid but still awaiting review are listed too.
 */
export default function PaymentsPage() {
  const toast = useToast();
  const today = useToday();
  const [entries, setEntries] = useState<PrepaymentEntry[]>([]);
  const [awaiting, setAwaiting] = useState<AwaitingBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<StatusFilter>("all");
  const [kind, setKind] = useState<KindFilter>("");
  const [day, setDay] = useState("");
  const [search, setSearch] = useState("");
  const [grouped, setGrouped] = useState(true);
  const [selected, setSelected] = useState<Row | null>(null);
  const [teacherUserId, setTeacherUserId] = useState<string | null>(null);
  const [refundFor, setRefundFor] = useState<ParentProfile | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(VIEW_KEY);
      if (saved !== null) setGrouped(saved === "1");
    } catch {
      /* storage unavailable */
    }
  }, []);
  const changeView = (value: boolean) => {
    setGrouped(value);
    try {
      localStorage.setItem(VIEW_KEY, value ? "1" : "0");
    } catch {
      /* storage unavailable */
    }
  };

  const fetchAll = useCallback(async () => {
    try {
      const res = await revenueService.prepayments();
      setEntries(res.data.entries);
      setAwaiting(res.data.awaiting);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load pre payments"));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);
  useRealtimeRefresh(
    fetchAll,
    ["revenue:updated", "request:fulfilled", "request:available", "request:under-review", "parent-request:status-updated", "parent-request:deleted"],
    400,
  );

  const rows: Row[] = useMemo(
    () => [
      ...awaiting.map((a) => ({ ...a, rowKind: "awaiting" as const, at: a.paymentSlip?.paidAt || "" })),
      ...entries.map((e) => ({ ...e, rowKind: "payment" as const })),
    ],
    [entries, awaiting],
  );

  const inDay = useMemo(() => (day ? rows.filter((r) => (r.rowKind === "awaiting" ? r.dayKey : r.dayKey) === day) : rows), [rows, day]);

  const counts = useMemo(() => {
    const c: Record<StatusFilter, number> = { all: 0, paid: 0, refund_requested: 0, refunded: 0, awaiting: 0 };
    for (const r of inDay) {
      if (kind && (r.rowKind === "awaiting" ? "prepaid" : r.kind) !== kind) continue;
      c.all += 1;
      c[statusOf(r)] += 1;
    }
    return c;
  }, [inDay, kind]);

  const shown = useMemo(
    () =>
      inDay
        .filter((r) => status === "all" || statusOf(r) === status)
        .filter((r) => !kind || (r.rowKind === "awaiting" ? "prepaid" : r.kind) === kind)
        .filter((r) =>
          matchesSearch(search, [
            tuitionName(r),
            tuitionPlace(r),
            teacherName(r),
            teacherPhone(r),
            STATUS_LABEL[statusOf(r)],
            r.rowKind === "payment" ? [r.paymentRef, r.medium, r.coupon?.code, r.tuitionSnapshot?.phone, r.tuitionSnapshot?.parentName, r.kind === "qr" ? "qr" : "app"] : [r.paymentSlip?.paymentRef, r.parent?.name],
            amountOf(r),
          ]),
        )
        .sort((a, b) => new Date(b.at || 0).getTime() - new Date(a.at || 0).getTime()),
    [inDay, status, kind, search],
  );

  // Totals for the chosen day (or everything)
  const totals = useMemo(() => {
    const pays = inDay.filter((r): r is Extract<Row, { rowKind: "payment" }> => r.rowKind === "payment");
    const collected = pays.reduce((s, r) => s + r.amount, 0);
    const refunded = pays.filter((r) => r.refundedAt).reduce((s, r) => s + (r.refund ? Math.abs(r.refund.amount) : r.amount), 0);
    return {
      collected,
      refunded,
      net: collected - refunded,
      app: pays.filter((r) => r.kind === "prepaid").reduce((s, r) => s + r.amount, 0),
      qr: pays.filter((r) => r.kind === "qr").reduce((s, r) => s + r.amount, 0),
      count: pays.length,
      refundedCount: pays.filter((r) => r.refundedAt).length,
      awaiting: inDay.length - pays.length,
    };
  }, [inDay]);

  const dayStats = (items: Row[]): DayStat[] => {
    const pays = items.filter((r): r is Extract<Row, { rowKind: "payment" }> => r.rowKind === "payment");
    const collected = pays.reduce((s, r) => s + r.amount, 0);
    const refunded = pays.filter((r) => r.refundedAt).reduce((s, r) => s + r.amount, 0);
    const qr = pays.filter((r) => r.kind === "qr").length;
    const waiting = items.length - pays.length;
    return [
      { label: "Collected", value: formatRsCompact(collected), tone: "emerald" },
      ...(refunded ? [{ label: "Refunded", value: formatRsCompact(refunded), tone: "red" as const }] : []),
      ...(qr ? [{ label: "QR", value: String(qr), tone: "teal" as const }] : []),
      ...(waiting ? [{ label: "Awaiting review", value: String(waiting), tone: "amber" as const }] : []),
    ];
  };

  const blocks = useMemo(() => (grouped ? groupByDay(shown, (r) => r.at || null) : null), [grouped, shown]);

  const columns: Column<Row>[] = useMemo(
    () => [
      {
        key: "tuition",
        header: "Tuition",
        render: (r) => (
          <span className="block max-w-56 truncate" title={[tuitionName(r), tuitionPlace(r)].filter(Boolean).join(" — ")}>
            <span className="font-medium text-slate-900">{tuitionName(r) || "—"}</span>
            <span className="text-slate-400"> · {(tuitionPlace(r) || "—").split(",")[0]}</span>
          </span>
        ),
      },
      {
        key: "teacher",
        header: "Teacher",
        render: (r) => <span className="block max-w-44 truncate text-slate-800">{teacherName(r) || "—"}</span>,
      },
      { key: "phone", header: "Phone", render: (r) => <span className="text-slate-500">{teacherPhone(r) || "—"}</span> },
      {
        key: "type",
        header: "Type",
        render: (r) =>
          r.rowKind === "payment" && r.kind === "qr" ? <StatusBadge status="qr" label="QR" /> : <StatusBadge status="prepaid" label="App" />,
      },
      {
        key: "amount",
        header: "Amount",
        render: (r) => <span className="font-semibold tabular-nums text-slate-900">{formatRs(amountOf(r))}</span>,
      },
      {
        key: "medium",
        header: "Medium",
        render: (r) => {
          const m = r.rowKind === "payment" ? r.medium : r.paymentSlip?.medium;
          return <span className="text-slate-500">{m ? MEDIUM[m] || m : "—"}</span>;
        },
      },
      {
        key: "time",
        header: grouped ? "Time" : "Date",
        render: (r) => (
          <span className="text-xs text-slate-500">{r.at ? `${grouped ? "" : `${formatShortDate(r.at)}, `}${formatTime(r.at)}` : "—"}</span>
        ),
      },
      {
        key: "status",
        header: "Status",
        render: (r) => <StatusBadge status={STATUS_COLOR[statusOf(r)]} label={STATUS_LABEL[statusOf(r)]} />,
      },
      {
        key: "actions",
        header: "",
        className: "text-right",
        render: (r) => (
          <span onClick={(e) => e.stopPropagation()}>
            <ActionButton icon={Eye} label="View" onClick={() => setSelected(r)} color="blue" />
          </span>
        ),
      },
    ],
    [grouped],
  );

  const openRefund = async (requestId: string) => {
    try {
      const res = await parentService.getRequestDetail(requestId);
      setSelected(null);
      setRefundFor(res.data);
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't open the request"));
    }
  };

  const resendInvoice = async (requestId: string) => {
    setBusy(true);
    try {
      await parentService.resendInvoice(requestId);
      toast.success("Invoice email resent to teacher and parent");
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to resend invoice"));
    } finally {
      setBusy(false);
    }
  };

  const sel = selected;
  const pay = sel?.rowKind === "payment" ? sel : null;

  return (
    <div>
      <PageHeader
        title="Pre Payments"
        subtitle="Tuitions teachers paid for up front — in the app or by QR"
        action={
          <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-600">
            <CalendarDays size={15} />
            <span className="hidden sm:inline">{day ? "Payment day" : "All days"}</span>
            <input type="date" value={day} max={today} onChange={(e) => setDay(e.target.value)} aria-label="Payment day" className="bg-transparent focus:outline-none" />
            {day && (
              <button type="button" onClick={() => setDay("")} className="cursor-pointer text-xs font-medium text-blue-600 hover:underline">
                Clear
              </button>
            )}
          </label>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: day ? "Collected that day" : "Collected (all time)", value: formatRs(totals.collected), sub: `App ${formatRs(totals.app)} · QR ${formatRs(totals.qr)}`, cls: "text-emerald-700" },
          { label: "Refunded", value: formatRs(totals.refunded), sub: `${totals.refundedCount} refund${totals.refundedCount === 1 ? "" : "s"} deducted`, cls: "text-red-700" },
          { label: "Net revenue", value: formatRs(totals.net), sub: `${totals.count} payment${totals.count === 1 ? "" : "s"}`, cls: "text-slate-900" },
          { label: "Awaiting review", value: String(totals.awaiting), sub: "Paid, not accepted yet", cls: "text-orange-700" },
        ].map((t) => (
          <div key={t.label} className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{t.label}</p>
            <p className={`mt-1 text-2xl font-bold tabular-nums ${t.cls}`}>{t.value}</p>
            <p className="mt-0.5 text-xs text-slate-500">{t.sub}</p>
          </div>
        ))}
      </div>

      <Toolbar>
        <FilterPills
          label="Payment status"
          value={status}
          onChange={setStatus}
          options={[
            { value: "all", label: "All", count: counts.all },
            { value: "paid", label: "Paid", count: counts.paid },
            { value: "refund_requested", label: "Refund requested", count: counts.refund_requested, alert: true },
            { value: "refunded", label: "Refunded", count: counts.refunded },
            { value: "awaiting", label: "Awaiting review", count: counts.awaiting, alert: true },
          ]}
        />
        <Dropdown
          label={kind === "qr" ? "QR only" : kind === "prepaid" ? "App only" : "App & QR"}
          icon={kind === "qr" ? QrCode : Smartphone}
          options={[
            { value: "" as const, label: "App & QR" },
            { value: "prepaid" as const, label: "App only" },
            { value: "qr" as const, label: "QR only" },
          ]}
          value={kind}
          onChange={(v) => setKind(v as KindFilter)}
          active={!!kind}
        />
        <ToolbarSpacer />
        <ViewToggle grouped={grouped} onChange={changeView} />
        <CompactSearch value={search} onChange={setSearch} placeholder="Search tuition, teacher, ref…" />
      </Toolbar>

      {loading ? (
        <Loading />
      ) : shown.length === 0 ? (
        <EmptyState message={search.trim() ? `No pre payments match "${search.trim()}"` : "No pre payments here"} />
      ) : blocks ? (
        <div className="space-y-4">
          {blocks.map((block) => (
            <DayBlock
              key={block.key || "undated"}
              day={block.key}
              today={today}
              count={block.items.length}
              countLabel={["payment", "payments"]}
              stats={dayStats(block.items)}
            >
              <DataTable compact columns={columns} data={block.items} onRowClick={setSelected} minWidth={940} />
            </DayBlock>
          ))}
        </div>
      ) : (
        <DataTable compact columns={columns} data={shown} onRowClick={setSelected} minWidth={1000} />
      )}

      <Modal open={!!sel} onClose={() => setSelected(null)} title={sel?.rowKind === "awaiting" ? "Booking awaiting review" : "Pre payment"} size="lg">
        {sel && (
          <div className="space-y-5 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={STATUS_COLOR[statusOf(sel)]} label={STATUS_LABEL[statusOf(sel)]} />
              {pay?.kind === "qr" ? <StatusBadge status="qr" label="QR" /> : <StatusBadge status="prepaid" label="App" />}
              {sel.at && <span className="text-xs text-slate-400">Paid {formatShortDate(sel.at)}, {formatTime(sel.at)}</span>}
            </div>

            <div className="grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-3">
              <Info label="Amount" value={<span className="font-semibold">{formatRs(amountOf(sel))}</span>} />
              {pay && <Info label="Fee" value={pay.feePercent ? `${pay.feePercent}% of ${formatRs(pay.grossAmount)}` : undefined} />}
              <Info label="Medium" value={(() => { const m = pay ? pay.medium : sel.rowKind === "awaiting" ? sel.paymentSlip?.medium : null; return m ? MEDIUM[m] || m : undefined; })()} />
              <Info label="Reference" value={pay ? pay.paymentRef : sel.rowKind === "awaiting" ? sel.paymentSlip?.paymentRef : undefined} />
              {pay?.coupon?.code && <Info label="Coupon" value={`${pay.coupon.code} (${pay.coupon.type} ${pay.coupon.value})`} />}
              {pay?.note && <Info label="Note" value={pay.note} />}
              {pay?.createdBy?.name && pay.kind === "qr" && <Info label="Recorded by" value={pay.createdBy.name} />}
            </div>

            {pay?.refundedAt && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4">
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                  <Info label="Refunded" value={formatRs(pay.refund ? Math.abs(pay.refund.amount) : pay.amount)} />
                  <Info label="On" value={`${formatShortDate(pay.refundedAt)}, ${formatTime(pay.refundedAt)}`} />
                  <Info label="By" value={pay.refundedBy?.name} />
                </div>
                {pay.refundReason && <p className="mt-2 text-red-800">Reason: {pay.refundReason}</p>}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-blue-600">Tuition</p>
                <Info label="Name" value={tuitionName(sel)} />
                <div className="mt-2" />
                <Info label="Location" value={tuitionPlace(sel)} />
                {pay?.tuitionSnapshot?.phone && (
                  <>
                    <div className="mt-2" />
                    <Info label="Parent phone" value={pay.tuitionSnapshot.phone} />
                  </>
                )}
                {pay && !pay.tuitionRequest && <p className="mt-2 text-xs text-slate-500">The request has since been deleted.</p>}
                {pay && pay.tuitionRequest && !pay.stillAssigned && !pay.refundedAt && (
                  <p className="mt-2 text-xs text-slate-500">The teacher no longer holds this request; the payment still counts.</p>
                )}
              </div>
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-blue-600">Teacher</p>
                <Info label="Name" value={teacherName(sel)} />
                <div className="mt-2" />
                <Info label="Phone" value={teacherPhone(sel)} />
                {(pay?.teacher || (sel.rowKind === "awaiting" && sel.teacher?._id)) && (
                  <button
                    type="button"
                    onClick={() => setTeacherUserId(pay?.teacher || (sel.rowKind === "awaiting" ? sel.teacher?._id || null : null))}
                    className="mt-2 cursor-pointer text-sm font-medium text-blue-600 hover:underline"
                  >
                    View teacher&apos;s profile &amp; history
                  </button>
                )}
              </div>
            </div>

            {pay?.proof?.url && (
              <a href={getImageUrl(pay.proof.url)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline">
                <FileText size={14} /> View payment screenshot <ExternalLink size={12} />
              </a>
            )}

            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4">
              {sel.rowKind === "awaiting" ? (
                <Link href="/admin/parent-requests" className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700">
                  Review in Parent Requests
                </Link>
              ) : (
                <>
                  {pay?.kind === "prepaid" && pay.stillAssigned && pay.requestId && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => resendInvoice(pay.requestId!)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                    >
                      <Mail size={15} /> Resend invoice
                    </button>
                  )}
                  {pay && pay.stillAssigned && pay.status === "paid" && pay.requestId && (
                    <button
                      type="button"
                      onClick={() => openRefund(pay.requestId!)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
                    >
                      <RotateCcw size={15} /> Refund
                    </button>
                  )}
                  {pay?.status === "refund_requested" && (
                    <Link href="/admin/refunds" className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700">
                      Decide in Refunds
                    </Link>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </Modal>

      <TeacherDetailsModal userId={teacherUserId} onClose={() => setTeacherUserId(null)} />
      <DirectRefundDialog
        request={refundFor}
        busy={busy}
        onClose={() => setRefundFor(null)}
        onConfirm={async (reason) => {
          if (!refundFor) return;
          setBusy(true);
          try {
            await parentService.refund(refundFor._id, reason);
            toast.success("Refunded. The fee was deducted from revenue and the request is vacant again.");
            setRefundFor(null);
            fetchAll();
          } catch (err) {
            toast.error(getErrorMessage(err, "Failed to refund"));
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}
