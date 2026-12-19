"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MapPin, Plus, StickyNote } from "lucide-react";
import CreateParentRequestModal from "@/components/admin/CreateParentRequestModal";
import EditParentRequestModal from "@/components/admin/EditParentRequestModal";
import { PageHeader, DataTable, type Column } from "@/components/admin/DataTable";
import { DayBlock, groupByDay, type DayStat } from "@/components/admin/DayBlocks";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { ActionButtonSolid, EmptyState, Loading, StatusBadge } from "@/components/admin/UI";
import { CompactSearch, FilterPills, Toolbar, ToolbarSpacer, ViewToggle } from "@/components/admin/Toolbar";
import { PostPayFormModal } from "@/components/admin/post-payments/PostPayFormModal";
import { LockHistoryModal } from "@/components/admin/parent-requests/LockHistoryModal";
import { NotificationLogsModal } from "@/components/admin/parent-requests/NotificationLogsModal";
import { QrPayFormModal } from "@/components/admin/parent-requests/QrPayFormModal";
import { RequestDetailModal, type RequestAction } from "@/components/admin/parent-requests/RequestDetailModal";
import {
  DeclineBookingDialog,
  DirectRefundDialog,
  MarkFulfilledDialog,
  VacateDialog,
} from "@/components/admin/parent-requests/RequestDialogs";
import {
  PaymentStatusBadge,
  TypeBadge,
  collectedFor,
  paymentStatusOf,
  teacherOf,
  typeOf,
} from "@/components/admin/parent-requests/requestBits";
import { TeacherDetailsModal } from "@/components/admin/teachers/TeacherDetailsModal";
import { useToast } from "@/hooks/useToast";
import { labelFor, optionsFor, type RequestStatus } from "@/lib/enums";
import { getErrorMessage } from "@/lib/errors";
import { formatRsCompact } from "@/lib/money";
import { formatShortDate, formatTime, useToday } from "@/lib/nepalTime";
import { matchesSearch } from "@/lib/search";
import { formatVacancyId, parseVacancyNo } from "@/lib/vacancy";
import { useRealtimeRefresh } from "@/lib/socket";
import { parentService, populatedUser, type ParentProfile } from "@/services/parentService";

// Needs-action first: bookings to review, then requests to publish
const priority = (status: RequestStatus) => (status === "under_review" ? 0 : status === "pending" ? 1 : 2);

const VIEW_KEY = "admin.parentRequests.grouped";

// The list fills the screen under the page header and toolbar, and a long
// day block fits the screen, so the table's own scrollbars (down and
// sideways) are always in view.
const BLOCK_MAX_HEIGHT = "max(20rem, calc(100dvh - 11rem))";

export default function ParentRequestsPage() {
  const toast = useToast();
  const today = useToday();
  const [requests, setRequests] = useState<ParentProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<RequestStatus | "">("");
  const [search, setSearch] = useState("");
  const [grouped, setGrouped] = useState(true);
  const [busy, setBusy] = useState(false);

  // Open views and dialogs
  const [selected, setSelected] = useState<ParentProfile | null>(null);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ParentProfile | null>(null);
  const [lockOf, setLockOf] = useState<ParentProfile | null>(null);
  const [logsOf, setLogsOf] = useState<ParentProfile | null>(null);
  const [teacherUserId, setTeacherUserId] = useState<string | null>(null);
  const [postPayFor, setPostPayFor] = useState<ParentProfile | null>(null);
  const [qrPayFor, setQrPayFor] = useState<ParentProfile | null>(null);
  const [vacateOf, setVacateOf] = useState<ParentProfile | null>(null);
  const [fulfillOf, setFulfillOf] = useState<ParentProfile | null>(null);
  const [refundOf, setRefundOf] = useState<ParentProfile | null>(null);
  const [acceptOf, setAcceptOf] = useState<ParentProfile | null>(null);
  const [declineOf, setDeclineOf] = useState<ParentProfile | null>(null);
  const [deleteOf, setDeleteOf] = useState<ParentProfile | null>(null);

  // Remember Day blocks / List per browser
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
      const res = await parentService.getRequests();
      const sorted = (res.data || []).sort((a, b) => {
        const p = priority(a.status) - priority(b.status);
        return p || new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      });
      setRequests(sorted);
      // Keep an open detail view in step with the refreshed request
      setSelected((current) => (current ? sorted.find((r) => r._id === current._id) || null : null));
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load parent requests"));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);
  useRealtimeRefresh(
    fetchAll,
    [
      "parent-request:status-updated",
      "parent-request:created",
      "parent-request:updated",
      "parent-request:deleted",
      "request:fulfilled",
      "request:available",
      "request:under-review",
      "request:locked",
      "request:expired",
      "post-payment:created",
      "post-payment:updated",
      "post-payment:deleted",
      "revenue:updated",
    ],
    400,
  );

  const openDetail = useCallback(async (r: ParentProfile) => {
    setSelected(r);
    try {
      const res = await parentService.getRequestDetail(r._id);
      setSelected(res.data);
    } catch {
      /* keep the list copy */
    }
  }, []);

  // "?request=<id>" (e.g. from the Map) opens that request once the list is in
  const linked = useRef(false);
  useEffect(() => {
    if (loading || linked.current) return;
    linked.current = true;
    const id = new URLSearchParams(window.location.search).get("request");
    if (!id) return;
    const found = requests.find((r) => r._id === id);
    if (found) void openDetail(found);
    window.history.replaceState(null, "", window.location.pathname);
  }, [loading, requests, openDetail]);

  /** Runs a change, then refreshes; errors are shown and the list refetched. */
  const run = useCallback(
    async (work: () => Promise<{ message?: string }>, success: string, after?: () => void) => {
      setBusy(true);
      try {
        await work();
        toast.success(success);
        after?.();
      } catch (err) {
        toast.error(getErrorMessage(err));
      } finally {
        setBusy(false);
        fetchAll();
      }
    },
    [fetchAll, toast],
  );

  const onAction = useCallback(
    (action: RequestAction, r: ParentProfile, extra?: string) => {
      switch (action) {
        case "approve":
          void run(() => parentService.approve(r._id), "Request approved and published to teachers");
          break;
        case "acceptBooking":
          setAcceptOf(r);
          break;
        case "declineBooking":
          setSelected(null);
          setDeclineOf(r);
          break;
        case "postPay":
          setSelected(null);
          setPostPayFor(r);
          break;
        case "qrPay":
          setSelected(null);
          setQrPayFor(r);
          break;
        case "vacate":
          setSelected(null);
          setVacateOf(r);
          break;
        case "markFulfilled":
          setSelected(null);
          setFulfillOf(r);
          break;
        case "refund":
          setSelected(null);
          setRefundOf(r);
          break;
        case "edit":
          setSelected(null);
          setEditing(r);
          break;
        case "lockHistory":
          setLockOf(r);
          break;
        case "notificationLogs":
          setLogsOf(r);
          break;
        case "delete":
          setDeleteOf(r);
          break;
        case "viewTeacher":
          if (extra) setTeacherUserId(extra);
          break;
      }
    },
    [run],
  );

  // ── Lists ────────────────────────────────────────────────────────────────
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of requests) c[r.status] = (c[r.status] || 0) + 1;
    return c;
  }, [requests]);

  const filtered = useMemo(() => {
    // A vacancy number ("AHT-12", "#12") finds exactly that request, whatever
    // the status filter ("AHT-1" must not also list AHT-10 … AHT-19).
    const vacancyNo = parseVacancyNo(search);
    if (vacancyNo !== null) return requests.filter((r) => r.vacancyNo === vacancyNo);
    const byStatus = statusFilter ? requests.filter((r) => r.status === statusFilter) : requests;
    return byStatus.filter((r) =>
      matchesSearch(search, [
        formatVacancyId(r.vacancyNo),
        r.name,
        r.phone,
        r.location,
        r.status,
        r.duration,
        r.tuitionType,
        labelFor("tuitionType", r.tuitionType),
        labelFor("requestStatus", r.status),
        typeOf(r) && labelFor("fulfillmentType", typeOf(r)),
        paymentStatusOf(r, today)?.label,
        r.salary,
        r.teacherGender,
        r.subjects,
        r.grade,
        r.board,
        r.specificBoard,
        r.level,
        r.medium,
        r.requirements,
        r.adminNote,
        r.parent?.name,
        r.parent?.email,
        r.parent?.phoneNumber,
        r.assignedTeacher?.name,
        r.assignedTeacher?.email,
        r.assignedTeacher?.phoneNumber,
        r.teacherProfile?.name,
        r.teacherProfile?.phone,
        r.lockedBy?.name,
        r.lockedBy?.email,
        r.paymentSlip?.paymentRef,
        r.payment?.couponCode,
        r.postPaymentInfo?.source,
        r.manualFulfillment?.reason,
        populatedUser(r.refund?.requestedBy)?.name,
      ]),
    );
  }, [requests, statusFilter, search, today]);

  const blocks = useMemo(() => (grouped ? groupByDay(filtered, (r) => r.createdAt) : null), [grouped, filtered]);

  const dayStats = (items: ParentProfile[]): DayStat[] => {
    const n = (pred: (r: ParentProfile) => boolean) => items.filter(pred).length;
    const fulfilled = n((r) => r.status === "fulfilled");
    const byType = (t: string) => n((r) => r.status === "fulfilled" && typeOf(r) === t);
    const stats: DayStat[] = [
      { label: "Collected", value: formatRsCompact(items.reduce((s, r) => s + collectedFor(r), 0)), tone: "emerald" },
    ];
    if (fulfilled) stats.push({ label: "Fulfilled", value: String(fulfilled), tone: "blue" });
    if (byType("prepaid")) stats.push({ label: "Pre-paid", value: String(byType("prepaid")), tone: "slate" });
    if (byType("qr")) stats.push({ label: "QR", value: String(byType("qr")), tone: "teal" });
    if (byType("postpaid")) stats.push({ label: "Post-paid", value: String(byType("postpaid")), tone: "violet" });
    if (byType("unsold")) stats.push({ label: "Unsold", value: String(byType("unsold")), tone: "slate" });
    const review = n((r) => r.status === "under_review");
    if (review) stats.push({ label: "To review", value: String(review), tone: "amber" });
    return stats;
  };

  const columns: Column<ParentProfile>[] = useMemo(
    () => [
      {
        key: "name",
        header: "Name",
        sticky: "left",
        render: (r) => (
          <div className="max-w-60">
            {r.vacancyNo ? (
              <span className="block font-mono text-[12px] font-medium leading-tight text-blue-700">{formatVacancyId(r.vacancyNo)}</span>
            ) : null}
            <span className="flex items-center gap-1.5">
              <span className="truncate font-semibold text-slate-900" title={r.name}>{r.name}</span>
              {r.adminNote && (
                <span title={`Admin note: ${r.adminNote}`} className="shrink-0 text-amber-600">
                  <StickyNote size={15} aria-label="Has an admin note" />
                </span>
              )}
            </span>
            {r.parent?.name && r.parent.name !== r.name && (
              <span className="block truncate text-[13px] text-slate-500">{r.parent.name}</span>
            )}
          </div>
        ),
      },
      {
        key: "location",
        header: "Location",
        render: (r) => (
          <span className="inline-flex max-w-56 items-center gap-1 text-slate-700" title={r.location}>
            <MapPin size={15} className="shrink-0 text-slate-400" />
            <span className="truncate">{(r.location || "").split(",")[0] || "—"}</span>
          </span>
        ),
      },
      {
        key: "duration",
        header: "Duration",
        render: (r) => (
          <div>
            <span className="block text-slate-800">{labelFor("duration", r.duration) || "—"}</span>
            {r.platformFeePercent != null && <span className="block text-[13px] text-indigo-600">{r.platformFeePercent}% fee</span>}
          </div>
        ),
      },
      {
        key: "salary",
        header: "Salary",
        render: (r) => <span className="font-medium tabular-nums text-slate-800">{r.salary ? `Rs. ${r.salary}` : "—"}</span>,
      },
      {
        key: "teacher",
        header: "Teacher",
        render: (r) => {
          const t = teacherOf(r);
          if (!t) return <span className="text-slate-400">—</span>;
          const cls = t.state === "assigned" ? "text-emerald-800" : t.state === "review" ? "text-orange-700" : "text-purple-700";
          return (
            <span className={`block max-w-52 truncate font-medium ${cls}`} title={t.user.name}>
              {t.user.name}
            </span>
          );
        },
      },
      { key: "type", header: "Type", render: (r) => <TypeBadge r={r} /> },
      { key: "payment", header: "Pay status", render: (r) => <PaymentStatusBadge r={r} today={today} /> },
      { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} kind="requestStatus" /> },
      ...(!grouped
        ? [
            {
              key: "created",
              header: "Created",
              render: (r: ParentProfile) => (
                <span className="text-sm text-slate-600">
                  {r.createdAt ? `${formatShortDate(r.createdAt)}, ${formatTime(r.createdAt)}` : "—"}
                </span>
              ),
            },
          ]
        : []),
    ],
    [grouped, today],
  );

  const pills = [
    { value: "" as const, label: "All", count: requests.length },
    ...optionsFor("requestStatus").map((o) => ({
      value: o.value,
      label: o.label,
      count: counts[o.value] || 0,
      alert: o.value === "under_review" || o.value === "pending",
    })),
  ];

  return (
    <div>
      <PageHeader
        title="Parent Requests"
        subtitle="Review, approve or add tuition requests from parents"
        action={<ActionButtonSolid icon={Plus} label="New Request" onClick={() => setCreating(true)} color="blue" />}
      />

      <Toolbar>
        <FilterPills label="Request status" options={pills} value={statusFilter} onChange={setStatusFilter} />
        <ToolbarSpacer />
        <ViewToggle grouped={grouped} onChange={changeView} />
        <CompactSearch value={search} onChange={setSearch} placeholder="Search AHT-12, name, phone, place, teacher…" />
      </Toolbar>
      {search.trim() && (
        <p className="-mt-2 mb-3 text-sm text-slate-600">
          {filtered.length} {filtered.length === 1 ? "match" : "matches"}
        </p>
      )}

      {loading ? (
        <Loading />
      ) : filtered.length === 0 ? (
        <EmptyState
          message={
            search.trim()
              ? `No ${statusFilter ? `"${labelFor("requestStatus", statusFilter)}" ` : ""}requests match "${search.trim()}"`
              : statusFilter
                ? `No "${labelFor("requestStatus", statusFilter)}" requests`
                : "No parent requests found"
          }
        />
      ) : blocks ? (
        <div className="space-y-4">
          {blocks.map((block) => (
            <DayBlock
              key={block.key || "undated"}
              day={block.key}
              today={today}
              count={block.items.length}
              countLabel={["request", "requests"]}
              stats={dayStats(block.items)}
            >
              <DataTable compact columns={columns} data={block.items} onRowClick={openDetail} minWidth={940} maxHeight={BLOCK_MAX_HEIGHT} />
            </DayBlock>
          ))}
        </div>
      ) : (
        <DataTable compact columns={columns} data={filtered} onRowClick={openDetail} minWidth={1060} maxHeight="fill" />
      )}

      {/* Views and dialogs — later ones stack on top of earlier ones */}
      <CreateParentRequestModal open={creating} onClose={() => setCreating(false)} onCreated={fetchAll} />
      <RequestDetailModal request={selected} today={today} busy={busy} onClose={() => setSelected(null)} onAction={onAction} />
      <EditParentRequestModal request={editing} onClose={() => setEditing(null)} onSaved={fetchAll} />
      <PostPayFormModal open={!!postPayFor} request={postPayFor} onClose={() => setPostPayFor(null)} onSaved={() => fetchAll()} />
      <QrPayFormModal request={qrPayFor} onClose={() => setQrPayFor(null)} onSaved={fetchAll} />
      <LockHistoryModal request={lockOf} onClose={() => setLockOf(null)} onViewTeacher={setTeacherUserId} />
      <NotificationLogsModal request={logsOf} onClose={() => setLogsOf(null)} onViewTeacher={setTeacherUserId} />
      <TeacherDetailsModal userId={teacherUserId} onClose={() => setTeacherUserId(null)} />

      <VacateDialog
        request={vacateOf}
        busy={busy}
        onClose={() => setVacateOf(null)}
        onConfirm={(reason) =>
          vacateOf &&
          run(() => parentService.vacate(vacateOf._id, reason || undefined), "The request is vacant again and teachers have been notified", () =>
            setVacateOf(null),
          )
        }
      />
      <MarkFulfilledDialog
        request={fulfillOf}
        busy={busy}
        onClose={() => setFulfillOf(null)}
        onConfirm={(body) =>
          fulfillOf &&
          run(
            () => parentService.markFulfilled(fulfillOf._id, body),
            body.revenueCollected ? "Marked fulfilled (Unsold). The amount was added to revenue." : "Marked fulfilled (Unsold).",
            () => setFulfillOf(null),
          )
        }
      />
      <DirectRefundDialog
        request={refundOf}
        busy={busy}
        onClose={() => setRefundOf(null)}
        onConfirm={(reason) =>
          refundOf &&
          run(() => parentService.refund(refundOf._id, reason), "Refunded. The fee was deducted from revenue and the request is vacant again.", () =>
            setRefundOf(null),
          )
        }
      />
      <DeclineBookingDialog
        request={declineOf}
        busy={busy}
        onClose={() => setDeclineOf(null)}
        onConfirm={(note) =>
          declineOf &&
          run(
            () => parentService.declineBooking(declineOf._id, note || undefined),
            "Booking declined. The request is vacant again and the teacher has been notified.",
            () => setDeclineOf(null),
          )
        }
      />
      <ConfirmDialog
        open={!!acceptOf}
        onClose={() => !busy && setAcceptOf(null)}
        onConfirm={() =>
          acceptOf &&
          run(() => parentService.approveBooking(acceptOf._id), `Booking accepted. ${acceptOf.lockedBy?.name || "The teacher"} can now see the parent's contact.`, () =>
            setAcceptOf(null),
          )
        }
        title="Accept Booking"
        message={`Accept ${acceptOf?.lockedBy?.name || "this teacher"} for "${acceptOf?.name || "this request"}"? The request will be fulfilled, the teacher will see the parent's contact, and the parent will be told who their teacher is.`}
        confirmLabel="Accept Booking"
        confirmColor="emerald"
        loading={busy}
      />
      <ConfirmDialog
        open={!!deleteOf}
        onClose={() => !busy && setDeleteOf(null)}
        onConfirm={() =>
          deleteOf &&
          run(() => parentService.delete(deleteOf._id), "Parent request deleted", () => {
            setDeleteOf(null);
            setSelected(null);
          })
        }
        title="Delete Parent Request"
        message={`Delete the request from "${deleteOf?.name || deleteOf?.parent?.name}"? This cannot be undone. Money it brought in stays in revenue.`}
        confirmLabel="Delete"
        confirmColor="red"
        loading={busy}
      />
    </div>
  );
}
