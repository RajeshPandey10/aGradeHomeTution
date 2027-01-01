"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { CheckCircle, Lock, Plus, Trash2, X } from "lucide-react";
import { Modal } from "@/components/admin/Modal";
import {
  Field,
  Select,
  StudentsSection,
  TuitionFieldsSection,
  emptyStudent,
  emptyTuitionFields,
  inputClass,
  resizeStudents,
  studentsPayload,
  tuitionFieldsPayload,
  validateTuition,
  type Student,
  type TuitionFieldValues,
} from "@/components/admin/TuitionFields";
import { useToast } from "@/hooks/useToast";
import { getErrorMessage } from "@/services/api";
import {
  CreateParentRequestPayload,
  ParentAccount,
  parentService,
} from "@/services/parentService";

const LocationPicker = dynamic(() => import("@/components/admin/LocationPicker"), {
  ssr: false,
});

type Slot = { start: string; end: string };

type FormState = TuitionFieldValues & {
  parentId: string;
  name: string;
  phone: string;
  location: string;
  latitude: number | null;
  longitude: number | null;
  students: Student[];
  slots: Slot[];
  salary: string;
  requirements: string;
  /** Admin-only note; optional, never shown in the apps. */
  adminNote: string;
  publish: boolean;
};

const initialForm = (): FormState => ({
  ...emptyTuitionFields(),
  parentId: "",
  name: "",
  phone: "",
  location: "",
  latitude: null,
  longitude: null,
  students: [emptyStudent()],
  slots: [{ start: "", end: "" }],
  salary: "",
  requirements: "",
  adminNote: "",
  publish: true,
});

/** "14:05" → "2:05 PM", the format the parent app stores. */
function to12Hour(value: string) {
  const [h, m] = value.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return value;
  const suffix = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${suffix}`;
}

const toMinutes = (value: string) => {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
};

function validate(form: FormState) {
  const errors = validateTuition(form, form.students);
  const required = (key: keyof FormState, message: string) => {
    if (!String(form[key] ?? "").trim()) errors[key] = message;
  };

  required("name", "Enter a name");
  required("phone", "Enter a phone number");
  if (form.phone.trim() && !/^\+?[\d\s-]{7,15}$/.test(form.phone.trim())) {
    errors.phone = "Use digits only, e.g. 9800000000";
  }
  required("location", "Enter the location or pick it on the map");
  required("salary", "Enter the salary");
  if (form.salary.trim() && !/\d/.test(form.salary)) errors.salary = "Salary needs an amount";

  const filledSlots = form.slots.filter((s) => s.start || s.end);
  if (filledSlots.length === 0) errors["slots.0"] = "Add at least one time slot";
  form.slots.forEach((s, i) => {
    if ((s.start && !s.end) || (!s.start && s.end)) {
      errors[`slots.${i}`] = "Set both start and end";
    } else if (s.start && s.end && toMinutes(s.end) <= toMinutes(s.start)) {
      errors[`slots.${i}`] = "End must be after start";
    }
  });

  return errors;
}

function toPayload(form: FormState): CreateParentRequestPayload {
  return {
    ...(form.parentId ? { parentId: form.parentId } : {}),
    name: form.name.trim(),
    phone: form.phone.trim(),
    location: form.location.trim(),
    latitude: form.latitude,
    longitude: form.longitude,
    ...tuitionFieldsPayload(form),
    // One entry per student, index-aligned — the same shape the parent app sends.
    ...studentsPayload(form.students),
    timeSlots: form.slots
      .filter((s) => s.start && s.end)
      .map((s) => ({ start: to12Hour(s.start), end: to12Hour(s.end) })),
    salary: form.salary.trim(),
    requirements: form.requirements.trim() || undefined,
    adminNote: form.adminNote.trim() || undefined,
  };
}

function SectionTitle({ step, children, hint }: { step: number; children: React.ReactNode; hint?: string }) {
  return (
    <div className="flex items-center gap-3 border-b border-slate-200 pb-2">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-semibold text-white">
        {step}
      </span>
      <div>
        <h3 className="text-base font-semibold text-slate-900">{children}</h3>
        {hint && <p className="text-xs text-slate-500">{hint}</p>}
      </div>
    </div>
  );
}

export default function CreateParentRequestModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const toast = useToast();
  // Lives outside <Modal> so a draft survives closing and reopening.
  const [form, setForm] = useState<FormState>(initialForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [parents, setParents] = useState<ParentAccount[] | null>(null);
  const [pickerKey, setPickerKey] = useState(0);

  useEffect(() => {
    if (!open || parents) return;
    parentService
      .getAccounts()
      .then((res) =>
        setParents(
          [...(res.data || [])].sort((a, b) => (a.name || "").localeCompare(b.name || "")),
        ),
      )
      .catch(() => setParents([]));
  }, [open, parents]);

  const update = useCallback(<K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => {
      if (!e[key as string]) return e;
      const next = { ...e };
      delete next[key as string];
      return next;
    });
  }, []);

  const updateStudent = useCallback((index: number, patch: Partial<Student>) => {
    setForm((f) => ({
      ...f,
      students: f.students.map((s, i) => (i === index ? { ...s, ...patch } : s)),
    }));
    setErrors((e) => {
      const next = { ...e };
      Object.keys(patch).forEach((k) => delete next[`students.${index}.${k}`]);
      return next;
    });
  }, []);

  const updateSlot = useCallback((index: number, patch: Partial<Slot>) => {
    setForm((f) => ({
      ...f,
      slots: f.slots.map((s, i) => (i === index ? { ...s, ...patch } : s)),
    }));
    setErrors((e) => {
      if (!e[`slots.${index}`]) return e;
      const next = { ...e };
      delete next[`slots.${index}`];
      return next;
    });
  }, []);

  const updateTuition = useCallback((patch: Partial<TuitionFieldValues>) => {
    setForm((f) => ({
      ...f,
      ...patch,
      students: patch.numberOfStudents
        ? resizeStudents(f.students, Number(patch.numberOfStudents))
        : f.students,
    }));
    setErrors((e) => {
      const next = { ...e };
      Object.keys(patch).forEach((k) => delete next[k]);
      return next;
    });
  }, []);

  const linkParent = useCallback(
    (parentId: string) => {
      const parent = parents?.find((p) => p._id === parentId);
      setForm((f) => ({
        ...f,
        parentId,
        // Prefill contact details from the account, without overwriting typed ones.
        name: f.name || parent?.name || "",
        phone: f.phone || parent?.phoneNumber || "",
      }));
    },
    [parents],
  );

  const linkedParent = useMemo(
    () => parents?.find((p) => p._id === form.parentId),
    [parents, form.parentId],
  );

  const reset = () => {
    setForm(initialForm());
    setErrors({});
    setPickerKey((k) => k + 1);
  };

  const handleSubmit = async () => {
    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      toast.error("Fill in the highlighted fields");
      setTimeout(() => document.querySelector("[data-field-error]")?.scrollIntoView({ block: "center", behavior: "smooth" }));
      return;
    }

    setSubmitting(true);
    try {
      const { data: created } = await parentService.create(toPayload(form));
      if (form.publish) {
        try {
          await parentService.approve(created._id);
          toast.success("Request created and published to teachers");
        } catch {
          toast.error("Request created, but publishing failed. Approve it from the list.");
        }
      } else {
        toast.success("Request saved as pending");
      }
      reset();
      onCreated();
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !submitting && onClose()}
      title="New Parent Request"
      size="xl"
      tall
      footer={
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={reset}
            disabled={submitting}
            className="cursor-pointer rounded-lg px-3 py-2.5 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
          >
            Clear form
          </button>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-300 px-6 py-3 text-[15px] font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 sm:flex-none"
            >
              <X size={18} /> Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-[15px] font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:opacity-40 sm:flex-none"
            >
              <CheckCircle size={18} />
              {submitting ? "Saving…" : form.publish ? "Create & publish" : "Save as pending"}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-8 text-sm">
        <section className="space-y-4">
          <SectionTitle step={1}>Contact</SectionTitle>
          <Field
            label="Parent account (optional)"
            hint={
              linkedParent
                ? `Shows in ${linkedParent.name}'s app and they get its notifications.`
                : "Leave unlinked for phone or walk-in requests."
            }
          >
            <Select
              value={form.parentId}
              onChange={linkParent}
              placeholder={parents === null ? "Loading parents…" : "Not linked"}
              options={(parents || []).map((p) => ({
                value: p._id,
                label: `${p.name} · ${p.phoneNumber || p.email}`,
              }))}
            />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Name" error={errors.name}>
              <input
                className={inputClass(!!errors.name)}
                value={form.name}
                onChange={(e) => update("name", e.target.value)}
                placeholder="Parent / guardian name"
              />
            </Field>
            <Field label="Phone" error={errors.phone}>
              <input
                className={inputClass(!!errors.phone)}
                value={form.phone}
                inputMode="tel"
                onChange={(e) => update("phone", e.target.value)}
                placeholder="98XXXXXXXX"
              />
            </Field>
          </div>
        </section>

        <section className="space-y-4">
          <SectionTitle step={2} hint="Search a place or click the map to drop the pin">Location</SectionTitle>
          <LocationPicker
            key={pickerKey}
            latitude={form.latitude}
            longitude={form.longitude}
            onChange={({ label, latitude, longitude }) => {
              setForm((f) => ({ ...f, location: label, latitude, longitude }));
              setErrors((e) => {
                if (!e.location) return e;
                const next = { ...e };
                delete next.location;
                return next;
              });
            }}
          />
          <Field
            label="Address"
            error={errors.location}
            hint="Filled in when you pick a place or click the map. Edit it if needed — this is what teachers see."
          >
            <textarea
              rows={2}
              className={inputClass(!!errors.location)}
              value={form.location}
              onChange={(e) => update("location", e.target.value)}
              placeholder="Pick a place above, or type the address"
            />
          </Field>
        </section>

        <section className="space-y-4">
          <SectionTitle step={3}>Tuition</SectionTitle>
          <TuitionFieldsSection value={form} errors={errors} onChange={updateTuition} />
        </section>

        <section className="space-y-4">
          <SectionTitle step={4}>{form.students.length > 1 ? "Students" : "Student"}</SectionTitle>
          <StudentsSection students={form.students} errors={errors} onChange={updateStudent} />
        </section>

        <section className="space-y-4">
          <SectionTitle step={5}>Schedule &amp; budget</SectionTitle>
          <div className="space-y-3">
            <span className="block text-sm font-medium text-slate-700">Preferred time slots</span>
            {form.slots.map((slot, i) => (
              <div key={i}>
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    aria-label={`Slot ${i + 1} start`}
                    className={`${inputClass(!!errors[`slots.${i}`])} max-w-48`}
                    value={slot.start}
                    onChange={(e) => updateSlot(i, { start: e.target.value })}
                  />
                  <span className="text-slate-400">to</span>
                  <input
                    type="time"
                    aria-label={`Slot ${i + 1} end`}
                    className={`${inputClass(!!errors[`slots.${i}`])} max-w-48`}
                    value={slot.end}
                    onChange={(e) => updateSlot(i, { end: e.target.value })}
                  />
                  {i > 0 && (
                    <button
                      type="button"
                      aria-label="Remove time slot"
                      onClick={() =>
                        setForm((f) => ({ ...f, slots: f.slots.filter((_, j) => j !== i) }))
                      }
                      className="cursor-pointer rounded-lg p-2.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 size={18} />
                    </button>
                  )}
                </div>
                {errors[`slots.${i}`] && (
                  <p className="mt-1 text-xs text-red-600">{errors[`slots.${i}`]}</p>
                )}
              </div>
            ))}
            {form.slots.length < 2 && (
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, slots: [...f.slots, { start: "", end: "" }] }))}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-blue-300 px-3.5 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50"
              >
                <Plus size={16} /> Add a second slot
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Field label="Salary (Rs. per month)" error={errors.salary}>
              <input
                className={inputClass(!!errors.salary)}
                value={form.salary}
                inputMode="numeric"
                onChange={(e) => update("salary", e.target.value)}
                placeholder="e.g. 8000"
              />
            </Field>
          </div>
          <Field label="Requirements (optional)">
            <textarea
              rows={3}
              className={inputClass()}
              value={form.requirements}
              onChange={(e) => update("requirements", e.target.value)}
              placeholder="Special learning needs, preferences or notes for the teacher"
            />
          </Field>
        </section>

        <section className="space-y-4">
          <SectionTitle step={6} hint="Only admins see this. It is not shown to the parent or teachers, or anywhere in the app.">
            <span className="inline-flex items-center gap-1.5">
              Admin note <Lock size={14} className="text-slate-400" aria-hidden />
            </span>
          </SectionTitle>
          <Field label="Note (optional)">
            <textarea
              rows={3}
              className={`${inputClass()} bg-amber-50/60`}
              value={form.adminNote}
              maxLength={2000}
              onChange={(e) => update("adminNote", e.target.value)}
              placeholder="e.g. Called on phone by the mother; wants a teacher from next week"
            />
          </Field>
        </section>

        <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={form.publish}
              onChange={(e) => update("publish", e.target.checked)}
              className="mt-0.5 h-5 w-5 accent-blue-600"
            />
            <span>
              <span className="block text-[15px] font-medium text-slate-900">Publish now</span>
              <span className="block text-sm text-slate-500">
                Makes it live and notifies all teachers. Untick to save it as pending and
                approve later.
              </span>
            </span>
          </label>
        </section>

      </div>
    </Modal>
  );
}
