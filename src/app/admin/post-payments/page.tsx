"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpDown,
  CalendarRange,
  Filter,
  Plus,
  ListChecks,
  Sparkles,
  Store,
} from "lucide-react";
import { DataTable, PageHeader, type Column } from "@/components/admin/DataTable";
import { CompactSearch, Dropdown, Toolbar, ToolbarSpacer, ViewToggle } from "@/components/admin/Toolbar";
import { BsDateInput } from "@/components/admin/BsDateInput";
import { DayBlock, groupByDay } from "@/components/admin/DayBlocks";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { EmptyState, Loading, StatusBadge, TeacherAvatar } from "@/components/admin/UI";
import { AgreementViewer } from "@/components/admin/post-payments/AgreementViewer";
import { DeleteDialog, RejectDialog } from "@/components/admin/post-payments/DecisionDialogs";
import { PostPayFormModal } from "@/components/admin/post-payments/PostPayFormModal";
import {
  PostPaymentDetailModal,
  type PostPaymentAction,
} from "@/components/admin/post-payments/PostPaymentDetailModal";
import { RequestQuickView } from "@/components/admin/post-payments/RequestQuickView";
import { StatusGroupModal, type GroupStatus } from "@/components/admin/post-payments/StatusGroupModal";
import { TeacherHistoryModal } from "@/components/admin/post-payments/TeacherHistoryModal";
import { UnsettledWarning } from "@/components/admin/post-payments/UnsettledWarning";
import {
  ReturnDaysBadge,
  liveDaysLeft,
} from "@/components/admin/post-payments/bits";
import { useToast } from "@/hooks/useToast";
import { getErrorMessage } from "@/lib/errors";
import { getImageUrl } from "@/lib/image";
import { formatRs } from "@/lib/money";
import { shiftDay, useToday } from "@/lib/nepalTime";
import {
  QUERY_SUGGESTIONS,
  matchesPostPaymentFilters,
  matchesPostPaymentText,
  parsePostPaymentQuery,
} from "@/lib/postPaymentQuery";
import { useRealtimeRefresh } from "@/lib/socket";
import {
  postPaymentService,
  unsettledFromError,
  type PostPayment,
  type UnsettledInfo,
} from "@/services/postPaymentService";
import type { PostPaymentSource } from "@/lib/enums";

// ── Filters ────────────────────────────────────────────────────────────────

const RANGES = [
  { value: "all", label: "All time" },
  { value: "today", label: "Today" },
  { value: "2d", label: "Last 2 days" },
  { value: "7d", label: "Last 7 days" },
  { value: "10d", label: "Last 10 days" },
  { value: "custom", label: "Custom" },
] as const;
type Range = (typeof RANGES)[number]["value"];

const STATUS_TABS = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "overdue", label: "Overdue" },
  { value: "converted", label: "Converted" },
  { value: "rejected", label: "Rejected" },
  { value: "blacklisted", label: "Blacklisted" },
  { value: "draft", label: "Drafts" },
] as const;
type StatusTab = (typeof STATUS_TABS)[number]["value"];

const SORTS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "overdue", label: "Most overdue" },
  { value: "due", label: "Due soonest" },
  { value: "returnAsc", label: "Return days: short → long" },
  { value: "returnDesc", label: "Return days: long → short" },
  { value: "commissionDesc", label: "Commission %: high → low" },
  { value: "commissionAsc", label: "Commission %: low → high" },
  { value: "amountDesc", label: "Amount: high → low" },
  { value: "owedDesc", label: "Still owed: high → low" },
  { value: "teacher", label: "Teacher A → Z" },
] as const;
type SortKey = (typeof SORTS)[number]["value"];

const DATE_FIELD = "rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-700";

const time = (iso: string) => new Date(iso).getTime();
const teacherName = (pp: PostPayment) => pp.teacherProfile?.name || pp.teacher.name || pp.teacherSnapshot?.name || "";
// Settled records sort after unsettled ones on the countdown sorts.
const countdown = (pp: PostPayment, today: string) => liveDaysLeft(pp, today) ?? Number.POSITIVE_INFINITY;

const comparators: Record<SortKey, (today: string) => (a: PostPayment, b: PostPayment) => number> = {
  newest: () => (a, b) => time(b.recordedAt) - time(a.recordedAt),
  oldest: () => (a, b) => time(a.recordedAt) - time(b.recordedAt),
  overdue: (t) => (a, b) => countdown(a, t) - countdown(b, t),
  due: (t) => (a, b) => {
    const da = countdown(a, t);
    const db = countdown(b, t);
    // Not-yet-due first (soonest), then overdue, then settled
    const rank = (d: number) => (d === Number.POSITIVE_INFINITY ? 2 : d < 0 ? 1 : 0);
    return rank(da) - rank(db) || (rank(da) === 1 ? db - da : da - db);
  },
  returnAsc: () => (a, b) => a.returnDays - b.returnDays,
  returnDesc: () => (a, b) => b.returnDays - a.returnDays,
  commissionDesc: () => (a, b) => b.commissionPercent - a.commissionPercent,
  commissionAsc: () => (a, b) => a.commissionPercent - b.commissionPercent,
  amountDesc: () => (a, b) => b.commissionAmount - a.commissionAmount,
  owedDesc: () => (a, b) => (b.outstanding || 0) - (a.outstanding || 0),
  teacher: () => (a, b) => teacherName(a).localeCompare(teacherName(b), "en", { sensitivity: "base" }),
};

interface Summary {
  total: number;
  pending: number;
  converted: number;
  rejected: number;
  blacklisted: number;
  drafts: number;
  overdue: number;
  pendingRevenue: number;
  successfulRevenue: number;
  partialCollected: number;
  collectedRevenue: number;
  badDebt: number;
  deducted: number;
}

/** Same rules as the backend's summary (src/utils/postPaymentLedger.js), over the shown range. */
function summarize(list: PostPayment[], today: string): Summary {
  const s: Summary = {
    total: 0, pending: 0, converted: 0, rejected: 0, blacklisted: 0, drafts: 0, overdue: 0,
    pendingRevenue: 0, successfulRevenue: 0, partialCollected: 0, collectedRevenue: 0, badDebt: 0, deducted: 0,
  };
  for (const pp of list) {
    if (pp.status === "draft") {
      s.drafts++;
      continue;
    }
    s.total++;
    s[pp.status]++;
    s.pendingRevenue += pp.pending;
    s.badDebt += pp.badDebt;
    s.deducted += pp.deducted;
    s.collectedRevenue += pp.collected;
    if (pp.status === "converted") s.successfulRevenue += pp.collected;
    else s.partialCollected += pp.collected;
    if (pp.status === "pending" && (liveDaysLeft(pp, today) ?? 0) < 0) s.overdue++;
  }
  return s;
}

// ── Stats ──────────────────────────────────────────────────────────────────

/** The period's money and decisions in one line; each part opens its list. */
function SummaryStrip({ s, onOpen }: { s: Summary; onOpen: (group: GroupStatus) => void }) {
  const parts: { label: string; value: string; note: string; tone: string; group: GroupStatus }[] = [
    { label: "Collected", value: formatRs(s.collectedRevenue), note: `${s.converted} converted`, tone: "text-emerald-700", group: "converted" },
    { label: "Pending", value: formatRs(s.pendingRevenue), note: s.overdue ? `${s.pending} pending, ${s.overdue} overdue` : `${s.pending} pending`, tone: "text-amber-700", group: "pending" },
    { label: "Bad debt", value: formatRs(s.badDebt), note: `${s.blacklisted} blacklisted`, tone: "text-red-700", group: "blacklisted" },
    { label: "Deducted", value: formatRs(s.deducted), note: `${s.rejected} rejected`, tone: "text-slate-700", group: "rejected" },
  ];
  return (
    <div className="mb-3 grid grid-cols-2 divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white lg:grid-cols-4 lg:divide-x">
      {parts.map((p) => (
        <button key={p.label} type="button" onClick={() => onOpen(p.group)} className="flex cursor-pointer items-baseline gap-2 px-4 py-2.5 text-left hover:bg-slate-50">
          <span className="text-sm text-slate-600">{p.label}</span>
          <span className={`text-base font-semibold tabular-nums ${p.tone}`}>{p.value}</span>
          <span className="ml-auto hidden truncate text-xs text-slate-500 sm:block">{p.note}</span>
        </button>
      ))}
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────

export default function PostPaymentsPage() {
  const toast = useToast();
  const today = useToday();
  const [records, setRecords] = useState<PostPayment[]>([]);
  const [loading, setLoading] = useState(true);

  const [range, setRange] = useState<Range>("all");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [statusTab, setStatusTab] = useState<StatusTab>("all");
  const [source, setSource] = useState<PostPaymentSource | "">("");
  const [sort, setSort] = useState<SortKey>("newest");
  const [grouped, setGrouped] = useState(true);
  const [search, setSearch] = useState("");

  const [detail, setDetail] = useState<PostPayment | null>(null);
  const [editing, setEditing] = useState<PostPayment | null>(null);
  const [teacherUserId, setTeacherUserId] = useState<string | null>(null);
  const [requestId, setRequestId] = useState<string | null>(null);
  const [agreementOf, setAgreementOf] = useState<PostPayment | null>(null);
  const [group, setGroup] = useState<GroupStatus | null>(null);
  const [confirm, setConfirm] = useState<{ pp: PostPayment; action: "convert" | "blacklist" | "pending" } | null>(null);
  const [rejecting, setRejecting] = useState<PostPayment | null>(null);
  const [deleting, setDeleting] = useState<PostPayment | null>(null);
  const [activation, setActivation] = useState<{ pp: PostPayment; info: UnsettledInfo } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    try {
      const data = await postPaymentService.list();
      setRecords(data.records);
      // Keep an open detail view in step with the refreshed record
      setDetail((current) => (current ? data.records.find((r) => r._id === current._id) || null : null));
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load post payments"));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);
  useRealtimeRefresh(
    fetchAll,
    ["post-payment:created", "post-payment:updated", "post-payment:deleted", "parent-request:deleted"],
    300,
  );

  // ── Derived lists ────────────────────────────────────────────────────────
  const [from, to] = useMemo((): [string, string] => {
    switch (range) {
      case "today":
        return [today, today];
      case "2d":
        return [shiftDay(today, 1), today];
      case "7d":
        return [shiftDay(today, 6), today];
      case "10d":
        return [shiftDay(today, 9), today];
      case "custom":
        return [customFrom, customTo];
      default:
        return ["", ""];
    }
  }, [range, today, customFrom, customTo]);

  const inRange = useMemo(
    () => records.filter((pp) => (!from || pp.dayKey >= from) && (!to || pp.dayKey <= to)),
    [records, from, to],
  );
  const summary = useMemo(() => summarize(inRange, today), [inRange, today]);
  const query = useMemo(() => parsePostPaymentQuery(search), [search]);
  // Quick filters are the suggested query fragments present in the search text
  const activeQuickFilters = useMemo(
    () => QUERY_SUGGESTIONS.map((q) => q.query).filter((q) => search.toLowerCase().split(/\s+/).includes(q)),
    [search],
  );
  const extraFilterCount = Math.max(query.filters.length - activeQuickFilters.length, 0);
  const toggleQuickFilter = useCallback((fragment: string) => {
    setSearch((current) => {
      const words = current.split(/\s+/).filter(Boolean);
      const has = words.some((w) => w.toLowerCase() === fragment);
      return (has ? words.filter((w) => w.toLowerCase() !== fragment) : [...words, fragment]).join(" ");
    });
  }, []);

  const tabCounts = useMemo(() => {
    const counts: Record<StatusTab, number> = { all: 0, pending: 0, overdue: 0, converted: 0, rejected: 0, blacklisted: 0, draft: 0 };
    for (const pp of inRange) {
      if (pp.status !== "draft") counts.all++;
      counts[pp.status]++;
      if ((liveDaysLeft(pp, today) ?? 0) < 0 && pp.status === "pending") counts.overdue++;
    }
    return counts;
  }, [inRange, today]);

  const shown = useMemo(() => {
    const list = inRange.filter((pp) => {
      if (statusTab === "all" && pp.status === "draft") return false;
      if (statusTab === "overdue" && !(pp.status === "pending" && (liveDaysLeft(pp, today) ?? 0) < 0)) return false;
      if (statusTab !== "all" && statusTab !== "overdue" && pp.status !== statusTab) return false;
      if (source && pp.source !== source) return false;
      return (
        matchesPostPaymentFilters(pp, query.filters, liveDaysLeft(pp, today)) &&
        matchesPostPaymentText(pp, query.text)
      );
    });
    return list.sort(comparators[sort](today));
  }, [inRange, statusTab, source, query, sort, today]);

  const blocks = useMemo(
    () => (grouped ? groupByDay(shown, (pp) => pp.recordedAt, sort === "oldest") : null),
    [grouped, shown, sort],
  );

  // ── Actions ──────────────────────────────────────────────────────────────
  const afterChange = useCallback(
    (updated?: PostPayment) => {
      if (updated) setRecords((list) => list.map((r) => (r._id === updated._id ? updated : r)));
      if (updated) setDetail((d) => (d && d._id === updated._id ? updated : d));
      fetchAll();
    },
    [fetchAll],
  );

  const activate = useCallback(
    async (pp: PostPayment, acknowledge: boolean) => {
      setBusy(pp._id);
      try {
        const res = await postPaymentService.activate(pp._id, acknowledge);
        toast.success("Access granted. The request is now fulfilled.");
        setActivation(null);
        afterChange(res.data);
      } catch (err) {
        const info = unsettledFromError(err);
        if (info) setActivation({ pp, info });
        else toast.error(getErrorMessage(err, "Couldn't grant access"));
      } finally {
        setBusy(null);
      }
    },
    [afterChange, toast],
  );

  const onAction = useCallback(
    (action: PostPaymentAction, pp: PostPayment) => {
      switch (action) {
        case "edit":
          setEditing(pp);
          break;
        case "reject":
          setRejecting(pp);
          break;
        case "delete":
          setDeleting(pp);
          break;
        case "activate":
          void activate(pp, false);
          break;
        default:
          setConfirm({ pp, action });
      }
    },
    [activate],
  );

  const decide = useCallback(
    async (pp: PostPayment, status: "converted" | "rejected" | "blacklisted" | "pending", reason?: string, reopenRequest?: boolean) => {
      setBusy(pp._id);
      try {
        const res = await postPaymentService.decide(pp._id, status, { reason, reopenRequest });
        toast.success(res.message || "Updated");
        setConfirm(null);
        setRejecting(null);
        afterChange(res.data);
      } catch (err) {
        toast.error(getErrorMessage(err, "Couldn't update the post payment"));
        fetchAll();
      } finally {
        setBusy(null);
      }
    },
    [afterChange, fetchAll, toast],
  );

  const remove = useCallback(
    async (pp: PostPayment, reason: string, reopenRequest: boolean) => {
      setBusy(pp._id);
      try {
        const res = await postPaymentService.remove(pp._id, { reason: reason || undefined, reopenRequest });
        toast.success(res.message || "Post payment deleted");
        setDeleting(null);
        setDetail(null);
        setRecords((list) => list.filter((r) => r._id !== pp._id));
        fetchAll();
      } catch (err) {
        toast.error(getErrorMessage(err, "Couldn't delete the post payment"));
      } finally {
        setBusy(null);
      }
    },
    [fetchAll, toast],
  );

  const confirmCopy = confirm && {
    convert: {
      title: "Mark as converted",
      message: `${teacherName(confirm.pp)} has paid. ${formatRs(Math.max(confirm.pp.commissionAmount, confirm.pp.partialPaidAmount))} counts as successful revenue${confirm.pp.pending ? ` (${formatRs(confirm.pp.pending)} moves out of pending)` : ""}.`,
      label: "Mark converted",
      color: "emerald" as const,
      status: "converted" as const,
    },
    blacklist: {
      title: "Blacklist this post payment",
      message: `${formatRs(confirm.pp.outstanding)} unpaid by ${teacherName(confirm.pp)} moves to bad debt. They'll be flagged if they're given another post payment.`,
      label: "Blacklist",
      color: "red" as const,
      status: "blacklisted" as const,
    },
    pending: {
      title: "Move back to pending",
      message: "This undoes the decision: the amounts count as pending again and the countdown resumes.",
      label: "Move to pending",
      color: "blue" as const,
      status: "pending" as const,
    },
  }[confirm.action];

  // ── Table ────────────────────────────────────────────────────────────────
  // The essentials only; everything else, and every action, is in the detail view (row click).
  const columns: Column<PostPayment>[] = useMemo(
    () => [
      {
        key: "teacher",
        header: "Teacher",
        render: (pp) => (
          <span className="flex max-w-60 items-center gap-2.5" title={teacherName(pp)}>
            <TeacherAvatar name={teacherName(pp)} src={getImageUrl(pp.teacherProfile?.profilePicture)} size={28} />
            <span className="truncate font-medium text-slate-900">{teacherName(pp)}</span>
          </span>
        ),
      },
      {
        key: "address",
        header: "Address",
        render: (pp) => {
          const place = (pp.tuitionRequest || pp.tuitionSnapshot)?.location;
          return (
            <span className="block max-w-64 truncate text-slate-700" title={place || undefined}>
              {place?.split(",").slice(0, 2).join(",") || "—"}
            </span>
          );
        },
      },
      {
        key: "commission",
        header: "Commission",
        render: (pp) => (
          <span>
            <span className="font-semibold text-slate-900">{pp.commissionPercent}%</span>
            <span className="text-slate-500"> · {formatRs(pp.commissionAmount)}</span>
          </span>
        ),
      },
      { key: "return", header: "Return", render: (pp) => <ReturnDaysBadge pp={pp} today={today} compact /> },
      {
        key: "status",
        header: "Status",
        render: (pp) => (
          <span title={pp.status === "rejected" && pp.rejectionReason ? `Reason: ${pp.rejectionReason}` : undefined}>
            <StatusBadge status={pp.status} kind="postPaymentStatus" />
          </span>
        ),
      },
    ],
    [today],
  );

  const filtersActive = statusTab !== "all" || !!source || !!search.trim();

  return (
    <div>
      <PageHeader
        title="Post Payments"
        subtitle="Tuitions given now and paid later — tracked until the commission arrives"
        center={<ViewToggle grouped={grouped} onChange={setGrouped} />}
        action={
          <Link
            href="/admin/parent-requests"
            title="New post-pay: choose a vacant request"
            aria-label="New post-pay: choose a vacant request"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-white hover:bg-blue-700"
          >
            <Plus size={19} />
          </Link>
        }
      />

      <SummaryStrip s={summary} onOpen={setGroup} />

      {/* Filters: one row of dropdowns, search at the right */}
      <Toolbar>
        <Dropdown
          label={RANGES.find((r) => r.value === range)?.label || "All time"}
          icon={CalendarRange}
          options={RANGES}
          value={range}
          onChange={(value) => {
            setRange(value);
            if (value === "custom" && !customFrom) {
              setCustomFrom(shiftDay(today, 29));
              setCustomTo(today);
            }
          }}
          active={range !== "all"}
        />
        {range === "custom" && (
          <span className="flex items-center gap-1.5 text-sm text-slate-500">
            <span><BsDateInput aria-label="From" value={customFrom} max={customTo || undefined} onChange={setCustomFrom} className={DATE_FIELD} /></span>
            to
            <span><BsDateInput aria-label="To" value={customTo} min={customFrom || undefined} onChange={setCustomTo} className={DATE_FIELD} /></span>
          </span>
        )}
        <Dropdown
          label={`Status: ${STATUS_TABS.find((t) => t.value === statusTab)?.label} (${tabCounts[statusTab]})`}
          icon={ListChecks}
          options={STATUS_TABS.map((t) => ({ value: t.value, label: t.label, count: tabCounts[t.value] }))}
          value={statusTab}
          onChange={setStatusTab}
          active={statusTab !== "all"}
        />
        <Dropdown
          label={source ? `Source: ${source}` : "All sources"}
          icon={Store}
          options={[
            { value: "" as const, label: "All sources" },
            { value: "Agrade" as const, label: "Agrade" },
            { value: "Aarambha" as const, label: "Aarambha" },
          ]}
          value={source}
          onChange={(v) => setSource(v as PostPaymentSource | "")}
          active={!!source}
        />
        <Dropdown
          label={SORTS.find((x) => x.value === sort)?.label || "Sort"}
          icon={ArrowUpDown}
          options={SORTS}
          value={sort}
          onChange={setSort}
        />
        <Dropdown
          label={activeQuickFilters.length ? `Filters (${activeQuickFilters.length + extraFilterCount})` : extraFilterCount ? `Filters (${extraFilterCount})` : "Quick filters"}
          icon={activeQuickFilters.length || extraFilterCount ? Filter : Sparkles}
          multiple
          options={QUERY_SUGGESTIONS.map((q) => ({ value: q.query, label: q.label, hint: q.query }))}
          value={activeQuickFilters}
          onChange={toggleQuickFilter}
          active={activeQuickFilters.length > 0 || extraFilterCount > 0}
          footer={
            <p className="text-[11px] leading-snug text-slate-400">
              Or type in search: <span className="font-mono">source:aarambha commission&gt;25 exceed&gt;=3 left&lt;=2</span>
            </p>
          }
        />
        {filtersActive && (
          <button
            type="button"
            onClick={() => {
              setStatusTab("all");
              setSource("");
              setSearch("");
            }}
            className="cursor-pointer px-1 text-xs font-medium text-blue-600 hover:underline"
          >
            Clear ({shown.length} shown)
          </button>
        )}
        <ToolbarSpacer />
        <CompactSearch className="sm:w-80" value={search} onChange={setSearch} placeholder="Search teacher, phone, place…" />
      </Toolbar>

      {/* Records */}
      {loading ? (
        <Loading />
      ) : shown.length === 0 ? (
        <EmptyState
          message={
            records.length === 0
              ? "No post payments yet. Use Post-pay on a vacant parent request to record one."
              : "No post payments match these filters."
          }
        />
      ) : blocks ? (
        <div className="space-y-4">
          {blocks.map((block) => (
            <DayBlock
              key={block.key || "undated"}
              day={block.key}
              today={today}
            >
              <DataTable compact columns={columns} data={block.items} onRowClick={setDetail} minWidth={680} />
            </DayBlock>
          ))}
        </div>
      ) : (
        <DataTable compact columns={columns} data={shown} onRowClick={setDetail} minWidth={680} maxHeight="fill" />
      )}

      {/* Modals — later ones stack on top of earlier ones */}
      <StatusGroupModal
        status={group}
        records={records}
        today={today}
        onClose={() => setGroup(null)}
        onViewTeacher={setTeacherUserId}
        onOpenRecord={(pp) => {
          setGroup(null);
          setDetail(pp);
        }}
      />
      <PostPaymentDetailModal
        pp={detail}
        today={today}
        onClose={() => setDetail(null)}
        onAction={onAction}
        onViewTeacher={(pp) => setTeacherUserId(pp.teacher._id)}
        onViewRequest={(pp) => setRequestId(pp.tuitionRequest?._id || null)}
        onViewAgreement={setAgreementOf}
      />
      <TeacherHistoryModal
        userId={teacherUserId}
        today={today}
        onClose={() => setTeacherUserId(null)}
        onOpenRecord={(pp) => {
          setTeacherUserId(null);
          setGroup(null);
          setDetail(records.find((r) => r._id === pp._id) || pp);
        }}
        onViewAgreement={setAgreementOf}
      />
      <RequestQuickView requestId={requestId} onClose={() => setRequestId(null)} />
      <PostPayFormModal open={!!editing} editing={editing} onClose={() => setEditing(null)} onSaved={(pp) => afterChange(pp)} />
      <ConfirmDialog
        open={!!confirm}
        onClose={() => !busy && setConfirm(null)}
        onConfirm={() => confirm && confirmCopy && decide(confirm.pp, confirmCopy.status)}
        title={confirmCopy?.title || ""}
        message={confirmCopy?.message || ""}
        confirmLabel={confirmCopy?.label}
        confirmColor={confirmCopy?.color}
        loading={!!confirm && busy === confirm.pp._id}
      />
      <RejectDialog
        pp={rejecting}
        busy={!!rejecting && busy === rejecting._id}
        onClose={() => setRejecting(null)}
        onConfirm={(reason, reopen) => rejecting && decide(rejecting, "rejected", reason, reopen)}
      />
      <DeleteDialog
        pp={deleting}
        busy={!!deleting && busy === deleting._id}
        onClose={() => setDeleting(null)}
        onConfirm={(reason, reopen) => deleting && remove(deleting, reason, reopen)}
      />
      <UnsettledWarning
        info={activation?.info || null}
        mode="activate"
        busy={activation && busy === activation.pp._id ? "access" : null}
        onAccess={() => activation && activate(activation.pp, true)}
        onHold={() => setActivation(null)}
        onClose={() => setActivation(null)}
      />
      <AgreementViewer
        agreement={agreementOf?.agreement || null}
        title={agreementOf ? `Agreement — ${teacherName(agreementOf)}` : undefined}
        onClose={() => setAgreementOf(null)}
      />
    </div>
  );
}
