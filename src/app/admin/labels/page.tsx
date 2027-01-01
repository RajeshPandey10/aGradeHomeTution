"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRightLeft, Combine, Pencil, Plus, Trash2 } from "lucide-react";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { NavIconButton, PageHeader } from "@/components/admin/PageHeader";
import { EmptyState, Loading } from "@/components/admin/UI";
import { CompactSearch, FilterPills, Toolbar, ToolbarSpacer } from "@/components/admin/Toolbar";
import { GenderQualityFields, LabelChip, LocationFields, useLabelLists } from "@/components/admin/labels/LabelFields";
import {
  AddLocationsDialog,
  CombineDialog,
  DeleteLocationDialog,
  RenameDialog,
  TransferDialog,
} from "@/components/admin/labels/LocationDialogs";
import { IconAction } from "@/components/admin/post-payments/bits";
import { TeacherDetailsModal } from "@/components/admin/teachers/TeacherDetailsModal";
import { teacherColumns } from "@/components/admin/teachers/teacherColumns";
import { useToast } from "@/hooks/useToast";
import { getErrorMessage } from "@/lib/errors";
import { useRealtimeRefresh } from "@/lib/socket";
import { emptyLabels, labelService, type LocationLabel, type TeacherLabels } from "@/services/labelService";
import type { TeacherProfile } from "@/services/teacherService";

type Tab = "find" | "locations";

/** Teachers by label: pick gender, qualities and nearby places; results show at once. */
function FindTeachers({ lists }: { lists: ReturnType<typeof useLabelLists>["lists"] }) {
  const toast = useToast();
  const [filter, setFilter] = useState<TeacherLabels>(emptyLabels());
  const [unlabelled, setUnlabelled] = useState(false);
  const [teachers, setTeachers] = useState<TeacherProfile[] | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const active = unlabelled || !!filter.gender || filter.quality.length > 0 || filter.locations.length > 0;

  const load = useCallback(async () => {
    if (!active) return setTeachers(null);
    try {
      const { data } = await labelService.findTeachers(
        unlabelled
          ? { unlabelled: true, status: "verified" }
          : { gender: filter.gender || undefined, quality: filter.quality, locations: filter.locations, status: "verified" },
      );
      setTeachers(data);
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't find teachers"));
    }
  }, [active, filter, unlabelled, toast]);
  useEffect(() => {
    void load();
  }, [load]);
  useRealtimeRefresh(load, ["labels:updated", "teacher-profile:updated", "teacher-profile:status-updated"], 400);

  const clear = () => {
    setFilter(emptyLabels());
    setUnlabelled(false);
  };

  return (
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[22rem_minmax(0,1fr)]">
      <section aria-label="Filters" className="space-y-5 rounded-xl border border-slate-200 bg-white p-4">
        <LabelChip
          role="checkbox"
          label="Verified, not labelled yet"
          on={unlabelled}
          onClick={() => {
            setFilter(emptyLabels());
            setUnlabelled((on) => !on);
          }}
        />
        <GenderQualityFields
          lists={lists}
          value={filter}
          onChange={(next) => {
            setUnlabelled(false);
            // A second click on the chosen gender turns it off
            setFilter((f) => (next.gender === f.gender && next.quality === f.quality ? { ...next, gender: null } : next));
          }}
        />
        <div>
          <p className="mb-2 text-sm font-medium text-slate-900">
            Location <span className="font-normal text-slate-500">any of these</span>
          </p>
          <LocationFields
            lists={lists}
            allowAdd={false}
            showCounts
            value={filter.locations}
            onChange={(locations) => {
              setUnlabelled(false);
              setFilter((f) => ({ ...f, locations }));
            }}
          />
        </div>
      </section>

      <section aria-label="Teachers found" className="min-w-0">
        {!active ? (
          <EmptyState message="Choose labels to see the verified teachers who match all of them" />
        ) : !teachers ? (
          <Loading />
        ) : (
          <>
            <div className="mb-2 flex items-center justify-between text-sm text-slate-600">
              <p aria-live="polite">
                {teachers.length} {teachers.length === 1 ? "teacher" : "teachers"}
              </p>
              <button type="button" onClick={clear} className="cursor-pointer font-medium text-blue-700 hover:underline">
                Clear
              </button>
            </div>
            {teachers.length === 0 ? (
              <EmptyState message={unlabelled ? "Every verified teacher has labels" : "No verified teacher matches these labels"} />
            ) : (
              <DataTable
                compact
                columns={teacherColumns}
                data={teachers}
                onRowClick={(t) => t.user?._id && setUserId(t.user._id)}
                minWidth={860}
                maxHeight="fill"
              />
            )}
          </>
        )}
      </section>
      <TeacherDetailsModal userId={userId} onClose={() => setUserId(null)} onChanged={load} />
    </div>
  );
}

export default function LabelsPage() {
  const { lists, reload } = useLabelLists();
  const [tab, setTab] = useState<Tab>("find");
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [dialog, setDialog] = useState<{ kind: "add" | "combine" } | { kind: "rename" | "delete" | "transfer"; label: LocationLabel } | null>(null);
  const locations = useMemo(() => lists?.locations ?? [], [lists]);
  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return term ? locations.filter((l) => l.name.toLowerCase().includes(term)) : locations;
  }, [locations, search]);
  // Ids of labels that are gone (deleted or combined) drop out of the selection
  const picked = locations.filter((l) => chosen.includes(l._id));

  const columns: Column<LocationLabel>[] = [
    {
      key: "pick",
      header: "",
      className: "w-10",
      render: (l) => (
        <input
          type="checkbox"
          aria-label={`Choose ${l.name}`}
          checked={chosen.includes(l._id)}
          onChange={() => setChosen((c) => (c.includes(l._id) ? c.filter((x) => x !== l._id) : [...c, l._id]))}
          className="h-4 w-4 cursor-pointer accent-blue-600"
        />
      ),
    },
    { key: "name", header: "Location", render: (l) => <span className="font-medium text-slate-900">{l.name}</span> },
    { key: "count", header: "Teachers", render: (l) => <span className="tabular-nums">{l.count}</span> },
    {
      key: "actions",
      header: "",
      render: (l) => (
        <span className="flex justify-end gap-1.5">
          <IconAction icon={Pencil} label={`Rename ${l.name}`} tone="slate" onClick={() => setDialog({ kind: "rename", label: l })} />
          <IconAction icon={ArrowRightLeft} label={`Move teachers from ${l.name}`} tone="slate" disabled={!l.count} onClick={() => setDialog({ kind: "transfer", label: l })} />
          <IconAction icon={Trash2} label={`Delete ${l.name}`} tone="red" onClick={() => setDialog({ kind: "delete", label: l })} />
        </span>
      ),
    },
  ];
  const close = () => setDialog(null);
  const done = async () => {
    setChosen([]);
    setDialog(null);
    await reload();
  };

  return (
    <div>
      <PageHeader
        title="Labels"
        subtitle="Find teachers by label. Teachers and parents never see these."
        center={
          <FilterPills<Tab>
            label="Labels view"
            options={[
              { value: "find", label: "Find teachers" },
              { value: "locations", label: "Location labels" },
            ]}
            value={tab}
            onChange={setTab}
          />
        }
        action={tab === "locations" && <NavIconButton icon={Plus} label="Add locations" onClick={() => setDialog({ kind: "add" })} />}
      />

      {tab === "find" ? (
        <FindTeachers lists={lists} />
      ) : !lists ? (
        <Loading />
      ) : (
        <>
          <Toolbar>
            {picked.length > 1 ? (
              <button
                type="button"
                onClick={() => setDialog({ kind: "combine" })}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800"
              >
                <Combine size={15} /> Combine {picked.length}
              </button>
            ) : (
              <p className="text-sm text-slate-500">Tick two or more to combine them</p>
            )}
            <ToolbarSpacer />
            <CompactSearch value={search} onChange={setSearch} placeholder="Search locations" />
          </Toolbar>
          {shown.length === 0 ? (
            <EmptyState message={locations.length ? "No location matches" : "No locations yet. Add the areas you place teachers in with the + button."} />
          ) : (
            <DataTable compact columns={columns} data={shown} minWidth={480} maxHeight="fill" />
          )}
        </>
      )}

      <AddLocationsDialog open={dialog?.kind === "add"} onClose={close} onDone={done} />
      <CombineDialog labels={dialog?.kind === "combine" ? picked : null} onClose={close} onDone={done} />
      <RenameDialog label={dialog?.kind === "rename" ? dialog.label : null} onClose={close} onDone={done} />
      <TransferDialog label={dialog?.kind === "transfer" ? dialog.label : null} locations={locations} onClose={close} onDone={done} />
      <DeleteLocationDialog label={dialog?.kind === "delete" ? dialog.label : null} locations={locations} onClose={close} onDone={done} />
    </div>
  );
}
