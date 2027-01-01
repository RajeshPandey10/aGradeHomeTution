"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Modal } from "@/components/admin/Modal";
import { useToast } from "@/hooks/useToast";
import { getErrorMessage } from "@/lib/errors";
import { emptyLabels, labelService, missingLabels, type TeacherLabels } from "@/services/labelService";
import { GenderQualityFields, LocationFields, useLabelLists } from "./LabelFields";

export const secondaryButton =
  "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";
export const primaryButton =
  "inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40";

/** Puts labels on a teacher at any time, e.g. one verified before labels existed. */
export function TeacherLabelsModal({
  teacher,
  onClose,
  onSaved,
}: {
  teacher: { _id: string; name?: string; gender?: string | null; labels?: TeacherLabels | null } | null;
  onClose: () => void;
  onSaved: (labels: TeacherLabels) => void;
}) {
  const toast = useToast();
  const { lists, reload } = useLabelLists(!!teacher);
  const [value, setValue] = useState<TeacherLabels>(emptyLabels());
  const [step, setStep] = useState<1 | 2>(1);
  const [saving, setSaving] = useState(false);
  const id = teacher?._id;
  useEffect(() => {
    setStep(1);
    setValue({ ...emptyLabels(teacher?.gender), ...(teacher?.labels?.gender ? teacher.labels : {}) });
    // Only when another teacher is opened, not on every refresh of the same one
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const save = async () => {
    if (!teacher) return;
    setSaving(true);
    try {
      const { data } = await labelService.setForTeacher(teacher._id, value);
      toast.success("Labels saved");
      onSaved(data.labels);
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't save the labels"));
    } finally {
      setSaving(false);
    }
  };
  const missing = missingLabels(value);

  return (
    <Modal
      open={!!teacher}
      onClose={() => !saving && onClose()}
      title={`Labels: ${teacher?.name || "Teacher"}`}
      footer={
        <div className="flex items-center justify-between gap-3">
          {step === 2 ? (
            <button type="button" className={secondaryButton} onClick={() => setStep(1)} disabled={saving}>
              <ArrowLeft size={15} /> Back
            </button>
          ) : (
            <span className="text-sm text-slate-500">Step 1 of 2</span>
          )}
          {step === 1 ? (
            <button type="button" className={primaryButton} onClick={() => setStep(2)}>
              Location <ArrowRight size={15} />
            </button>
          ) : (
            <button
              type="button"
              className={primaryButton}
              onClick={save}
              disabled={saving || missing.length > 0}
              title={missing.length ? `Still needed: ${missing.join(", ")}` : undefined}
            >
              {saving ? "Saving…" : "Save labels"}
            </button>
          )}
        </div>
      }
    >
      {step === 1 ? (
        <GenderQualityFields lists={lists} value={value} onChange={setValue} />
      ) : (
        <>
          <p className="mb-2 text-sm font-medium text-slate-900">Where can they teach?</p>
          <LocationFields lists={lists} value={value.locations} onChange={(locations) => setValue((v) => ({ ...v, locations }))} onAdded={reload} />
          {missing.length > 0 && <p className="mt-3 text-sm text-amber-700">Still needed: {missing.join(", ")}</p>}
        </>
      )}
    </Modal>
  );
}
