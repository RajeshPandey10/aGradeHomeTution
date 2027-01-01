"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import type { TeacherProfile } from "@/services/teacherService";

const OTHER = "__other__";

/** Rejection reasons an admin picks from (the text stays editable). */
const REJECTION_REASONS = [
  "Invalid CV",
  "Invalid ID",
  "Invalid ID and CV",
  "Qualification insufficient",
  "Experience insufficient",
  "Unclear profile photo",
] as const;

/** Remarks shown to the teacher (the text stays editable). */
const REJECTION_REMARKS = [
  "Please upload a valid CV.",
  "Please upload a valid identification document such as Citizenship, NID, PAN, Driving license or any other identification document.",
  "Additional relevant teaching experience is required.",
  "Please upload a clear profile photo.",
  "Qualification does not meet the platform's requirements.",
] as const;

/** The remark that usually goes with a reason, filled in until the admin edits it. */
const REMARK_FOR_REASON: Record<string, string> = {
  "Invalid CV": REJECTION_REMARKS[0],
  "Invalid ID": REJECTION_REMARKS[1],
  "Invalid ID and CV": `${REJECTION_REMARKS[0]} ${REJECTION_REMARKS[1]}`,
  "Qualification insufficient": REJECTION_REMARKS[4],
  "Experience insufficient": REJECTION_REMARKS[2],
  "Unclear profile photo": REJECTION_REMARKS[3],
};

/** Asks why a teacher's profile is rejected; the teacher is shown the reason and remark. */
export function RejectTeacherDialog({
  teacher,
  busy,
  onClose,
  onConfirm,
}: {
  teacher: TeacherProfile | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: (reason: string, remarks?: string) => void;
}) {
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectionRemarks, setRejectionRemarks] = useState("");
  const [reasonChoice, setReasonChoice] = useState("");
  const [remarkChoice, setRemarkChoice] = useState("");
  // The remark text was filled in from the reason (so a new reason may replace it)
  const [remarkAuto, setRemarkAuto] = useState(true);
  useEffect(() => {
    setRejectionReason("");
    setRejectionRemarks("");
    setReasonChoice("");
    setRemarkChoice("");
    setRemarkAuto(true);
  }, [teacher?._id]);

  const chooseReason = (choice: string) => {
    setReasonChoice(choice);
    setRejectionReason(choice === OTHER ? "" : choice);
    const suggested = REMARK_FOR_REASON[choice];
    if (remarkAuto && suggested) {
      setRejectionRemarks(suggested);
      setRemarkChoice(REJECTION_REMARKS.includes(suggested as (typeof REJECTION_REMARKS)[number]) ? suggested : OTHER);
    }
  };

  const chooseRemark = (choice: string) => {
    setRemarkChoice(choice);
    setRejectionRemarks(choice === OTHER ? "" : choice);
    setRemarkAuto(false);
  };

  if (!teacher) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center">
      <div className="fixed inset-0 bg-black/40" onClick={() => !busy && onClose()} />
      <div
        className="relative bg-white rounded-xl shadow-2xl w-full max-w-md mx-4 p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-col items-center text-center mb-4">
          <div className="w-12 h-12 rounded-full flex items-center justify-center mb-3 bg-red-100 text-red-600">
            <AlertTriangle size={24} />
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            Reject Teacher Profile
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Rejecting{" "}
            <span className="font-medium text-slate-700">
              {teacher.name || teacher.user?.name}
            </span>
            . The teacher will be notified in the app and by push
            notification.
          </p>
        </div>
        <div className="space-y-4">
          <div>
            <label htmlFor="reject-reason" className="block text-sm font-medium text-slate-700 mb-1">
              Reason <span className="text-red-500">*</span>
            </label>
            <select
              id="reject-reason"
              value={reasonChoice}
              onChange={(e) => chooseReason(e.target.value)}
              disabled={busy}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              <option value="">Choose a reason…</option>
              {REJECTION_REASONS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
              <option value={OTHER}>Other (type your own)</option>
            </select>
            {reasonChoice && (
              <input
                type="text"
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="Type the reason"
                aria-label="Reason text (you can edit it)"
                className="mt-2 w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent"
                disabled={busy}
                autoFocus={reasonChoice === OTHER}
              />
            )}
            {reasonChoice && reasonChoice !== OTHER && (
              <p className="mt-1 text-xs text-slate-400">You can edit the text above.</p>
            )}
          </div>
          <div>
            <label htmlFor="reject-remark" className="block text-sm font-medium text-slate-700 mb-1">
              Remarks <span className="text-slate-400">(shown to the teacher)</span>
            </label>
            <select
              id="reject-remark"
              value={remarkChoice}
              onChange={(e) => chooseRemark(e.target.value)}
              disabled={busy}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              <option value="">No remark</option>
              {REJECTION_REMARKS.map((r) => (
                <option key={r} value={r}>{r.length > 70 ? `${r.slice(0, 67)}…` : r}</option>
              ))}
              <option value={OTHER}>Other (type your own)</option>
            </select>
            {(remarkChoice || rejectionRemarks) && (
              <textarea
                value={rejectionRemarks}
                onChange={(e) => {
                  setRejectionRemarks(e.target.value);
                  setRemarkAuto(false);
                }}
                placeholder="Type the remark"
                aria-label="Remark text (you can edit it)"
                rows={3}
                className="mt-2 w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent resize-none"
                disabled={busy}
              />
            )}
          </div>
        </div>
        <div className="flex gap-3 mt-5">
          <button
            onClick={onClose}
            disabled={busy}
            className="flex-1 px-4 py-2.5 border border-slate-300 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-40 cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={() => onConfirm(rejectionReason.trim(), rejectionRemarks.trim() || undefined)}
            disabled={busy || !rejectionReason.trim()}
            className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium text-white bg-red-600 hover:bg-red-700 transition-colors disabled:opacity-40 cursor-pointer inline-flex items-center justify-center gap-2"
          >
            {busy && <Loader2 size={16} className="animate-spin" />}
            {busy ? "Rejecting..." : "Reject"}
          </button>
        </div>
      </div>
    </div>
  );
}
