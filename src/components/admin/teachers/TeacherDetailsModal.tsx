"use client";

import { useEffect, useState } from "react";
import {
  BadgeCheck,
  CircleSlash,
  FileText,
  History,
  Mail,
  MapPin,
  Pencil,
  Phone,
  RotateCcw,
  Tags,
  Trash2,
  UserRound,
  Wallet,
} from "lucide-react";
import { Modal } from "@/components/admin/Modal";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { DocumentView } from "@/components/admin/DocumentView";
import { LabelTags, useLabelLists } from "@/components/admin/labels/LabelFields";
import { TeacherLabelsModal } from "@/components/admin/labels/TeacherLabelsModal";
import { EmptyState, Loading, StatusBadge, TeacherAvatar } from "@/components/admin/UI";
import { useToast } from "@/hooks/useToast";
import { getErrorMessage } from "@/lib/errors";
import { getImageUrl } from "@/lib/image";
import { labelFor } from "@/lib/enums";
import { formatRs } from "@/lib/money";
import { formatShortDate, formatTime } from "@/lib/nepalTime";
import {
  teacherService,
  type TeacherHistoryResponse,
  type TeacherTuition,
  type TuitionOutcome,
} from "@/services/teacherService";
import { TeacherEditModal } from "./TeacherEditModal";

const OUTCOME_LABELS: Record<TuitionOutcome, string> = {
  active: "Teaching now",
  under_review: "Paid, awaiting review",
  applying: "Applying now",
  refunded: "Refunded",
  left: "Made vacant",
  cancelled: "Assignment ended",
  declined: "Booking declined",
  dropped: "Didn't complete",
  deleted: "Request deleted",
};

const OUTCOME_STATUS: Record<TuitionOutcome, string> = {
  active: "active",
  under_review: "under_review",
  applying: "applying",
  refunded: "refunded",
  left: "left",
  cancelled: "cancelled",
  declined: "declined",
  dropped: "dropped",
  deleted: "deleted",
};

function Info({ label, value }: { label: string; value?: React.ReactNode }) {
  if (value === undefined || value === null || value === "") return null;
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">{label}</p>
      <div className="mt-0.5 break-words text-sm text-slate-900">{value}</div>
    </div>
  );
}

function Stat({
  label,
  value,
  tone = "text-slate-900",
  icon: Icon,
}: {
  label: string;
  value: React.ReactNode;
  tone?: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-500">
        <Icon size={12} /> {label}
      </p>
      <p className={`mt-1 text-lg font-semibold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}

function TuitionRow({ t }: { t: TeacherTuition }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="py-2.5">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full cursor-pointer flex-col gap-1 text-left sm:flex-row sm:items-center sm:gap-3"
        aria-expanded={open}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium text-slate-900">{t.name || "Tuition"}</span>
          <span className="flex items-center gap-1 truncate text-xs text-slate-500">
            <MapPin size={11} className="shrink-0" />
            {(t.location || "—").split(",")[0]}
            {t.salary ? ` · Rs. ${t.salary}` : ""}
            {t.grade?.length ? ` · Grade ${t.grade.join(", ")}` : ""}
          </span>
        </span>
        <span className="flex shrink-0 flex-wrap items-center gap-1.5">
          {t.type && <StatusBadge status={t.type} kind="fulfillmentType" />}
          <StatusBadge status={OUTCOME_STATUS[t.outcome]} label={OUTCOME_LABELS[t.outcome]} />
          {t.paid !== 0 && <span className="text-xs font-semibold tabular-nums text-slate-700">{formatRs(t.paid)}</span>}
          <span className="text-xs text-slate-400">{t.lastAt ? formatShortDate(t.lastAt) : ""}</span>
        </span>
      </button>
      {open && (
        <ol className="mt-2 space-y-1.5 border-l border-slate-200 pl-3">
          {t.events.length === 0 && <li className="text-xs text-slate-500">No recorded steps.</li>}
          {t.events.map((e, i) => (
            <li key={i} className="text-xs text-slate-600">
              <span className="font-medium text-slate-800">{labelFor("lockAction", e.action)}</span> ·{" "}
              {formatShortDate(e.at)}, {formatTime(e.at)}
              {e.reason ? <span className="text-slate-500"> · {e.reason}</span> : null}
            </li>
          ))}
        </ol>
      )}
    </li>
  );
}

/**
 * Everything about one teacher: profile, documents, how their tuitions went
 * (successful, declined, refunded …) and — under History — every tuition
 * they've applied for or taught, with what became of it.
 *
 * Opened from the Teachers page and from a request's lock history.
 */
export function TeacherDetailsModal({
  userId,
  onClose,
  startWithHistory = false,
  onChanged,
}: {
  /** The teacher's user id; null closes the modal. */
  userId: string | null;
  onClose: () => void;
  startWithHistory?: boolean;
  /** After the teacher is edited, labelled or deleted. */
  onChanged?: () => void;
}) {
  const toast = useToast();
  const { lists } = useLabelLists(!!userId);
  const [dialog, setDialog] = useState<"edit" | "labels" | "delete" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [data, setData] = useState<TeacherHistoryResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"profile" | "history">("profile");
  const [doc, setDoc] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    setData(null);
    setError(null);
    setDoc(null);
    setDialog(null);
    setView(startWithHistory ? "history" : "profile");
    teacherService
      .history(userId)
      .then((res) => !cancelled && setData(res.data))
      .catch((err) => !cancelled && setError(getErrorMessage(err, "Couldn't load this teacher")));
    return () => {
      cancelled = true;
    };
  }, [userId, startWithHistory]);

  const profile = data?.profile;
  const teacher = data?.teacher;
  const name = profile?.name || teacher?.name || "Teacher";
  const phone = profile?.phone || teacher?.phoneNumber;
  const s = data?.stats;
  const patchProfile = (patch: Partial<NonNullable<TeacherHistoryResponse["profile"]>>) => {
    setData((d) => (d?.profile ? { ...d, profile: { ...d.profile, ...patch } } : d));
    onChanged?.();
  };
  const remove = async () => {
    if (!profile) return;
    setDeleting(true);
    try {
      await teacherService.delete(profile._id);
      toast.success("Teacher deleted");
      onChanged?.();
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to delete teacher"));
    } finally {
      setDeleting(false);
      setDialog(null);
    }
  };

  return (
    <>
    <Modal
      open={!!userId}
      onClose={onClose}
      size="wide"
      title={doc ? "Document" : view === "history" ? `History — ${name}` : "Teacher Details"}
    >
      {error ? (
        <EmptyState message={error} />
      ) : !data ? (
        <Loading />
      ) : doc ? (
        <DocumentView url={doc} onBack={() => setDoc(null)} />
      ) : (
        <div className="space-y-5 text-sm">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <TeacherAvatar name={name} src={getImageUrl(profile?.profilePicture)} size={64} />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-semibold text-slate-900">{name}</h3>
                {profile?.status && <StatusBadge status={profile.status} kind="teacherStatus" />}
                <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                  Online:
                  <StatusBadge status={profile?.onlineTeaching?.status || "not_submitted"} kind="onlineTeachingStatus" />
                </span>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-600">
                {phone && (
                  <a href={`tel:${phone}`} className="inline-flex items-center gap-1 hover:text-blue-600">
                    <Phone size={13} /> {phone}
                  </a>
                )}
                {teacher?.email && (
                  <a href={`mailto:${teacher.email}`} className="inline-flex items-center gap-1 hover:text-blue-600">
                    <Mail size={13} /> {teacher.email}
                  </a>
                )}
                {teacher?.createdAt && <span className="text-xs text-slate-400">Joined {formatShortDate(teacher.createdAt)}</span>}
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              {profile &&
                [
                  { label: "Edit", icon: Pencil, open: "edit" as const },
                  { label: "Labels", icon: Tags, open: "labels" as const },
                ].map((b) => (
                  <button
                    key={b.label}
                    type="button"
                    onClick={() => setDialog(b.open)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <b.icon size={15} /> {b.label}
                  </button>
                ))}
              <button
                type="button"
                onClick={() => setView(view === "history" ? "profile" : "history")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                  view === "history" ? "bg-slate-900 text-white hover:bg-slate-800" : "bg-blue-600 text-white hover:bg-blue-700"
                }`}
              >
                {view === "history" ? <UserRound size={15} /> : <History size={15} />}
                {view === "history" ? "Profile" : "History"}
              </button>
            </div>
          </div>

          {s && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <Stat label="Successful tuitions" value={s.successful} tone="text-emerald-700" icon={BadgeCheck} />
              <Stat label="Teaching now" value={s.active} icon={UserRound} />
              <Stat label="Rejected bookings" value={s.declined} tone={s.declined ? "text-red-700" : "text-slate-900"} icon={CircleSlash} />
              <Stat label="Refunded" value={s.refunded} tone={s.refunded ? "text-amber-700" : "text-slate-900"} icon={RotateCcw} />
              <Stat label="Made vacant" value={s.left} icon={RotateCcw} />
              <Stat label="Success rate" value={s.successRate === null ? "—" : `${s.successRate}%`} icon={BadgeCheck} />
              <Stat label="Paid to aGrade" value={formatRs(s.totalPaid)} tone="text-emerald-700" icon={Wallet} />
              <Stat label="Still owes" value={formatRs(s.owed)} tone={s.owed ? "text-red-700" : "text-slate-900"} icon={Wallet} />
            </div>
          )}

          {view === "profile" ? (
            <>
              <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
                <Info label="Gender" value={profile?.gender} />
                <Info label="Address" value={profile?.address} />
                <Info label="Qualification" value={profile?.academicQualification} />
                <Info label="Experience" value={profile?.experience} />
                <div className="sm:col-span-2">
                  <Info label="About" value={profile?.about} />
                </div>
                {s && s.postPayments > 0 && (
                  <div className="sm:col-span-2">
                    <Info
                      label="Post payments"
                      value={`${s.postPayments} · ${s.postConverted} converted · ${s.postPending} pending · ${s.postRejected} rejected · ${s.postBlacklisted} blacklisted`}
                    />
                  </div>
                )}
              </div>
              {profile?.status === "rejected" && profile.rejectionReason && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3">
                  <Info label="Profile rejected" value={profile.rejectionReason} />
                  {profile.rejectionRemarks && <p className="mt-1 text-red-700">{profile.rejectionRemarks}</p>}
                </div>
              )}
              {(profile?.cv || profile?.identification?.length) && (
                <div className="flex flex-wrap gap-2">
                  {profile?.cv && (
                    <button type="button" onClick={() => setDoc(profile.cv!)} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-blue-600 hover:bg-blue-50">
                      <FileText size={14} /> View CV
                    </button>
                  )}
                  {profile?.identification?.map((url, i) => (
                    <button key={url} type="button" onClick={() => setDoc(url)} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-blue-600 hover:bg-blue-50">
                      <FileText size={14} /> ID {i + 1}
                    </button>
                  ))}
                </div>
              )}
              {profile && (
                <div>
                  <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">Labels (admins only)</p>
                  <LabelTags labels={profile.labels} lists={lists} />
                  {!profile.labels && <span className="text-sm text-slate-400">No labels yet</span>}
                </div>
              )}
              {profile && onChanged && (
                <button
                  type="button"
                  onClick={() => setDialog("delete")}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50"
                >
                  <Trash2 size={15} /> Delete teacher
                </button>
              )}
              {!profile && <p className="text-slate-500">This teacher hasn&apos;t submitted a profile.</p>}
            </>
          ) : (
            <div>
              <p className="mb-2 text-xs text-slate-500">
                Every tuition {name} applied for or taught, newest first. Tap one to see its steps.
              </p>
              {data.tuitions.length === 0 ? (
                <EmptyState message="No tuitions yet" />
              ) : (
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-3">
                  {data.tuitions.map((t) => (
                    <TuitionRow key={`${t._id}`} t={t} />
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
    <TeacherEditModal
      teacher={dialog === "edit" && profile ? profile : null}
      onClose={() => setDialog(null)}
      onSaved={({ user: _user, ...saved }) => patchProfile(saved)}
    />
    <TeacherLabelsModal
      teacher={dialog === "labels" && profile ? profile : null}
      onClose={() => setDialog(null)}
      onSaved={(labels) => patchProfile({ labels })}
    />
    <ConfirmDialog
      open={dialog === "delete"}
      onClose={() => !deleting && setDialog(null)}
      onConfirm={remove}
      title="Delete Teacher"
      message={`Delete "${name}"? Their profile, account and all associated data are removed for good.`}
      confirmLabel="Delete"
      confirmColor="red"
      loading={deleting}
    />
    </>
  );
}
