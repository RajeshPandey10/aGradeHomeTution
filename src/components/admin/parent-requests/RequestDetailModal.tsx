"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  Copy,
  PackageX,
  BellRing,
  BookOpen,
  CheckCircle,
  Clock,
  DollarSign,
  ExternalLink,
  FileText,
  HandCoins,
  Lock,
  LockKeyhole,
  MapPin,
  Megaphone,
  Pencil,
  Percent,
  QrCode,
  RotateCcw,
  Trash2,
  User,
  UserCheck,
  XCircle,
} from "lucide-react";
import { Modal } from "@/components/admin/Modal";
import { describeStudents } from "@/components/admin/TuitionFields";
import { StatusBadge } from "@/components/admin/UI";
import { ReturnDaysBadge } from "@/components/admin/post-payments/bits";
import { useToast } from "@/hooks/useToast";
import { getImageUrl } from "@/lib/image";
import { labelFor } from "@/lib/enums";
import { copyText, fbPostText } from "@/lib/fbPost";
import { getErrorMessage } from "@/lib/errors";
import { formatRs } from "@/lib/money";
import { formatShortDate, formatTime } from "@/lib/nepalTime";
import { parentService, populatedUser, type ParentProfile } from "@/services/parentService";
import { PaymentStatusBadge, TypeBadge, hasPendingRefund, paymentStatusOf, typeOf } from "./requestBits";
import { formatVacancyId } from "@/lib/vacancy";
import {
  NotifyTeachersDialog,
  StopNotifyDialog,
  TeacherBroadcastPanel,
  describePlan,
  formatSpan,
  useTeacherBroadcast,
} from "./TeacherBroadcast";

export type RequestAction =
  | "approve"
  | "acceptBooking"
  | "declineBooking"
  | "postPay"
  | "qrPay"
  | "vacate"
  | "markUnsold"
  | "refund"
  | "edit"
  | "lockHistory"
  | "notificationLogs"
  | "delete"
  | "viewTeacher";

function DetailRow({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value?: string | number | null;
  icon?: React.ComponentType<{ size?: number; className?: string }>;
}) {
  if (!value && value !== 0) return null;
  return (
    <div>
      <span className="text-xs font-medium uppercase tracking-wider text-slate-400">{label}</span>
      <p className="mt-0.5 flex items-center gap-1.5 text-slate-900">
        {Icon && <Icon size={14} className="text-slate-400" />}
        {value}
      </p>
    </div>
  );
}

function SectionHeader({ title }: { title: string }) {
  return (
    <h3 className="border-b border-slate-200 pb-1 pt-3 text-xs font-semibold uppercase tracking-wider text-blue-600">{title}</h3>
  );
}

const TONES = {
  blue: "bg-blue-600 text-white hover:bg-blue-700",
  emerald: "bg-emerald-600 text-white hover:bg-emerald-700",
  red: "bg-red-600 text-white hover:bg-red-700",
  violet: "bg-violet-600 text-white hover:bg-violet-700",
  teal: "bg-teal-600 text-white hover:bg-teal-700",
  orange: "bg-orange-600 text-white hover:bg-orange-700",
  slate: "bg-slate-800 text-white hover:bg-slate-900",
  outline: "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
  danger: "border border-red-200 bg-white text-red-600 hover:bg-red-50",
} as const;

function ActionItem({
  icon: Icon,
  label,
  hint,
  tone,
  onClick,
  disabled,
}: {
  icon: React.ComponentType<{ size?: number }>;
  label: string;
  hint?: string;
  tone: keyof typeof TONES;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={hint}
      className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-left text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${TONES[tone]}`}
    >
      <Icon size={16} />
      <span className="min-w-0 flex-1">
        <span className="block">{label}</span>
        {hint && <span className="block text-[11px] font-normal opacity-80">{hint}</span>}
      </span>
    </button>
  );
}

/**
 * A parent request and everything an admin can do with it. The list shows
 * only a View button per row; approve, booking review, post-pay, QR pay,
 * notify all teachers, Unsold, Fb post, vacant, refund, edit, lock history,
 * notification logs and delete all live here.
 */
export function RequestDetailModal({
  request,
  today,
  busy,
  onClose,
  onAction,
}: {
  request: ParentProfile | null;
  today: string;
  busy: boolean;
  onClose: () => void;
  onAction: (action: RequestAction, request: ParentProfile, extra?: string) => void;
}) {
  const toast = useToast();
  const requestId = request?._id ?? null;
  // "Notify all teachers": its state is kept live while the request is open
  const [broadcastKey, setBroadcastKey] = useState(0);
  const { info: broadcastInfo } = useTeacherBroadcast(requestId, broadcastKey);
  const [dialog, setDialog] = useState<{ id: string; kind: "notify" | "stop" } | null>(null);
  const [broadcastBusy, setBroadcastBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  useEffect(() => setCopied(false), [requestId]);

  if (!request) return null;
  const r = request;
  const type = typeOf(r);
  const external = r.assignedTeacher ? null : r.postPaymentInfo?.externalTeacher;
  const assignable = r.status === "pending" || r.status === "vacant";
  const refundable =
    r.status === "fulfilled" && (type === "prepaid" || type === "qr") && !!r.assignedTeacher && !hasPendingRefund(r);
  const act = (action: RequestAction, extra?: string) => () => onAction(action, r, extra);

  const broadcast = broadcastInfo?.current || null;
  const broadcastRunning = broadcast?.status === "running";
  const notifyHint = broadcastRunning
    ? `Sending now · ${broadcast.sent} of ${broadcast.total}`
    : broadcastInfo
      ? `${broadcastInfo.plan.total} teachers, ${
          broadcastInfo.plan.batches <= 1 ? "all at once" : `in batches over ${formatSpan(broadcastInfo.plan.durationMs)}`
        }`
      : "Counting teachers…";
  const closeDialog = () => setDialog(null);

  const copyFbPost = async () => {
    if (await copyText(fbPostText(r))) {
      setCopied(true);
      toast.success("Facebook post copied");
    } else toast.error("The browser didn't allow copying");
  };

  const startBroadcast = async () => {
    setBroadcastBusy(true);
    try {
      const { data } = await parentService.notifyAllTeachers(r._id);
      const b = data.broadcast;
      const plan = {
        batches: b.totalBatches,
        batchSize: b.batchSize,
        intervalMs: b.intervalMs,
        durationMs: Math.max(b.totalBatches - 1, 0) * b.intervalMs,
      };
      toast.success(`Notifying ${b.total} teachers, ${describePlan(plan)}.`);
      setDialog(null);
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't start notifying the teachers"));
    } finally {
      setBroadcastBusy(false);
      setBroadcastKey((key) => key + 1);
    }
  };

  const stopBroadcast = async () => {
    setBroadcastBusy(true);
    try {
      const { data } = await parentService.stopTeacherBroadcast(r._id);
      toast.success(`Stopped. ${data.broadcast.sent} of ${data.broadcast.total} teachers were notified.`);
      setDialog(null);
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't stop it"));
    } finally {
      setBroadcastBusy(false);
      setBroadcastKey((key) => key + 1);
    }
  };

  return (
    <>
      <Modal open onClose={onClose} title={r.vacancyNo ? `Request ${formatVacancyId(r.vacancyNo)}` : "Request Details"} size="xl">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
          {/* Actions first on small screens, on the right on large ones */}
          <aside className="lg:order-2">
            <div className="space-y-2 lg:sticky lg:top-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Actions</p>
              {r.status === "pending" && (
                <ActionItem icon={CheckCircle} label="Approve & publish" hint="Teachers are notified" tone="emerald" onClick={act("approve")} disabled={busy} />
              )}
              {r.status === "under_review" && (
                <>
                  <ActionItem icon={UserCheck} label="Accept booking" hint="Teacher gets the parent's contact" tone="emerald" onClick={act("acceptBooking")} disabled={busy} />
                  <ActionItem icon={XCircle} label="Decline booking" hint="Request goes back to vacant" tone="red" onClick={act("declineBooking")} disabled={busy} />
                </>
              )}
              {assignable && (
                <>
                  <ActionItem icon={HandCoins} label="Post-pay" hint="Assign a teacher who pays later" tone="violet" onClick={act("postPay")} disabled={busy} />
                  <ActionItem icon={QrCode} label="QR pay" hint="Teacher prepaid by QR, not the app" tone="teal" onClick={act("qrPay")} disabled={busy} />
                </>
              )}
              {r.status === "vacant" && (
                <>
                  <ActionItem
                    icon={Megaphone}
                    label="Notify all teachers"
                    hint={notifyHint}
                    tone="orange"
                    onClick={() => setDialog({ id: r._id, kind: "notify" })}
                    disabled={busy || broadcastBusy || !broadcastInfo || broadcastRunning}
                  />
                  <ActionItem icon={PackageX} label="Unsold" hint="The deal could not be closed, no revenue" tone="slate" onClick={act("markUnsold")} disabled={busy} />
                  <ActionItem icon={copied ? Check : Copy} label="Fb post" hint={copied ? "Copied, ready to paste" : "Copy the text to the clipboard"} tone="outline" onClick={copyFbPost} />
                </>
              )}
              {r.status === "fulfilled" && (
                <ActionItem
                  icon={RotateCcw}
                  label="Vacant"
                  hint={hasPendingRefund(r) ? "Decide the refund request first" : "Reopen as a new request"}
                  tone="blue"
                  onClick={act("vacate")}
                  disabled={busy || hasPendingRefund(r)}
                />
              )}
              {refundable && (
                <ActionItem icon={RotateCcw} label="Refund teacher" hint="Deducts the fee from revenue" tone="danger" onClick={act("refund")} disabled={busy} />
              )}
              <div className="space-y-2 border-t border-slate-200 pt-2">
                <ActionItem icon={Pencil} label="Edit" tone="outline" onClick={act("edit")} disabled={busy} />
                <ActionItem icon={LockKeyhole} label="Lock history" tone="outline" onClick={act("lockHistory")} />
                <ActionItem icon={BellRing} label="Notification logs" tone="outline" onClick={act("notificationLogs")} />
                {r.status !== "under_review" && (
                  <ActionItem icon={Trash2} label="Delete" tone="danger" onClick={act("delete")} disabled={busy} />
                )}
              </div>
            </div>
          </aside>

          <div className="space-y-3 text-sm lg:order-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={r.status} kind="requestStatus" />
              {type && <TypeBadge r={r} />}
              {paymentStatusOf(r, today) && <PaymentStatusBadge r={r} today={today} />}
              {r.platformFeePercent != null && (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                  <Percent size={12} /> {r.platformFeePercent}% commission{r.commissionPercent != null && " (set for this request)"}
                </span>
              )}
              {r.createdAt && <span className="text-xs text-slate-400">Created {formatShortDate(r.createdAt)}, {formatTime(r.createdAt)}</span>}
            </div>

            {broadcast && <TeacherBroadcastPanel broadcast={broadcast} onStop={() => setDialog({ id: r._id, kind: "stop" })} />}

            {r.adminNote && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-800">
                  <Lock size={13} aria-hidden /> Admin note <span className="font-normal normal-case tracking-normal text-amber-700">· only admins see this</span>
                </p>
                <p className="mt-1 whitespace-pre-wrap text-[15px] text-slate-900">{r.adminNote}</p>
              </div>
            )}

            {r.revenue && (r.revenue.net !== 0 || r.revenue.refunded !== 0) && (
              <div className="grid grid-cols-3 gap-2 rounded-xl border border-emerald-100 bg-emerald-50/60 p-3">
                <DetailRow label="Brought in" value={formatRs(r.revenue.income + r.revenue.postpaid)} />
                <DetailRow label="Refunded" value={formatRs(r.revenue.refunded)} />
                <DetailRow label="Net revenue" value={formatRs(r.revenue.net)} />
              </div>
            )}

            {r.status === "under_review" && (
              <div className="space-y-3 rounded-lg border border-orange-200 bg-orange-50 p-4">
                <div className="flex items-start gap-2.5">
                  <UserCheck size={18} className="mt-0.5 shrink-0 text-orange-600" />
                  <div>
                    <p className="font-semibold text-orange-900">Booking awaiting your review</p>
                    <p className="mt-0.5 text-orange-800">
                      <span className="font-medium">{r.lockedBy?.name || "A teacher"}</span>{" "}paid
                      {r.paymentSlip?.paymentAmount ? ` Rs. ${r.paymentSlip.paymentAmount}` : ""}
                      {r.paymentSlip?.paidAt ? ` on ${formatShortDate(r.paymentSlip.paidAt)}, ${formatTime(r.paymentSlip.paidAt)}` : ""} to
                      book this tuition. Check their profile against the requirements below.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <DetailRow label="Teacher" value={r.lockedBy?.name} icon={User} />
                  <DetailRow label="Email" value={r.lockedBy?.email} />
                  <DetailRow label="Phone" value={r.lockedBy?.phoneNumber || r.teacherProfile?.phone || "Not provided"} />
                </div>
                <div className="flex flex-wrap gap-3">
                  {r.lockedBy?._id && (
                    <button type="button" onClick={act("viewTeacher", r.lockedBy._id)} className="cursor-pointer text-sm font-medium text-blue-600 hover:underline">
                      View teacher&apos;s profile &amp; history
                    </button>
                  )}
                  {r.teacherProfile?.cv && (
                    <a href={getImageUrl(r.teacherProfile.cv)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline">
                      <FileText size={14} /> View CV <ExternalLink size={12} />
                    </a>
                  )}
                </div>
              </div>
            )}

            {hasPendingRefund(r) && (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                <p className="text-sm text-amber-800">
                  <AlertTriangle size={14} className="-mt-0.5 mr-1.5 inline" />
                  {populatedUser(r.refund?.requestedBy)?.name || "The teacher"} asked for a refund. Decide it on the Refunds page.
                </p>
                <Link href="/admin/refunds" className="shrink-0 rounded-lg border border-amber-300 px-3 py-1.5 text-xs font-medium text-amber-700 hover:bg-amber-100">
                  Go to Refunds
                </Link>
              </div>
            )}

            <SectionHeader title="Tuition Details" />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <DetailRow label="Vacancy ID" value={formatVacancyId(r.vacancyNo) || undefined} />
              <DetailRow label="Name" value={r.name} icon={User} />
              <DetailRow label="Phone" value={r.phone} />
              <DetailRow label="Location" value={r.location} icon={MapPin} />
              <DetailRow label="Salary" value={r.salary ? `Rs. ${r.salary}` : undefined} icon={DollarSign} />
              <DetailRow label="Duration" value={labelFor("duration", r.duration)} icon={Clock} />
              <DetailRow label="Tuition Type" value={labelFor("tuitionType", r.tuitionType)} />
              <DetailRow label="Days Per Week" value={r.daysPerWeek} />
              <DetailRow label="Number of Days" value={r.numberOfDays} />
              <DetailRow label="Teacher Gender" value={labelFor("teacherGender", r.teacherGender)} />
              <DetailRow label="Number of Students" value={r.numberOfStudents} />
            </div>
            {describeStudents(r).map((student, i, all) => (
              <div key={i} className="rounded-lg bg-slate-50 p-3">
                {all.length > 1 && <p className="mb-2 text-xs font-semibold text-slate-700">Student {i + 1}</p>}
                <DetailRow label="Subjects" value={student.subjects} icon={BookOpen} />
                <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <DetailRow label="Board" value={student.board} />
                  <DetailRow label="Level" value={student.level} />
                  <DetailRow label="Grade" value={student.grade} />
                  <DetailRow label="Medium" value={student.medium} />
                </div>
              </div>
            ))}
            <DetailRow label="Time Slots" value={r.timeSlots?.map((s) => `${s.start}-${s.end}`).join(", ")} />
            <DetailRow label="Requirements" value={r.requirements} />

            {r.parent && (
              <>
                <SectionHeader title="Parent Info" />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <DetailRow label="Name" value={r.parent.name} icon={User} />
                  <DetailRow label="Email" value={r.parent.email} />
                  <DetailRow label="Phone" value={r.parent.phoneNumber || "Not provided"} />
                </div>
              </>
            )}

            {r.assignedTeacher && (
              <>
                <SectionHeader title="Assigned Teacher" />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <DetailRow label="Name" value={r.assignedTeacher.name} icon={User} />
                  <DetailRow label="Email" value={r.assignedTeacher.email} />
                  <DetailRow label="Phone" value={r.assignedTeacher.phoneNumber || r.teacherProfile?.phone || "Not provided"} />
                </div>
                <button type="button" onClick={act("viewTeacher", r.assignedTeacher._id)} className="cursor-pointer text-sm font-medium text-blue-600 hover:underline">
                  View teacher&apos;s profile &amp; history
                </button>
              </>
            )}

            {external && (
              <>
                <SectionHeader title="Assigned Teacher" />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <DetailRow label="Name" value={external.name} icon={User} />
                  <DetailRow label="Phone" value={external.phone || "Not provided"} />
                  <DetailRow label="Address" value={external.address} icon={MapPin} />
                </div>
                <p className="text-xs text-slate-500">Not registered in the app. Their documents are on the post payment.</p>
              </>
            )}

            {r.status === "fulfilled" && type === "postpaid" && (
              <>
                <SectionHeader title="Post Payment" />
                <div className="flex flex-col gap-3 rounded-lg border border-violet-200 bg-violet-50 p-4 sm:flex-row sm:items-center">
                  {r.postPaymentInfo ? (
                    <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4">
                      <DetailRow label="Status" value={labelFor("postPaymentStatus", r.postPaymentInfo.status)} />
                      <DetailRow label="Source" value={r.postPaymentInfo.source} />
                      <DetailRow label="Commission" value={`${r.postPaymentInfo.commissionPercent}% · ${formatRs(r.postPaymentInfo.commissionAmount)}`} />
                      <div>
                        <span className="text-xs font-medium uppercase tracking-wider text-slate-400">Return days</span>
                        <div className="mt-0.5">
                          <ReturnDaysBadge pp={r.postPaymentInfo} today={today} />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="flex-1 text-sm text-violet-800">Assigned through a post payment whose record has since been deleted.</p>
                  )}
                  <Link href="/admin/post-payments" className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-violet-300 px-3 py-1.5 text-xs font-medium text-violet-700 hover:bg-violet-100">
                    <HandCoins size={13} /> Open Post Payments
                  </Link>
                </div>
              </>
            )}

            {r.status === "fulfilled" && type === "unsold" && r.manualFulfillment && (
              <>
                <SectionHeader title="Unsold" />
                <div className="grid grid-cols-1 gap-3 rounded-lg border border-stone-200 bg-stone-50 p-4 sm:grid-cols-3">
                  <DetailRow label="Reason" value={r.manualFulfillment.reason} />
                  {r.manualFulfillment.revenueCollected && (
                    <DetailRow label="Revenue collected" value={formatRs(r.manualFulfillment.amount)} />
                  )}
                  <DetailRow
                    label="Marked"
                    value={r.manualFulfillment.at ? `${formatShortDate(r.manualFulfillment.at)}, ${formatTime(r.manualFulfillment.at)}${typeof r.manualFulfillment.by === "object" && r.manualFulfillment.by?.name ? ` · ${r.manualFulfillment.by.name}` : ""}` : undefined}
                  />
                </div>
              </>
            )}

            {r.status === "fulfilled" && type === "qr" && (
              <>
                <SectionHeader title="QR Payment" />
                <div className="grid grid-cols-1 gap-3 rounded-lg border border-teal-200 bg-teal-50 p-4 sm:grid-cols-2">
                  <DetailRow label="Amount paid" value={r.paymentSlip?.paymentAmount != null ? formatRs(r.paymentSlip.paymentAmount) : undefined} icon={DollarSign} />
                  <DetailRow label="Paid on" value={r.paymentSlip?.paidAt ? `${formatShortDate(r.paymentSlip.paidAt)}, ${formatTime(r.paymentSlip.paidAt)}` : undefined} />
                  <DetailRow label="Reference" value={r.paymentSlip?.paymentRef} />
                  <DetailRow label="Note" value={r.qrPayment?.note} />
                  {r.qrPayment?.proof?.url && (
                    <a href={getImageUrl(r.qrPayment.proof.url)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:underline">
                      <FileText size={14} /> View payment screenshot <ExternalLink size={12} />
                    </a>
                  )}
                </div>
              </>
            )}

            {r.status === "fulfilled" && type === "prepaid" && r.payment && r.payment.grossAmount > 0 && (
              <>
                <SectionHeader title="Payment" />
                <div className="grid grid-cols-1 gap-3 rounded-lg bg-slate-50 p-4 sm:grid-cols-2">
                  <DetailRow label="Gross Amount" value={`Rs. ${r.payment.grossAmount}`} icon={DollarSign} />
                  <DetailRow label={`Platform Fee (${r.payment.percentage}%)`} value={`Rs. ${r.payment.payable}`} />
                  {r.payment.couponCode && <DetailRow label="Coupon" value={`${r.payment.couponCode} (${r.payment.couponType} ${r.payment.couponValue})`} />}
                  <DetailRow label="Teacher Net Amount" value={`Rs. ${r.payment.total}`} />
                  <DetailRow label="Medium" value={r.paymentSlip?.medium} />
                  <DetailRow label="Reference" value={r.paymentSlip?.paymentRef} />
                  <DetailRow label="Paid At" value={r.paymentSlip?.paidAt ? `${formatShortDate(r.paymentSlip.paidAt)}, ${formatTime(r.paymentSlip.paidAt)}` : undefined} />
                </div>
              </>
            )}

            {r.lockedBy && r.status === "ongoing" && (
              <>
                <SectionHeader title="Currently Applying" />
                <div className="rounded-lg bg-purple-50 p-3">
                  <DetailRow label="Teacher" value={`${r.lockedBy.name} (${r.lockedBy.email})`} />
                </div>
              </>
            )}
          </div>
        </div>
      </Modal>
      <NotifyTeachersDialog
        request={dialog?.kind === "notify" && dialog.id === r._id && r.status === "vacant" ? r : null}
        info={broadcastInfo}
        busy={broadcastBusy}
        onClose={closeDialog}
        onConfirm={startBroadcast}
      />
      <StopNotifyDialog
        broadcast={dialog?.kind === "stop" && dialog.id === r._id && broadcastRunning ? broadcast : null}
        busy={broadcastBusy}
        onClose={closeDialog}
        onConfirm={stopBroadcast}
      />
    </>
  );
}
