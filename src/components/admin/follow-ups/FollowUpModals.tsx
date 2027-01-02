"use client";

import { useEffect, useState } from "react";
import { Pencil, Phone, Star, Trash2 } from "lucide-react";
import { BsDateInput, BsDateTimeInput } from "@/components/admin/BsDateInput";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { Modal } from "@/components/admin/Modal";
import { Field, inputClass } from "@/components/admin/TuitionFields";
import { primaryButton, secondaryButton } from "@/components/admin/labels/TeacherLabelsModal";
import { useToast } from "@/hooks/useToast";
import { formatBsDate } from "@/lib/bsDate";
import { fromLocalInput, toLocalInput } from "@/lib/datetime";
import { getErrorMessage } from "@/lib/errors";
import { formatDateTime, shiftDay, todayKey } from "@/lib/nepalTime";
import { followUpService, type FollowUp, type FollowUpFields } from "@/services/followUpService";

const RESPONSES = ["Interested", "No answer", "Call later", "Thinking about it", "Not interested"];

/** Adds a note, or edits one when `note` is given. */
export function FollowUpForm({
  open,
  note,
  onClose,
  onSaved,
}: {
  open: boolean;
  note: FollowUp | null;
  onClose: () => void;
  onSaved: (note: FollowUp) => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState<FollowUpFields | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    const today = todayKey();
    setForm(
      note
        ? { parentName: note.parentName, parentPhone: note.parentPhone, details: note.details, entryOn: note.entryOn, followUpOn: note.followUpOn }
        : { parentName: "", parentPhone: "", details: "", entryOn: today, followUpOn: shiftDay(today, -1) },
    );
  }, [open, note]);
  const set = <K extends keyof FollowUpFields>(key: K, value: FollowUpFields[K]) => setForm((f) => (f ? { ...f, [key]: value } : f));
  const ready = !!form?.parentName.trim() && !!form.parentPhone.trim() && (!!form.followUpOn || note?.status === "closed");

  const save = async () => {
    if (!form) return;
    setSaving(true);
    try {
      const { data } = note ? await followUpService.update(note._id, form) : await followUpService.create(form);
      toast.success(note ? "Note saved" : "Follow-up added");
      onSaved(data);
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't save the note"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      title={note ? "Edit follow-up" : "New follow-up"}
      footer={
        <div className="flex justify-end gap-3">
          <button type="button" className={secondaryButton} onClick={onClose} disabled={saving}>Cancel</button>
          <button type="button" className={primaryButton} onClick={save} disabled={saving || !ready}>{saving ? "Saving…" : "Save"}</button>
        </div>
      }
    >
      {form && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Parent name">
            <input autoFocus className={inputClass()} value={form.parentName} onChange={(e) => set("parentName", e.target.value)} />
          </Field>
          <Field label="Phone">
            <input className={inputClass()} inputMode="tel" value={form.parentPhone} onChange={(e) => set("parentPhone", e.target.value)} />
          </Field>
          <Field label="Details" className="sm:col-span-2">
            <textarea className={inputClass()} rows={4} value={form.details} onChange={(e) => set("details", e.target.value)} placeholder="Class, subjects, place, what they asked for" />
          </Field>
          <div>
            <p className="mb-1.5 text-sm font-medium text-slate-700">Entry date</p>
            <BsDateInput aria-label="Entry date" value={form.entryOn} onChange={(v) => set("entryOn", v)} />
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium text-slate-700">Follow-up date</p>
            <BsDateInput aria-label="Follow-up date" value={form.followUpOn || ""} onChange={(v) => set("followUpOn", v || null)} />
          </div>
        </div>
      )}
    </Modal>
  );
}

/** One note: what it is about, every call so far, and a form for the next one. */
export function FollowUpDetail({
  note,
  onClose,
  onChange,
  onRemoved,
  onEdit,
}: {
  note: FollowUp | null;
  onClose: () => void;
  onChange: (note: FollowUp) => void;
  onRemoved: () => void;
  onEdit: (note: FollowUp) => void;
}) {
  const toast = useToast();
  const [logging, setLogging] = useState(false);
  const [at, setAt] = useState("");
  const [response, setResponse] = useState("");
  const [details, setDetails] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<"note" | string | null>(null);
  const id = note?._id;
  const reset = () => {
    setAt(toLocalInput(new Date().toISOString()));
    setResponse("");
    setDetails("");
    setNext(shiftDay(todayKey(), -1));
  };
  useEffect(() => {
    setLogging(false);
    setDeleting(null);
    reset();
  }, [id]);
  if (!note) return null;

  const run = async (work: () => Promise<{ data: FollowUp }>, done: string) => {
    setBusy(true);
    try {
      onChange((await work()).data);
      toast.success(done);
      return true;
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't save the change"));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const saveCall = async (close: boolean) => {
    const ok = await run(
      () => followUpService.addCall(note._id, { at: fromLocalInput(at), response: response.trim(), details: details.trim(), nextFollowUpOn: close ? null : next, close }),
      close ? "Call saved and note closed" : "Call saved",
    );
    if (ok) {
      setLogging(false);
      reset();
    }
  };
  const remove = async () => {
    if (deleting && deleting !== "note") {
      await run(() => followUpService.removeCall(note._id, deleting), "Call removed");
      setDeleting(null);
      return;
    }
    setBusy(true);
    try {
      await followUpService.remove(note._id);
      toast.success("Note deleted");
      onRemoved();
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't delete the note"));
    } finally {
      setBusy(false);
      setDeleting(null);
    }
  };
  const written = !!response.trim() || !!details.trim();

  return (
    <>
      <Modal
        open
        onClose={() => !busy && onClose()}
        title={note.parentName}
        footer={
          logging ? (
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className={`${secondaryButton} mr-auto`} onClick={() => setLogging(false)} disabled={busy}>Cancel</button>
              <button type="button" className={secondaryButton} onClick={() => saveCall(true)} disabled={busy || !written}>Save and close note</button>
              <button type="button" className={primaryButton} onClick={() => saveCall(false)} disabled={busy || !written || !next}>Save call</button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={secondaryButton} onClick={() => onEdit(note)} disabled={busy}><Pencil size={15} /> Edit</button>
              <button type="button" aria-label="Delete note" title="Delete note" className={`${secondaryButton} text-red-600`} onClick={() => setDeleting("note")} disabled={busy}><Trash2 size={15} /></button>
              <div className="ml-auto flex gap-2">
                {note.status === "open" && (
                  <button type="button" className={secondaryButton} disabled={busy} onClick={() => run(() => followUpService.update(note._id, { status: "closed" }), "Note closed")}>Close note</button>
                )}
                <button type="button" className={primaryButton} onClick={() => { reset(); setLogging(true); }} disabled={busy}><Phone size={15} /> Log a call</button>
              </div>
            </div>
          )
        }
      >
        {logging ? (
          <div className="space-y-4">
            <div>
              <p className="mb-1.5 text-sm font-medium text-slate-700">Call date</p>
              <BsDateTimeInput aria-label="Call date" value={at} onChange={setAt} />
            </div>
            <div>
              <p className="mb-1.5 text-sm font-medium text-slate-700">Response</p>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {RESPONSES.map((r) => (
                  <button key={r} type="button" onClick={() => setResponse(r)} className={`cursor-pointer rounded-full border px-3 py-1 text-sm ${response === r ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 text-slate-700 hover:bg-slate-50"}`}>{r}</button>
                ))}
              </div>
              <input aria-label="Response" maxLength={120} className={inputClass()} value={response} onChange={(e) => setResponse(e.target.value)} placeholder="Or write your own" />
            </div>
            <Field label="What was said">
              <textarea rows={3} className={inputClass()} value={details} onChange={(e) => setDetails(e.target.value)} />
            </Field>
            <div>
              <p className="mb-1.5 text-sm font-medium text-slate-700">Next follow-up</p>
              <BsDateInput aria-label="Next follow-up" value={next} min={todayKey()} onChange={setNext} />
            </div>
          </div>
        ) : (
          <div className="space-y-5 text-sm">
            <div className="flex items-center justify-between gap-3">
              <a href={`tel:${note.parentPhone}`} className="inline-flex items-center gap-2 text-base font-medium text-blue-700 hover:underline"><Phone size={16} /> {note.parentPhone}</a>
              <FavouriteButton note={note} onChange={onChange} />
            </div>
            <dl className="grid grid-cols-3 gap-3">
              <div><dt className="text-slate-500">Entry</dt><dd className="text-slate-900">{formatBsDate(note.entryOn)}</dd></div>
              <div><dt className="text-slate-500">Follow-up</dt><dd className="text-slate-900">{note.status === "closed" ? "Closed" : note.followUpOn ? formatBsDate(note.followUpOn) : "—"}</dd></div>
              <div><dt className="text-slate-500">Calls made</dt><dd className="text-slate-900">{note.calls.length}</dd></div>
            </dl>
            {note.details && <p className="whitespace-pre-wrap text-slate-900">{note.details}</p>}
            {note.calls.length > 0 && (
              <ol className="divide-y divide-slate-100 border-t border-slate-200">
                {[...note.calls].reverse().map((c) => (
                  <li key={c._id} className="group flex items-start gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-900">{c.response || "Call"}</p>
                      {c.details && <p className="whitespace-pre-wrap text-slate-700">{c.details}</p>}
                      <p className="mt-0.5 text-slate-500">{formatDateTime(c.at)}{c.by?.name ? ` · ${c.by.name}` : ""}</p>
                    </div>
                    <button type="button" aria-label="Delete call" title="Delete call" onClick={() => setDeleting(c._id)} className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={15} /></button>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </Modal>
      <ConfirmDialog
        open={!!deleting}
        onClose={() => !busy && setDeleting(null)}
        onConfirm={remove}
        title={deleting === "note" ? "Delete follow-up" : "Delete call"}
        message={deleting === "note" ? `Delete the note for ${note.parentName} and its calls? This can't be undone.` : "Remove this call from the note?"}
        confirmLabel="Delete"
        loading={busy}
      />
    </>
  );
}

export function FavouriteButton({ note, onChange }: { note: FollowUp; onChange: (note: FollowUp) => void }) {
  const toast = useToast();
  return (
    <button
      type="button"
      aria-pressed={note.favourite}
      aria-label={note.favourite ? "Remove from favourites" : "Add to favourites"}
      title={note.favourite ? "Remove from favourites" : "Add to favourites"}
      onClick={async (e) => {
        e.stopPropagation();
        try {
          onChange((await followUpService.update(note._id, { favourite: !note.favourite })).data);
        } catch (err) {
          toast.error(getErrorMessage(err, "Couldn't save the favourite"));
        }
      }}
      className={`cursor-pointer rounded-lg p-1.5 hover:bg-amber-50 ${note.favourite ? "text-amber-500" : "text-slate-300 hover:text-amber-500"}`}
    >
      <Star size={18} fill={note.favourite ? "currentColor" : "none"} />
    </button>
  );
}
