"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle, FileText, Pencil, XCircle } from "lucide-react";
import { Modal } from "@/components/admin/Modal";
import { ActionButtonSolid, StatusBadge, TeacherAvatar } from "@/components/admin/UI";
import { DocumentView } from "@/components/admin/DocumentView";
import { GenderQualityFields, LocationFields, useLabelLists } from "@/components/admin/labels/LabelFields";
import { primaryButton, secondaryButton } from "@/components/admin/labels/TeacherLabelsModal";
import { getImageUrl } from "@/lib/image";
import { formatShortDate } from "@/lib/nepalTime";
import { emptyLabels, missingLabels, type TeacherLabels } from "@/services/labelService";
import type { TeacherProfile } from "@/services/teacherService";

/**
 * A teacher's profile and the decision on it, in two screens: the profile
 * with its gender and quality labels, then the locations with Reject and
 * Approve. Approving needs a label of every kind.
 */
export function TeacherReviewModal({
  teacher,
  busy,
  onClose,
  onEdit,
  onReject,
  onApprove,
  onSendForReview,
  onSaveLabels,
}: {
  teacher: TeacherProfile | null;
  busy: boolean;
  onClose: () => void;
  onEdit: (t: TeacherProfile) => void;
  onReject: (t: TeacherProfile) => void;
  onApprove: (t: TeacherProfile, labels: TeacherLabels) => void;
  onSendForReview: (t: TeacherProfile) => void;
  onSaveLabels: (t: TeacherProfile, labels: TeacherLabels) => void;
}) {
  const { lists, reload } = useLabelLists(!!teacher);
  const [labels, setLabels] = useState<TeacherLabels>(emptyLabels());
  const [step, setStep] = useState<1 | 2>(1);
  const [doc, setDoc] = useState<string | null>(null);
  const id = teacher?._id;
  useEffect(() => {
    setStep(1);
    setDoc(null);
    setLabels({
      gender: teacher?.labels?.gender || teacher?.gender || null,
      quality: teacher?.labels?.quality || [],
      locations: teacher?.labels?.locations || [],
    });
    // Only when another teacher is opened, not on every refresh of the same one
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!teacher) return null;
  const t = teacher;
  const name = t.name || t.user?.name || "Teacher";
  const missing = missingLabels(labels);
  const decidable = t.status === "in_review" || t.status === "rejected";
  const again = t.status === "rejected";
  const details: [string, string | undefined][] = [
    ["Phone", t.phone || t.user?.phoneNumber],
    ["Email", t.user?.email],
    ["Gender", t.gender],
    ["Address", t.address],
    ["Qualification", t.academicQualification],
    ["Experience", t.experience],
  ];

  const footer = doc ? undefined : step === 1 ? (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={secondaryButton} onClick={() => onEdit(t)} disabled={busy}>
        <Pencil size={15} /> Edit
      </button>
      <div className="ml-auto flex gap-2">
        {t.status === "unverified" && (
          <button type="button" className={secondaryButton} onClick={() => onSendForReview(t)} disabled={busy}>
            Send for review
          </button>
        )}
        <button type="button" className={primaryButton} onClick={() => setStep(2)}>
          Location <ArrowRight size={15} />
        </button>
      </div>
    </div>
  ) : (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={secondaryButton} onClick={() => setStep(1)} disabled={busy}>
        <ArrowLeft size={15} /> Back
      </button>
      <div className="ml-auto flex gap-2">
        <button type="button" className={secondaryButton} onClick={onClose} disabled={busy}>
          Close
        </button>
        {decidable ? (
          <>
            <ActionButtonSolid icon={XCircle} label={again ? "Re-reject" : "Reject"} color="red" onClick={() => onReject(t)} disabled={busy} />
            <ActionButtonSolid
              icon={CheckCircle}
              label={again ? "Re-approve" : "Approve"}
              color="emerald"
              onClick={() => onApprove(t, labels)}
              disabled={busy || missing.length > 0}
            />
          </>
        ) : (
          <button type="button" className={primaryButton} onClick={() => onSaveLabels(t, labels)} disabled={busy || (t.status === "verified" && missing.length > 0)}>
            Save labels
          </button>
        )}
      </div>
    </div>
  );

  return (
    <Modal open onClose={onClose} title={doc ? "Document" : step === 1 ? "Teacher verification" : `Location: ${name}`} size="lg" footer={footer}>
      {doc ? (
        <DocumentView url={doc} onBack={() => setDoc(null)} />
      ) : step === 2 ? (
        <div>
          <p className="mb-2 text-sm font-medium text-slate-900">
            Where can they teach? <span className="font-normal text-slate-500">choose every place that fits</span>
          </p>
          <LocationFields lists={lists} value={labels.locations} onChange={(locations) => setLabels((v) => ({ ...v, locations }))} onAdded={reload} />
          {missing.length > 0 && decidable && (
            <p className="mt-4 text-sm text-amber-700">Needed before approving: {missing.join(", ")}</p>
          )}
        </div>
      ) : (
        <div className="space-y-5 text-sm">
          <div className="flex items-center gap-4">
            <button
              type="button"
              disabled={!t.profilePicture}
              onClick={() => t.profilePicture && setDoc(t.profilePicture)}
              title={t.profilePicture ? "View full photo" : undefined}
              className="cursor-zoom-in rounded-full disabled:cursor-default"
            >
              <TeacherAvatar name={name} src={t.profilePicture ? getImageUrl(t.profilePicture) : null} size={60} />
            </button>
            <div className="min-w-0">
              <h3 className="truncate text-lg font-semibold text-slate-900">{name}</h3>
              <div className="mt-0.5 flex flex-wrap items-center gap-2">
                <StatusBadge status={t.status} kind="teacherStatus" />
                {t.createdAt && <span className="text-slate-500">Submitted {formatShortDate(t.createdAt)}</span>}
                {!t.profilePicture && <span className="text-slate-500">No photo</span>}
              </div>
            </div>
          </div>

          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
            {details.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-slate-500">{label}</dt>
                <dd className="break-words text-slate-900">{value || "—"}</dd>
              </div>
            ))}
            {t.about && (
              <div className="sm:col-span-2">
                <dt className="text-slate-500">About</dt>
                <dd className="whitespace-pre-wrap break-words text-slate-900">{t.about}</dd>
              </div>
            )}
          </dl>

          <div className="flex flex-wrap gap-2">
            {[...(t.cv ? [{ label: "CV", url: t.cv }] : []), ...(t.identification || []).map((url, i) => ({ label: `ID ${i + 1}`, url }))].map((f) => (
              <button
                key={f.label}
                type="button"
                onClick={() => setDoc(f.url)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 font-medium text-blue-700 hover:bg-blue-50"
              >
                <FileText size={14} /> {f.label}
              </button>
            ))}
          </div>

          {t.status === "rejected" && t.rejectionReason && (
            <div className="rounded-lg bg-red-50 p-3 text-red-800">
              <p className="font-medium">Rejected{t.rejectedAt ? ` on ${formatShortDate(t.rejectedAt)}` : ""}: {t.rejectionReason}</p>
              {t.rejectionRemarks && <p className="mt-0.5">{t.rejectionRemarks}</p>}
            </div>
          )}

          <div className="border-t border-slate-200 pt-4">
            <GenderQualityFields lists={lists} value={labels} onChange={setLabels} />
          </div>
        </div>
      )}
    </Modal>
  );
}
