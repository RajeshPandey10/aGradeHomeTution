"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/admin/Modal";
import { Loading } from "@/components/admin/UI";
import { inputClass } from "@/components/admin/TuitionFields";
import { useToast } from "@/hooks/useToast";
import { getErrorMessage } from "@/lib/errors";
import { labelService, transferNeeded, type LocationLabel } from "@/services/labelService";
import type { TeacherProfile } from "@/services/teacherService";
import { primaryButton, secondaryButton } from "./TeacherLabelsModal";

const dangerButton = primaryButton.replace("bg-blue-600", "bg-red-600").replace("hover:bg-blue-700", "hover:bg-red-700");
const teachersText = (n: number) => `${n} ${n === 1 ? "teacher" : "teachers"}`;

/** Runs a change, tells the admin, and keeps the dialog open when it failed. */
function useChange(onDone: () => void) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<{ message?: string }>, onError?: (err: unknown) => boolean) => {
    setBusy(true);
    try {
      const res = await work();
      toast.success(res.message || "Saved");
      onDone();
    } catch (err) {
      if (!onError?.(err)) toast.error(getErrorMessage(err, "Couldn't save the change"));
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

function Footer({
  busy,
  disabled,
  label,
  danger,
  onClose,
  onConfirm,
}: {
  busy: boolean;
  disabled?: boolean;
  label: string;
  danger?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="flex justify-end gap-3">
      <button type="button" className={secondaryButton} onClick={onClose} disabled={busy}>
        Cancel
      </button>
      <button type="button" className={danger ? dangerButton : primaryButton} onClick={onConfirm} disabled={busy || disabled}>
        {busy ? "Saving…" : label}
      </button>
    </div>
  );
}

function LocationSelect({
  id,
  value,
  onChange,
  locations,
  label,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  locations: LocationLabel[];
  label: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
      </label>
      <select id={id} className={inputClass()} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose a location</option>
        {locations.map((l) => (
          <option key={l._id} value={l._id}>
            {l.name} ({l.count})
          </option>
        ))}
      </select>
    </div>
  );
}

/** Several at once: one per line or separated by commas. */
export function AddLocationsDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState("");
  const { busy, run } = useChange(onDone);
  useEffect(() => {
    if (open) setText("");
  }, [open]);
  const names = [...new Set(text.split(/[\n,]/).map((n) => n.trim()).filter(Boolean))];
  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title="Add locations"
      footer={
        <Footer
          busy={busy}
          disabled={!names.length}
          label={names.length > 1 ? `Add ${names.length} locations` : "Add location"}
          onClose={onClose}
          onConfirm={() => run(() => labelService.addLocations(names))}
        />
      }
    >
      <label htmlFor="new-locations" className="mb-1.5 block text-sm font-medium text-slate-700">
        One per line, or separated by commas
      </label>
      <textarea
        id="new-locations"
        autoFocus
        rows={6}
        className={inputClass()}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={"Koteshwor\nBaneshwor\nSuryabinayak"}
      />
    </Modal>
  );
}

export function RenameDialog({ label, onClose, onDone }: { label: LocationLabel | null; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState("");
  const { busy, run } = useChange(onDone);
  useEffect(() => setName(label?.name || ""), [label]);
  return (
    <Modal
      open={!!label}
      onClose={() => !busy && onClose()}
      title="Rename location"
      footer={
        <Footer
          busy={busy}
          disabled={!name.trim() || name.trim() === label?.name}
          label="Rename"
          onClose={onClose}
          onConfirm={() => label && run(() => labelService.renameLocation(label._id, name.trim()))}
        />
      }
    >
      <input autoFocus aria-label="Location name" className={inputClass()} value={name} onChange={(e) => setName(e.target.value)} />
    </Modal>
  );
}

/** Several labels become one; their teachers all move to it. */
export function CombineDialog({ labels, onClose, onDone }: { labels: LocationLabel[] | null; onClose: () => void; onDone: () => void }) {
  const [into, setInto] = useState("");
  const { busy, run } = useChange(onDone);
  const open = !!labels;
  useEffect(() => setInto(""), [open]);
  const rest = labels?.filter((l) => l._id !== into) ?? [];
  const target = labels?.find((l) => l._id === into);
  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title="Combine locations"
      footer={
        <Footer
          busy={busy}
          disabled={!target}
          label="Combine"
          onClose={onClose}
          onConfirm={() => target && run(() => labelService.combineLocations(rest.map((l) => l._id), target._id))}
        />
      }
    >
      <LocationSelect id="combine-into" label="Keep this label and move the teachers to it" value={into} onChange={setInto} locations={labels ?? []} />
      {target && (
        <p className="mt-3 text-sm text-slate-600">
          {rest.map((l) => l.name).join(", ")} will be removed. Their teachers get “{target.name}”.
        </p>
      )}
    </Modal>
  );
}

/** Moves all or some of a label's teachers to another label. */
export function TransferDialog({
  label,
  locations,
  onClose,
  onDone,
}: {
  label: LocationLabel | null;
  locations: LocationLabel[];
  onClose: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [to, setTo] = useState("");
  const [teachers, setTeachers] = useState<TeacherProfile[] | null>(null);
  const [off, setOff] = useState<string[]>([]);
  const { busy, run } = useChange(onDone);
  useEffect(() => {
    setTo("");
    setOff([]);
    setTeachers(null);
    if (!label) return;
    let cancelled = false;
    labelService
      .findTeachers({ locations: [label._id] })
      .then((res) => !cancelled && setTeachers(res.data))
      .catch((err) => !cancelled && toast.error(getErrorMessage(err, "Couldn't load the teachers")));
    return () => {
      cancelled = true;
    };
  }, [label, toast]);
  const moving = (teachers ?? []).filter((t) => !off.includes(t._id));
  return (
    <Modal
      open={!!label}
      onClose={() => !busy && onClose()}
      title={`Move teachers from ${label?.name ?? ""}`}
      footer={
        <Footer
          busy={busy}
          disabled={!to || !moving.length}
          label={`Move ${teachersText(moving.length)}`}
          onClose={onClose}
          onConfirm={() => label && run(() => labelService.transferTeachers(label._id, to, moving.map((t) => t._id)))}
        />
      }
    >
      <LocationSelect id="transfer-to" label="Move to" value={to} onChange={setTo} locations={locations.filter((l) => l._id !== label?._id)} />
      <div className="mt-4">
        {!teachers ? (
          <Loading />
        ) : (
          <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
            {teachers.map((t) => (
              <li key={t._id}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-slate-50">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-blue-600"
                    checked={!off.includes(t._id)}
                    onChange={() => setOff((list) => (list.includes(t._id) ? list.filter((x) => x !== t._id) : [...list, t._id]))}
                  />
                  <span className="min-w-0 flex-1 truncate text-slate-900">{t.name || t.user?.name}</span>
                  <span className="truncate text-slate-500">{t.address}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

/** A label with teachers can only go once they are given another one. */
export function DeleteLocationDialog({
  label,
  locations,
  onClose,
  onDone,
}: {
  label: LocationLabel | null;
  locations: LocationLabel[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [to, setTo] = useState("");
  const [count, setCount] = useState(0);
  const { busy, run } = useChange(onDone);
  useEffect(() => {
    setTo("");
    setCount(label?.count ?? 0);
  }, [label]);
  const others = locations.filter((l) => l._id !== label?._id);
  return (
    <Modal
      open={!!label}
      onClose={() => !busy && onClose()}
      title={`Delete ${label?.name ?? ""}`}
      footer={
        <Footer
          busy={busy}
          danger
          disabled={count > 0 && !to}
          label="Delete"
          onClose={onClose}
          onConfirm={() =>
            label &&
            run(
              () => labelService.deleteLocation(label._id, to || undefined),
              (err) => {
                // Someone labelled a teacher with it since this list was loaded
                const needed = transferNeeded(err);
                if (needed === null) return false;
                setCount(needed);
                return true;
              },
            )
          }
        />
      }
    >
      {count > 0 ? (
        <>
          <p className="mb-4 text-sm text-slate-600">
            {teachersText(count)} {count === 1 ? "has" : "have"} this label. Choose the label to move them to.
          </p>
          <LocationSelect id="delete-move-to" label="Move to" value={to} onChange={setTo} locations={others} />
          {others.length === 0 && <p className="mt-2 text-sm text-amber-700">Add another location first.</p>}
        </>
      ) : (
        <p className="text-sm text-slate-600">No teacher has this label. It will be removed.</p>
      )}
    </Modal>
  );
}
