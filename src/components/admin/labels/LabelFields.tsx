"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Plus, Search } from "lucide-react";
import { useToast } from "@/hooks/useToast";
import { getErrorMessage } from "@/lib/errors";
import { useRealtimeRefresh } from "@/lib/socket";
import { labelService, type LabelLists, type TeacherLabels } from "@/services/labelService";

/** Every label with how many teachers have it, kept live while shown. */
export function useLabelLists(enabled = true) {
  const toast = useToast();
  const [lists, setLists] = useState<LabelLists | null>(null);
  const reload = useCallback(async () => {
    if (!enabled) return;
    try {
      setLists((await labelService.list()).data);
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't load the labels"));
    }
  }, [enabled, toast]);
  useEffect(() => {
    void reload();
  }, [reload]);
  useRealtimeRefresh(reload, ["labels:updated"], 300);
  return { lists, reload };
}

const toggle = (list: string[], value: string) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

/** A label that is on or off. */
export function LabelChip({
  label,
  count,
  on,
  onClick,
  role,
}: {
  label: string;
  count?: number;
  on: boolean;
  onClick: () => void;
  role: "radio" | "checkbox";
}) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={on}
      onClick={onClick}
      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
        on ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50"
      }`}
    >
      {on && <Check size={14} className="-ml-0.5" />}
      {label}
      {typeof count === "number" && <span className={`text-xs tabular-nums ${on ? "text-blue-100" : "text-slate-400"}`}>{count}</span>}
    </button>
  );
}

/** First screen of labelling: gender (one) and quality (several). */
export function GenderQualityFields({
  lists,
  value,
  onChange,
}: {
  lists: LabelLists | null;
  value: TeacherLabels;
  onChange: (value: TeacherLabels) => void;
}) {
  return (
    <div className="space-y-4">
      <div>
        <p className="mb-2 text-sm font-medium text-slate-900">Gender</p>
        <div role="radiogroup" aria-label="Gender" className="flex flex-wrap gap-2">
          {lists?.gender.map((g) => (
            <LabelChip key={g.value} role="radio" label={g.label} on={value.gender === g.value} onClick={() => onChange({ ...value, gender: g.value })} />
          ))}
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium text-slate-900">
          Quality <span className="font-normal text-slate-500">choose all that fit</span>
        </p>
        <div role="group" aria-label="Quality" className="flex flex-wrap gap-2">
          {lists?.quality.map((q) => (
            <LabelChip
              key={q.value}
              role="checkbox"
              label={q.label}
              on={value.quality.includes(q.value)}
              onClick={() => onChange({ ...value, quality: toggle(value.quality, q.value) })}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Second screen: the places a teacher can teach in. A missing place can be added here. */
export function LocationFields({
  lists,
  value,
  onChange,
  onAdded,
  allowAdd = true,
  showCounts = false,
}: {
  lists: LabelLists | null;
  value: string[];
  onChange: (value: string[]) => void;
  /** Reloads the lists after a place is added. */
  onAdded?: () => Promise<void> | void;
  allowAdd?: boolean;
  showCounts?: boolean;
}) {
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const term = search.trim().toLowerCase();
  const all = useMemo(() => lists?.locations ?? [], [lists]);
  const shown = useMemo(
    () =>
      all
        .filter((l) => !term || l.name.toLowerCase().includes(term))
        // Chosen ones first, so they stay in sight in a long list
        .sort((a, b) => Number(value.includes(b._id)) - Number(value.includes(a._id))),
    [all, term, value],
  );
  const exact = all.some((l) => l.name.toLowerCase() === term);

  const add = async () => {
    setAdding(true);
    try {
      await labelService.addLocations([search.trim()]);
      const fresh = (await labelService.list()).data.locations.find((l) => l.name.toLowerCase() === term);
      await onAdded?.();
      if (fresh) onChange([...value, fresh._id]);
      setSearch("");
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't add the location"));
    } finally {
      setAdding(false);
    }
  };

  return (
    <div>
      <div className="relative mb-3">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (shown.length === 1) {
              onChange(toggle(value, shown[0]._id));
              setSearch("");
            } else if (allowAdd && term && !exact) void add();
          }}
          placeholder={allowAdd ? "Search or type a new location" : "Search locations"}
          aria-label="Search locations"
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 [&::-webkit-search-cancel-button]:hidden"
        />
      </div>
      <div role="group" aria-label="Locations" className="flex max-h-72 flex-wrap gap-2 overflow-y-auto">
        {shown.map((l) => (
          <LabelChip
            key={l._id}
            role="checkbox"
            label={l.name}
            count={showCounts ? l.count : undefined}
            on={value.includes(l._id)}
            onClick={() => onChange(toggle(value, l._id))}
          />
        ))}
        {allowAdd && term && !exact && (
          <button
            type="button"
            onClick={add}
            disabled={adding}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-dashed border-blue-400 px-3 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
          >
            <Plus size={14} /> Add “{search.trim()}”
          </button>
        )}
      </div>
      {lists && all.length === 0 && !term && (
        <p className="text-sm text-slate-500">{allowAdd ? "No locations yet. Type a name above to add the first one." : "No locations yet."}</p>
      )}
      {all.length > 0 && shown.length === 0 && !allowAdd && <p className="text-sm text-slate-500">No location matches.</p>}
    </div>
  );
}

/** A teacher's labels as small read-only tags. */
export function LabelTags({ labels, lists }: { labels?: TeacherLabels | null; lists: LabelLists | null }) {
  if (!labels || !lists) return null;
  const names = [
    labels.gender && (lists.gender.find((g) => g.value === labels.gender)?.label ?? labels.gender),
    ...(labels.quality || []).map((q) => lists.quality.find((x) => x.value === q)?.label ?? q),
    ...(labels.locations || []).map((id) => lists.locations.find((x) => x._id === id)?.name),
  ].filter(Boolean) as string[];
  if (!names.length) return <span className="text-sm text-slate-400">No labels yet</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {names.map((name, i) => (
        <span key={`${name}-${i}`} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[13px] text-slate-700">
          {name}
        </span>
      ))}
    </span>
  );
}
