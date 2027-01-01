"use client";

import { formatDateTime } from "@/lib/nepalTime";
import { useEffect, useState, useCallback } from "react";
import {
  Shield,
  User,
  Calendar,
  Filter,
  ChevronLeft,
  ChevronRight,
  Search,
  Globe,
} from "lucide-react";
import { useToast } from "@/hooks/useToast";
import { PageHeader, DataTable } from "@/components/admin/DataTable";
import { Loading, EmptyState } from "@/components/admin/UI";
import { Modal } from "@/components/admin/Modal";
import api from "@/lib/axios";
import { getErrorMessage } from "@/lib/errors";
import { labelFor, matchValue, optionsFor, type AuditAction } from "@/lib/enums";

interface AuditLog {
  _id: string;
  action: string;
  performedBy: {
    _id: string;
    name: string;
    email: string;
    role: string;
  } | null;
  performedBySnapshot?: {
    id?: string;
    name?: string;
    email?: string;
    role?: string;
  } | null;
  role: string;
  targetType?: string;
  targetId?: string;
  details?: Record<string, unknown>;
  reason?: string | null;
  ip?: string;
  createdAt: string;
}

const RED = "bg-red-100 text-red-700";
const GREEN = "bg-emerald-100 text-emerald-700";
const BLUE = "bg-blue-100 text-blue-700";
const AMBER = "bg-amber-100 text-amber-700";

// Labels come from src/lib/enums.ts; only the colours live here.
const ACTION_COLORS: Record<AuditAction, string> = {
  teacher_approved: GREEN,
  teacher_rejected: RED,
  teacher_status_changed: AMBER,
  teacher_deleted: RED,
  teacher_edited: AMBER,
  teacher_labels_changed: AMBER,
  label_added: BLUE,
  label_renamed: AMBER,
  label_deleted: RED,
  label_combined: AMBER,
  label_transferred: AMBER,
  request_created_by_admin: BLUE,
  request_updated_by_admin: AMBER,
  request_approved: GREEN,
  request_fulfilled_by_admin: BLUE,
  request_deleted: RED,
  booking_approved: GREEN,
  booking_declined: RED,
  request_qr_paid: "bg-teal-100 text-teal-700",
  request_vacated: AMBER,
  request_marked_fulfilled: "bg-stone-200 text-stone-700",
  teacher_broadcast_started: "bg-sky-100 text-sky-700",
  teacher_broadcast_stopped: AMBER,
  payment_coupon_covered: GREEN,
  payment_manual_submitted: BLUE,
  payment_esewa_verified: "bg-green-100 text-green-700",
  refund_requested: "bg-orange-100 text-orange-700",
  refund_approved: GREEN,
  refund_rejected: RED,
  refund_executed: "bg-purple-100 text-purple-700",
  online_verification_submitted: BLUE,
  online_verification_approved: GREEN,
  online_verification_rejected: RED,
  post_payment_created: "bg-violet-100 text-violet-700",
  post_payment_held: "bg-slate-100 text-slate-600",
  post_payment_activated: "bg-violet-100 text-violet-700",
  post_payment_edited: AMBER,
  post_payment_converted: GREEN,
  post_payment_rejected: RED,
  post_payment_blacklisted: "bg-zinc-800 text-white",
  post_payment_pending: BLUE,
  post_payment_deleted: RED,
  reports_generated: BLUE,
  reports_deleted: RED,
  app_settings_updated: "bg-green-100 text-green-700",
  notice_deleted: RED,
  account_deleted: RED,
};

const ACTION_OPTIONS = [{ value: "", label: "All Actions" }, ...optionsFor("auditAction")];

const ROLE_OPTIONS = [{ value: "", label: "All Roles" }, ...optionsFor("userRole")];

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [actionFilter, setActionFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const toast = useToast();

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number> = { page, limit: 20 };
      if (actionFilter) params.action = actionFilter;
      if (roleFilter) params.role = roleFilter;

      const res = await api.get("/api/admin/audit-logs", { params });
      const data = res.data.data;
      setLogs(data.logs || []);
      setTotalPages(data.totalPages || 1);
      setTotal(data.total || 0);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load audit logs"));
    } finally {
      setLoading(false);
    }
  }, [page, actionFilter, roleFilter, toast]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  useEffect(() => {
    setPage(1);
  }, [actionFilter, roleFilter]);

  const formatDate = (date: string) => formatDateTime(date);

  const getActionBadge = (action: string) => {
    const known = matchValue("auditAction", action);
    return (
      <span
        className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${
          known ? ACTION_COLORS[known] : "bg-slate-100 text-slate-700"
        }`}
      >
        {known ? labelFor("auditAction", known) : action.replace(/_/g, " ")}
      </span>
    );
  };

  return (
    <div>
      <PageHeader title="Audit Logs" subtitle={`${total} total log entries`} />

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 mb-5">
        <div className="flex items-center gap-2">
          <Filter size={14} className="text-slate-400" />
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {ACTION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          {ROLE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <Loading />
      ) : logs.length === 0 ? (
        <EmptyState message="No audit logs found" />
      ) : (
        <>
          <DataTable
            columns={[
              {
                key: "action",
                header: "Action",
                render: (log) => getActionBadge(log.action),
              },
              {
                key: "performedBy",
                header: "Performed By",
                render: (log) => (
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center">
                      <User size={14} className="text-slate-500" />
                    </div>
                    <div>
                      <div className="text-slate-900 font-medium text-sm">
                        {log.performedBy?.name || "Unknown"}
                      </div>
                      <div className="text-slate-400 text-xs">
                        {log.performedBy?.email || "—"}
                      </div>
                    </div>
                  </div>
                ),
              },
              {
                key: "role",
                header: "Role",
                render: (log) => (
                  <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 capitalize">
                    {log.role}
                  </span>
                ),
              },
              {
                key: "target",
                header: "Target",
                render: (log) => (
                  <div className="text-xs text-slate-500">
                    {log.targetType ? (
                      <span className="capitalize">
                        {log.targetType.replace(/_/g, " ")}
                      </span>
                    ) : (
                      "—"
                    )}
                  </div>
                ),
              },
              {
                key: "ip",
                header: "IP",
                render: (log) => (
                  <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                    <Globe size={12} />
                    {log.ip || "—"}
                  </span>
                ),
              },
              {
                key: "createdAt",
                header: "Date",
                render: (log) => (
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <Calendar size={13} />
                    {formatDate(log.createdAt)}
                  </span>
                ),
              },
              {
                key: "details",
                header: "",
                render: (log) =>
                  log.details && Object.keys(log.details).length > 0 ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedLog(log);
                      }}
                      className="text-xs text-blue-600 hover:text-blue-700 font-medium cursor-pointer"
                    >
                      Details
                    </button>
                  ) : null,
              },
            ]}
            data={logs}
          />

          <Modal
            open={!!selectedLog}
            onClose={() => setSelectedLog(null)}
            title="Audit Log Details"
            wide
          >
            {selectedLog && (
              <div className="space-y-4 text-sm">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-slate-400">
                      Action
                    </p>
                    <div className="mt-1">
                      {getActionBadge(selectedLog.action)}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wider text-slate-400">
                      Performed by
                    </p>
                    <p className="mt-1 font-medium text-slate-900">
                      {selectedLog.performedBy?.name ||
                        selectedLog.performedBySnapshot?.name ||
                        "Deleted user"}
                    </p>
                    <p className="text-xs text-slate-500">
                      {selectedLog.performedBy?.email ||
                        selectedLog.performedBySnapshot?.email ||
                        "No longer available"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs uppercase tracking-wider text-slate-400">
                      Target
                    </p>
                    <p className="mt-1 capitalize text-slate-900">
                      {selectedLog.targetType?.replace(/_/g, " ") || "—"}
                    </p>
                    <p className="text-xs text-slate-500 break-all">
                      {selectedLog.targetId || "—"}
                    </p>
                  </div>
                </div>
                {selectedLog.reason && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
                      Reason
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-slate-700">
                      {selectedLog.reason}
                    </p>
                  </div>
                )}
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                    Recorded data
                  </p>
                  <pre className="max-h-[45vh] overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 whitespace-pre-wrap wrap-break-word">
                    {JSON.stringify(selectedLog.details || {}, null, 2)}
                  </pre>
                </div>
              </div>
            )}
          </Modal>

          {/* Pagination */}
          <div className="flex items-center justify-between mt-5">
            <p className="text-sm text-slate-500">
              Page {page} of {totalPages} ({total} entries)
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft size={16} />
                Prev
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                Next
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
