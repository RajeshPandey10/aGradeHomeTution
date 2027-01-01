"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/admin/Modal";
import { Field, inputClass } from "@/components/admin/TuitionFields";
import { AgreementDrop } from "@/components/admin/post-payments/AgreementDrop";
import { primaryButton, secondaryButton } from "@/components/admin/labels/TeacherLabelsModal";
import { useToast } from "@/hooks/useToast";
import { getErrorMessage } from "@/lib/errors";
import { teacherService, type TeacherProfile } from "@/services/teacherService";

const TEXT_FIELDS = ["name", "phone", "gender", "address", "academicQualification", "experience", "about"] as const;
type TextField = (typeof TEXT_FIELDS)[number];
type Form = Record<TextField, string>;
type EditableTeacher = Pick<TeacherProfile, "_id" | "cv" | "identification" | TextField>;

const MAX_BYTES = 5 * 1024 * 1024;

/** An admin's correction of a teacher's details, CV and identification. */
export function TeacherEditModal({
  teacher,
  onClose,
  onSaved,
}: {
  teacher: EditableTeacher | null;
  onClose: () => void;
  onSaved: (profile: TeacherProfile) => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState<Form | null>(null);
  const [cv, setCv] = useState<File | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [ids, setIds] = useState<(File | null)[]>([null, null]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setForm(teacher ? (Object.fromEntries(TEXT_FIELDS.map((k) => [k, teacher[k] || ""])) as Form) : null);
    setCv(null);
    setPhoto(null);
    setIds([null, null]);
    setError("");
  }, [teacher]);

  const set = (key: TextField) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => (f ? { ...f, [key]: e.target.value } : f));

  const save = async () => {
    if (!teacher || !form) return;
    const changed = Object.fromEntries(
      TEXT_FIELDS.filter((k) => form[k].trim() !== (teacher[k] || "").trim()).map((k) => [k, form[k].trim()]),
    );
    const identification = ids.filter((f): f is File => !!f);
    if (!form.name.trim()) return setError("Enter the teacher's name.");
    if ([cv, photo, ...identification].some((f) => f && f.size > MAX_BYTES)) return setError("Each file can be up to 5 MB.");
    if (!Object.keys(changed).length && !cv && !photo && !identification.length) return onClose();
    setSaving(true);
    try {
      const { data } = await teacherService.edit(teacher._id, { ...changed, cv, profilePicture: photo, identification });
      toast.success("Teacher details saved");
      onSaved(data);
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't save the teacher's details"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={!!teacher}
      onClose={() => !saving && onClose()}
      title="Edit teacher"
      size="lg"
      footer={
        <div className="flex items-center justify-end gap-3">
          {error && <p className="mr-auto text-sm text-red-600">{error}</p>}
          <button type="button" className={secondaryButton} onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="button" className={primaryButton} onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      }
    >
      {form && teacher && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Name">
              <input className={inputClass()} value={form.name} onChange={set("name")} />
            </Field>
            <Field label="Phone">
              <input className={inputClass()} value={form.phone} onChange={set("phone")} inputMode="tel" />
            </Field>
            <Field label="Address">
              <input className={inputClass()} value={form.address} onChange={set("address")} />
            </Field>
            <Field label="Gender">
              <select className={inputClass()} value={form.gender} onChange={set("gender")}>
                {!form.gender && <option value="">Choose</option>}
                {["Male", "Female", "Other"].map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </Field>
            <Field label="Qualification">
              <input className={inputClass()} value={form.academicQualification} onChange={set("academicQualification")} />
            </Field>
            <Field label="Experience">
              <input className={inputClass()} value={form.experience} onChange={set("experience")} />
            </Field>
          </div>
          <Field label="About">
            <textarea className={inputClass()} rows={4} value={form.about} onChange={set("about")} />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-1.5 text-sm font-medium text-slate-700">CV</p>
              <AgreementDrop file={cv} onChange={setCv} noun="CV" currentName={teacher.cv ? "CV" : null} maxMb={5} disabled={saving} />
            </div>
            <div>
              <p className="mb-1.5 text-sm font-medium text-slate-700">Photo</p>
              <AgreementDrop file={photo} onChange={setPhoto} noun="photo" imagesOnly maxMb={5} disabled={saving} />
            </div>
            {ids.map((file, i) => (
              <div key={i}>
                <p className="mb-1.5 text-sm font-medium text-slate-700">Identification {i + 1}</p>
                <AgreementDrop
                  file={file}
                  onChange={(f) => setIds((list) => list.map((x, n) => (n === i ? f : x)))}
                  noun="document"
                  currentName={teacher.identification?.[i] ? `ID ${i + 1}` : null}
                  maxMb={5}
                  disabled={saving}
                />
              </div>
            ))}
          </div>
          {!!teacher.identification?.length && ids.some(Boolean) && (
            <p className="text-sm text-amber-700">New identification replaces everything on record, so add both sides or documents that should be kept.</p>
          )}
        </div>
      )}
    </Modal>
  );
}
