"use client";

import { useEffect, useState, useCallback } from "react";
import { teacherService, type TeacherAccount, type TeacherProfile } from "@/services/teacherService";
import { useToast } from "@/hooks/useToast";
import { PageHeader, DataTable } from "@/components/admin/DataTable";
import { Loading, EmptyState, StatusBadge } from "@/components/admin/UI";
import { CompactSearch, FilterPills, Toolbar, ToolbarSpacer } from "@/components/admin/Toolbar";
import { TeacherDetailsModal } from "@/components/admin/teachers/TeacherDetailsModal";
import { teacherColumns } from "@/components/admin/teachers/teacherColumns";
import { getErrorMessage } from "@/lib/errors";
import { formatShortDate } from "@/lib/nepalTime";

type View = "profiles" | "no-profile";

export default function TeachersPage() {
  const [teachers, setTeachers] = useState<TeacherProfile[]>([]);
  const [noProfile, setNoProfile] = useState<TeacherAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [view, setView] = useState<View>("profiles");
  const [counts, setCounts] = useState({ registered: 0, withoutProfile: 0 });
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const toast = useToast();

  // The dashboard links here with ?view=no-profile to open the second tab.
  // Read after mount: during in-app navigation the URL updates only then.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("view") === "no-profile") setView("no-profile");
  }, []);

  const fetch = useCallback(async () => {
    const term = search.trim() || undefined;
    try {
      // Counts always come from the profiles call, so both tabs show them.
      const [res, withoutProfile] = await Promise.all([
        teacherService.getAll(view === "profiles" ? term : undefined),
        view === "no-profile" ? teacherService.getWithoutProfile(term) : null,
      ]);
      if (view === "profiles") setTeachers(res.data);
      if (withoutProfile) setNoProfile(withoutProfile.data || []);
      setCounts({ registered: res.registeredCount, withoutProfile: res.withoutProfileCount });
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load teachers"));
    } finally {
      setLoading(false);
    }
  }, [toast, search, view]);

  useEffect(() => {
    const timer = setTimeout(fetch, 300);
    return () => clearTimeout(timer);
  }, [fetch]);

  const changeView = (next: View) => {
    setView(next);
    setLoading(true);
  };
  const term = search.trim();

  return (
    <div>
      <PageHeader title="Teachers" subtitle="All registered teachers" />
      <Toolbar>
        <FilterPills<View>
          label="Teachers shown"
          options={[
            { value: "profiles", label: `With profile (${counts.registered})` },
            { value: "no-profile", label: `Signed up, no profile (${counts.withoutProfile})` },
          ]}
          value={view}
          onChange={changeView}
        />
        <ToolbarSpacer />
        <CompactSearch
          className="sm:w-96"
          value={search}
          onChange={setSearch}
          placeholder={view === "profiles" ? "Search name, phone, address, qualification…" : "Search name, email, phone…"}
        />
      </Toolbar>

      {loading ? (
        <Loading />
      ) : view === "no-profile" ? (
        noProfile.length === 0 ? (
          <EmptyState
            message={term ? `No teachers without a profile match "${term}"` : "Every teacher who signed up has submitted a profile"}
          />
        ) : (
          <DataTable
            compact
            maxHeight="fill"
            columns={[
              { key: "name", header: "Name", render: (t) => <span className="font-medium text-slate-900">{t.name}</span> },
              { key: "phone", header: "Phone", render: (t) => <span className="tabular-nums">{t.phoneNumber || "—"}</span> },
              { key: "email", header: "Email", render: (t) => t.email },
              {
                key: "verified",
                header: "Email verified",
                render: (t) => <StatusBadge status={t.isVerified ? "verified" : "unverified"} label={t.isVerified ? "Verified" : "Not verified"} />,
              },
              { key: "signedUp", header: "Signed up", render: (t) => formatShortDate(t.createdAt) },
            ]}
            data={noProfile}
          />
        )
      ) : teachers.length === 0 ? (
        <EmptyState message={term ? `No teachers match "${term}"` : "No teachers found"} />
      ) : (
        <DataTable
          compact
          columns={teacherColumns}
          data={teachers}
          onRowClick={(t) =>
            t.user?._id ? setSelectedUserId(t.user._id) : toast.error("This profile's account has been deleted")
          }
          minWidth={900}
          maxHeight="fill"
        />
      )}

      <TeacherDetailsModal userId={selectedUserId} onClose={() => setSelectedUserId(null)} onChanged={fetch} />
    </div>
  );
}
