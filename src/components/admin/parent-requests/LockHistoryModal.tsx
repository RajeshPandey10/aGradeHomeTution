"use client";

import { Eye } from "lucide-react";
import { Modal } from "@/components/admin/Modal";
import { ActionButton, EmptyState, StatusBadge } from "@/components/admin/UI";
import { formatShortDate, formatTime } from "@/lib/nepalTime";
import type { ParentProfile } from "@/services/parentService";

/**
 * Every teacher lock, application, payment, review, fulfilment, vacancy and
 * refund on a request. View opens that teacher's details (the same view as
 * the Teachers page).
 */
export function LockHistoryModal({
  request,
  onClose,
  onViewTeacher,
}: {
  request: ParentProfile | null;
  onClose: () => void;
  onViewTeacher: (userId: string) => void;
}) {
  const history = [...(request?.lockHistory || [])].reverse();
  return (
    <Modal open={!!request} onClose={onClose} title={`Lock history${request?.name ? ` — ${request.name}` : ""}`} size="wide">
      {request &&
        (history.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wider text-slate-400">
                  <th className="px-3 py-2">Teacher</th>
                  <th className="px-3 py-2">Action</th>
                  <th className="px-3 py-2">Date &amp; time</th>
                  <th className="px-3 py-2">Expiry / reason</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {history.map((entry, index) => (
                  <tr key={`${entry.at}-${index}`} className="border-b border-slate-100 align-top">
                    <td className="px-3 py-2.5">
                      <p className="font-medium text-slate-900">{entry.teacher?.name || "Unknown teacher"}</p>
                      <p className="text-xs text-slate-500">{entry.teacher?.phoneNumber || entry.teacher?.email || "—"}</p>
                    </td>
                    <td className="px-3 py-2.5">
                      <StatusBadge status={entry.action} kind="lockAction" />
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">
                      {formatShortDate(entry.at)}, {formatTime(entry.at)}
                    </td>
                    <td className="max-w-72 px-3 py-2.5 text-slate-500">
                      {entry.expiresAt ? `Until ${formatShortDate(entry.expiresAt)}, ${formatTime(entry.expiresAt)}` : entry.reason || "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {entry.teacher?._id && (
                        <ActionButton icon={Eye} label="View" onClick={() => onViewTeacher(entry.teacher!._id)} color="blue" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState message="No lock history recorded for this request" />
        ))}
    </Modal>
  );
}
