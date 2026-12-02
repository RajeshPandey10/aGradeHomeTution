"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, BadgeCheck, Loader2, RotateCcw, XCircle } from "lucide-react";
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

/** Vacant → fulfilled outside the app ("unsold"), with any revenue collected. */
export function MarkFulfilledDialog({
  request,
  busy,
  onClose,
  onConfirm,
}: {
  request: ParentProfile | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: (body: { reason: string; revenueCollected: boolean; amount?: number }) => void;
}) {
  const [reason, setReason] = useState("");
  const [collected, setCollected] = useState<boolean | null>(null);
  const [amount, setAmount] = useState("");
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    setReason("");
    setCollected(null);
    setAmount("");
    setTouched(false);
  }, [request?._id]);

  const amountNum = Number(amount);
  const errors = {
    reason: !reason.trim() ? "Give a reason." : "",
    collected: collected === null ? "Choose Yes or No." : "",
    amount: collected && (!amount || !Number.isFinite(amountNum) || amountNum <= 0) ? "Enter the amount collected." : "",
  };
  const valid = !errors.reason && !errors.collected && !errors.amount;

  return (
    <Shell open={!!request} busy={busy} onClose={onClose}>
      {request && (
        <>
          <h2 className="mb-2 flex items-center gap-2 text-lg font-semibold text-slate-900">
            <BadgeCheck size={20} className="text-emerald-600" /> Mark fulfilled
          </h2>
          <p className="text-sm text-slate-600">
            Close <span className="font-medium text-slate-900">{request.name}</span>{" "}as fulfilled outside the app. No teacher
            is booked through aGrade, so it&apos;s recorded with the remark <span className="font-semibold">Unsold</span>. Teachers
            stop seeing it.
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
            placeholder="e.g. Parent found a tutor through our phone line"
            className={textareaClass}
          />
          {touched && errors.reason && <p className="mt-1 text-xs text-red-600">{errors.reason}</p>}

          <p className="mb-1.5 mt-4 text-sm font-medium text-slate-700">
            Revenue collected? <span className="text-red-500">*</span>
          </p>
          <div className="grid grid-cols-2 gap-2">
            {[
              { value: true, label: "Yes" },
              { value: false, label: "No" },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                disabled={busy}
                onClick={() => setCollected(opt.value)}
                aria-pressed={collected === opt.value}
                className={`cursor-pointer rounded-lg border-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
                  collected === opt.value
                    ? opt.value
                      ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                      : "border-slate-500 bg-slate-50 text-slate-800"
                    : "border-slate-200 text-slate-600 hover:border-slate-300"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {touched && errors.collected && <p className="mt-1 text-xs text-red-600">{errors.collected}</p>}

          {collected && (
            <div className="mt-4">
              <label className="mb-1 block text-sm font-medium text-slate-700">
                How much? <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">Rs.</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  value={amount}
                  disabled={busy}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 py-2.5 pl-10 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {amountNum > 0 ? `${formatRs(amountNum)} will be added to total revenue (Unsold).` : "Added to total revenue (Unsold)."}
              </p>
              {touched && errors.amount && <p className="mt-1 text-xs text-red-600">{errors.amount}</p>}
            </div>
          )}

          <Buttons
            busy={busy}
            onCancel={onClose}
            onConfirm={() => {
              setTouched(true);
              if (valid) onConfirm({ reason: reason.trim(), revenueCollected: !!collected, ...(collected ? { amount: amountNum } : {}) });
            }}
            confirmLabel="Mark fulfilled"
            confirmClass="bg-emerald-600 hover:bg-emerald-700"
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
            <p className="text-sm font-medium text-slate-800">Booking not confirmed</p>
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
