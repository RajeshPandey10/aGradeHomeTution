"use client";

import { memo } from "react";
import { StatusBadge } from "@/components/admin/UI";
import { liveDaysLeft } from "@/components/admin/post-payments/bits";
import { labelFor, type FulfillmentType } from "@/lib/enums";
import { formatDayCount } from "@/lib/nepalTime";
import { formatRs, formatRsCompact } from "@/lib/money";
import type { ParentProfile } from "@/services/parentService";

/** How a request was (or is being) paid for, or null when nobody has. */
export function typeOf(r: ParentProfile): FulfillmentType | null {
  if (r.status === "fulfilled") return r.fulfillmentType || "prepaid";
  // A paid booking waiting for review was paid in the app
  if (r.status === "under_review") return "prepaid";
  return null;
}

export const isPostpaid = (r: ParentProfile) => r.status === "fulfilled" && r.fulfillmentType === "postpaid";

export const hasPendingRefund = (r: ParentProfile) => !!r.refund?.requestedBy && !r.refund?.refundedBy;

/** Money the request has brought in, net of refunds (ledger + post payments). */
export const collectedFor = (r: ParentProfile) => r.revenue?.net ?? 0;

export interface PaymentStatus {
  /** Colour key for StatusBadge. */
  status: string;
  label: string;
  title?: string;
}

/**
 * The one-word payment state for the Payment status column: the post
 * payment's countdown or decision, Paid / Refund requested for pre and QR
 * payments, Awaiting review for a paid booking, Collected / No revenue for
 * an unsold request.
 */
export function paymentStatusOf(r: ParentProfile, today: string): PaymentStatus | null {
  if (r.status === "under_review") return { status: "awaiting_review", label: "Awaiting review" };
  if (r.status !== "fulfilled") return null;
  const type = r.fulfillmentType || "prepaid";
  if (type === "postpaid") {
    const pp = r.postPaymentInfo;
    if (!pp) return { status: "no_revenue", label: "Record deleted", title: "The post payment record was deleted" };
    if (pp.status !== "pending") return { status: pp.status, label: labelFor("postPaymentStatus", pp.status) };
    const left = liveDaysLeft(pp, today);
    if (left === null) return { status: "pending", label: "Pending" };
    if (left === 0) return { status: "due_today", label: "Due today" };
    return left < 0
      ? { status: "exceeded", label: `${formatDayCount(left)} exceeded`, title: `Due date passed ${formatDayCount(left)} ago` }
      : { status: "days_left", label: `${formatDayCount(left)} left`, title: `${formatDayCount(left)} left to pay` };
  }
  if (type === "unsold") {
    const m = r.manualFulfillment;
    return m?.revenueCollected && m.amount
      ? { status: "collected", label: `${formatRsCompact(m.amount)} collected`, title: `${formatRs(m.amount)} collected` }
      : { status: "no_revenue", label: "No revenue" };
  }
  if (hasPendingRefund(r)) return { status: "refund_requested", label: "Refund requested" };
  return { status: "settled", label: "Paid", title: r.paymentSlip?.paymentAmount ? `${formatRs(r.paymentSlip.paymentAmount)} paid` : undefined };
}

export const TypeBadge = memo(function TypeBadge({ r }: { r: ParentProfile }) {
  const type = typeOf(r);
  return type ? <StatusBadge status={type} kind="fulfillmentType" /> : <span className="text-slate-300">—</span>;
});

export const PaymentStatusBadge = memo(function PaymentStatusBadge({ r, today }: { r: ParentProfile; today: string }) {
  const ps = paymentStatusOf(r, today);
  if (!ps) return <span className="text-slate-300">—</span>;
  return (
    <span title={ps.title}>
      <StatusBadge status={ps.status} label={ps.label} />
    </span>
  );
});

/** The teacher on the request: assigned, paying (under review) or applying. */
export function teacherOf(r: ParentProfile) {
  if (r.assignedTeacher) return { user: r.assignedTeacher, state: "assigned" as const };
  // Assigned through a post payment to a teacher who has no account in the app
  const external = r.postPaymentInfo?.externalTeacher;
  if (external) return { user: { _id: "", name: external.name }, state: "assigned" as const };
  if (r.lockedBy && r.status === "under_review") return { user: r.lockedBy, state: "review" as const };
  if (r.lockedBy) return { user: r.lockedBy, state: "locked" as const };
  return null;
}
