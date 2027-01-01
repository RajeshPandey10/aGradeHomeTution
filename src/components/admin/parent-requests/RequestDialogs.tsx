"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Loader2, PackageX, RotateCcw, XCircle } from "lucide-react";
import { formatRs } from "@/lib/money";
import type { ParentProfile } from "@/services/parentService";
import { isPostpaid } from "./requestBits";

function Shell({
  open,
  busy,
  onClose,
  children,
}: {
  open: boolean;
  busy: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center">
      <div className="fixed inset-0 bg-black/40" onClick={() => !busy && onClose()} />
      <div role="dialog" aria-modal="true" className="relative mx-4 max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-2xl">
        {children}
      </div>
    </div>
  );
}

const textareaClass =
  "w-full resize-none rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-500";

function Buttons({
  busy,
  onCancel,
  onConfirm,
  confirmLabel,
  confirmClass,
  disabled,
}: {
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  confirmLabel: string;
  confirmClass: string;
  disabled?: boolean;
}) {
  return (
    <div className="mt-5 flex gap-3">
      <button
        type="button"
        onClick={onCancel}
        disabled={busy}
        className="flex-1 cursor-pointer rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={onConfirm}
        disabled={busy || disabled}
        className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium text-white disabled:opacity-40 ${confirmClass}`}
      >
        {busy && <Loader2 size={16} className="animate-spin" />}
        {busy ? "Working…" : confirmLabel}
      </button>
    </div>
  );
}

/** Fulfilled → vacant. The request reopens and every teacher is notified. */
export function VacateDialog({
  request,
  busy,
  onClose,
  onConfirm,
}: {
  request: ParentProfile | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  useEffect(() => setReason(""), [request?._id]);
  const teacher = request?.assignedTeacher?.name;
  return (
    <Shell open={!!request} busy={busy} onClose={onClose}>
      {request && (
        <>
          <h2 className="mb-2 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <RotateCcw size={20} className="text-blue-600" /> Make request vacant
          </h2>
          <p className="text-sm text-slate-600">
            <span className="font-medium text-slate-900">{request.name}</span> goes back to{" "}
            <span className="font-medium">vacant</span>
            {teacher ? (
              <>
                {" "}and <span className="font-medium text-slate-900">{teacher}</span>{" "}is released (they&apos;re told it was cancelled)
              </>
            ) : null}
            . It shows to teachers like a new request and every teacher gets a &ldquo;New tuition available&rdquo; notification.
          </p>
          <ul className="mt-3 space-y-1.5 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
            <li>• Money already received stays in revenue — nothing is deducted.</li>
            {isPostpaid(request) && <li>• The post payment record stays as it is. Settle it in Post Payments.</li>}
            <li>• The parent is told their request is open again.</li>
          </ul>
          <label className="mb-1 mt-4 block text-sm font-medium text-slate-700">
            Reason <span className="font-normal text-slate-400">(optional, internal)</span>
          </label>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            maxLength={1000}
            disabled={busy}
            placeholder="e.g. Teacher stopped after the first week"
            className={textareaClass}
          />
          <Buttons
            busy={busy}
            onCancel={onClose}
            onConfirm={() => onConfirm(reason.trim())}
            confirmLabel="Make vacant"
            confirmClass="bg-blue-600 hover:bg-blue-700"
          />
        </>
      )}
    </Shell>
  );
}

/** Vacant → closed without a teacher: nobody took it and no revenue was collected. */
export function UnsoldDialog({
  request,
  busy,
  onClose,
  onConfirm,
}: {
  request: ParentProfile | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    setReason("");
    setTouched(false);
  }, [request?._id]);

  return (
    <Shell open={!!request} busy={busy} onClose={onClose}>
      {request && (
        <>
          <h2 className="mb-2 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <PackageX size={20} className="text-slate-500" /> Mark as Unsold
          </h2>
          <p className="text-sm text-slate-600">
            The deal for <span className="font-medium text-slate-900">{request.name}</span> could not be closed. The
            vacancy is taken down, no teacher is booked and no revenue is recorded.
          </p>

          <label htmlFor="unsold-reason" className="mb-1 mt-4 block text-sm font-medium text-slate-700">
            Reason <span className="text-red-500">*</span>
          </label>
          <textarea
            id="unsold-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            maxLength={1000}
            disabled={busy}
            placeholder="e.g. The parent found a tutor themselves"
            className={textareaClass}
          />
          {touched && !reason.trim() && <p className="mt-1 text-xs text-red-600">Give a reason.</p>}

          <Buttons
            busy={busy}
            onCancel={onClose}
            onConfirm={() => (reason.trim() ? onConfirm(reason.trim()) : setTouched(true))}
            confirmLabel="Mark as Unsold"
            confirmClass="bg-slate-900 hover:bg-slate-800"
          />
        </>
      )}
    </Shell>
  );
}

/** Declines a paid booking under review; the request goes back to vacant. */
export function DeclineBookingDialog({
  request,
  busy,
  onClose,
  onConfirm,
}: {
  request: ParentProfile | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: (note: string) => void;
}) {
  const [note, setNote] = useState("");
  useEffect(() => setNote(""), [request?._id]);
  const slip = request?.paymentSlip;
  return (
    <Shell open={!!request} busy={busy} onClose={onClose}>
      {request && (
        <>
          <h2 className="mb-2 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <XCircle size={20} className="text-red-600" /> Decline booking
          </h2>
          <p className="mb-4 text-sm text-slate-600">
            <span className="font-medium text-slate-900">{request.name}</span> will go back to{" "}
            <span className="font-medium">vacant</span> so other teachers can apply.{" "}
            <span className="font-medium text-slate-900">{request.lockedBy?.name || "The teacher"}</span>{" "}won&apos;t see the
            parent&apos;s contact.
          </p>
          <div className="mb-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
            {/* Mirrors the notification in announceBookingDeclined (backend
                src/services/bookingReviewService.js) — keep in sync. */}
            <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-400">The teacher will be told</p>
            <p className="text-sm font-medium text-slate-800">Booking declined</p>
            <p className="text-sm text-slate-700">
              We could not confirm your booking for this tuition.{" "}
              {slip?.paymentAmount ? `Your payment of Rs. ${slip.paymentAmount} will be refunded.` : "Any payment you made will be refunded."}
            </p>
          </div>
          <div className="mb-4 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <span>
              Declining doesn&apos;t send money back automatically. Refund
              {slip?.paymentAmount ? ` Rs. ${slip.paymentAmount}` : ""} to the teacher yourself
              {slip?.paymentRef ? ` (payment ref ${slip.paymentRef})` : ""}. Any coupon they used is given back.
            </span>
          </div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Internal note <span className="font-normal text-slate-400">(optional, never shown to the teacher)</span>
          </label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            maxLength={1000}
            disabled={busy}
            placeholder="e.g. Parent asked for a female tutor"
            className={textareaClass}
          />
          <Buttons
            busy={busy}
            onCancel={onClose}
            onConfirm={() => onConfirm(note.trim())}
            confirmLabel="Decline booking"
            confirmClass="bg-red-600 hover:bg-red-700"
          />
        </>
      )}
    </Shell>
  );
}

/**
 * Refunds the teacher directly (they asked by phone, not in the app): the
 * fee is deducted from revenue and the request reopens for other teachers.
 */
export function DirectRefundDialog({
  request,
  busy,
  onClose,
  onConfirm,
}: {
  request: ParentProfile | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  useEffect(() => setReason(""), [request?._id]);
  const paid = request?.payment?.payable || request?.paymentSlip?.paymentAmount || 0;
  return (
    <Shell open={!!request} busy={busy} onClose={onClose}>
      {request && (
        <>
          <h2 className="mb-2 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <RotateCcw size={20} className="text-red-600" /> Refund teacher
          </h2>
          <p className="text-sm text-slate-600">
            Refunding <span className="font-medium text-slate-900">{request.assignedTeacher?.name || "the teacher"}</span> for{" "}
            <span className="font-medium text-slate-900">{request.name}</span> deducts{" "}
            <span className="font-semibold text-red-700">{formatRs(paid)}</span>{" "}from revenue today and resets the request to
            vacant — teachers are notified like a new request.
          </p>
          <label className="mb-1 mt-4 block text-sm font-medium text-slate-700">
            Reason <span className="text-red-500">*</span>
          </label>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            maxLength={1000}
            disabled={busy}
            placeholder="e.g. Teacher requested cancellation by phone"
            className={textareaClass}
          />
          <Buttons
            busy={busy}
            onCancel={onClose}
            onConfirm={() => onConfirm(reason.trim())}
            confirmLabel="Refund & make vacant"
            confirmClass="bg-red-600 hover:bg-red-700"
            disabled={!reason.trim()}
          />
        </>
      )}
    </Shell>
  );
}
