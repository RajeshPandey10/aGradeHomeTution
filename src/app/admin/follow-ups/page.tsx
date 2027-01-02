"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { NavIconButton, PageHeader } from "@/components/admin/PageHeader";
import { CompactSearch, FilterPills, Toolbar, ToolbarSpacer } from "@/components/admin/Toolbar";
import { EmptyState, Loading } from "@/components/admin/UI";
import { FavouriteButton, FollowUpDetail, FollowUpForm } from "@/components/admin/follow-ups/FollowUpModals";
import { useToast } from "@/hooks/useToast";
import { formatBsDate } from "@/lib/bsDate";
import { getErrorMessage } from "@/lib/errors";
import { useToday } from "@/lib/nepalTime";
import { matchesSearch } from "@/lib/search";
import { useRealtimeRefresh } from "@/lib/socket";
import { followUpService, type FollowUp } from "@/services/followUpService";

type Show = "open" | "due" | "favourite" | "closed";

const isDue = (n: FollowUp, today: string) => n.status === "open" && !!n.followUpOn && n.followUpOn <= today;
const inView: Record<Show, (n: FollowUp, today: string) => boolean> = {
  open: (n) => n.status === "open",
  due: isDue,
  favourite: (n) => n.favourite,
  closed: (n) => n.status === "closed",
};

export default function FollowUpsPage() {
  const toast = useToast();
  const today = useToday();
  const [notes, setNotes] = useState<FollowUp[]>([]);
  const [loading, setLoading] = useState(true);
  const [show, setShow] = useState<Show>("open");
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<{ note: FollowUp | null } | null>(null);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("show") === "due") setShow("due");
  }, []);

  const load = useCallback(async () => {
    try {
      setNotes((await followUpService.list()).data);
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't load the follow-ups"));
    } finally {
      setLoading(false);
    }
  }, [toast]);
  useEffect(() => {
    void load();
  }, [load]);
  useRealtimeRefresh(load, ["follow-up:updated"], 300);

  const put = (note: FollowUp) =>
    setNotes((list) => (list.some((n) => n._id === note._id) ? list.map((n) => (n._id === note._id ? note : n)) : [note, ...list]));

  const shown = useMemo(
    () =>
      notes
        // A search looks through every note, whatever the filter
        .filter((n) => (search.trim() ? matchesSearch(search, [n.parentName, n.parentPhone]) : inView[show](n, today)))
        // Soonest follow-up first; closed ones last
        .sort((a, b) => (a.followUpOn || "9999").localeCompare(b.followUpOn || "9999")),
    [notes, search, show, today],
  );
  const count = (key: Show) => notes.filter((n) => inView[key](n, today)).length;

  const columns: Column<FollowUp>[] = [
    { key: "fav", header: "", className: "w-12", render: (n) => <FavouriteButton note={n} onChange={put} /> },
    { key: "name", header: "Parent", render: (n) => <span className="block max-w-64 truncate font-medium text-slate-900">{n.parentName}</span> },
    { key: "phone", header: "Phone", render: (n) => <span className="tabular-nums">{n.parentPhone}</span> },
    {
      key: "next",
      header: "Follow-up",
      render: (n) =>
        n.status === "closed" ? (
          <span className="text-slate-500">Closed</span>
        ) : (
          <span className={isDue(n, today) ? "font-medium text-red-700" : ""}>
            {n.followUpOn === today ? "Today" : n.followUpOn ? formatBsDate(n.followUpOn) : "—"}
          </span>
        ),
    },
    {
      key: "last",
      header: "Last response",
      render: (n) => <span className="block max-w-56 truncate text-slate-700">{n.calls[n.calls.length - 1]?.response || (n.calls.length ? "Called" : "Not called yet")}</span>,
    },
    { key: "calls", header: "Calls", render: (n) => <span className="tabular-nums">{n.calls.length}</span> },
  ];

  return (
    <div>
      <PageHeader
        title="Follow up"
        subtitle="Parents to call back about vacancies not confirmed yet"
        action={<NavIconButton icon={Plus} label="New follow-up" onClick={() => setForm({ note: null })} />}
      />
      <Toolbar>
        <FilterPills<Show>
          label="Follow-ups shown"
          options={[
            { value: "open", label: "Open", count: count("open") },
            { value: "due", label: "Due", count: count("due"), alert: true },
            { value: "favourite", label: "Favourites", count: count("favourite") },
            { value: "closed", label: "Closed", count: count("closed") },
          ]}
          value={show}
          onChange={setShow}
        />
        <ToolbarSpacer />
        <CompactSearch className="sm:w-96" value={search} onChange={setSearch} placeholder="Search parent name or phone" />
      </Toolbar>
      {loading ? (
        <Loading />
      ) : shown.length === 0 ? (
        <EmptyState
          message={
            search.trim()
              ? `No follow-up matches "${search.trim()}"`
              : { open: "No open follow-ups. Add one with the + button.", due: "Nothing is due today", favourite: "No favourites yet", closed: "No closed follow-ups" }[show]
          }
        />
      ) : (
        <DataTable compact columns={columns} data={shown} onRowClick={(n) => setOpenId(n._id)} minWidth={760} maxHeight="fill" />
      )}
      <FollowUpDetail
        note={notes.find((n) => n._id === openId) ?? null}
        onClose={() => setOpenId(null)}
        onChange={put}
        onRemoved={() => {
          setNotes((list) => list.filter((n) => n._id !== openId));
          setOpenId(null);
        }}
        onEdit={(note) => setForm({ note })}
      />
      <FollowUpForm open={!!form} note={form?.note ?? null} onClose={() => setForm(null)} onSaved={put} />
    </div>
  );
}
