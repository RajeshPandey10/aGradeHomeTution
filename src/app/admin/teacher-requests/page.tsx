"use client";

import { useEffect, useState, useCallback } from "react";
import { useRealtimeRefresh } from "@/lib/socket";
import { teacherService, type TeacherProfile } from "@/services/teacherService";
import { labelService, type TeacherLabels } from "@/services/labelService";
import { useToast } from "@/hooks/useToast";
import { PageHeader, DataTable } from "@/components/admin/DataTable";
import { Loading, EmptyState } from "@/components/admin/UI";
import { CompactSearch, FilterPills, Toolbar, ToolbarSpacer } from "@/components/admin/Toolbar";
import { RejectTeacherDialog } from "@/components/admin/teachers/RejectTeacherDialog";
import { TeacherEditModal } from "@/components/admin/teachers/TeacherEditModal";
import { TeacherReviewModal } from "@/components/admin/teachers/TeacherReviewModal";
import { teacherColumns } from "@/components/admin/teachers/teacherColumns";
import { getErrorMessage } from "@/lib/errors";
import { labelFor, optionsFor, type TeacherStatus } from "@/lib/enums";

const STATUS_TABS: { label: string; value: TeacherStatus | "" }[] = [
  { label: "All", value: "" },
  ...optionsFor("teacherStatus"),
];

export default function TeacherRequestsPage() {
  const [requests, setRequests] = useState<TeacherProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<TeacherProfile | null>(null);
  const [rejecting, setRejecting] = useState<TeacherProfile | null>(null);
  const [editing, setEditing] = useState<TeacherProfile | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusFilter, setStatusFilter] = useState<TeacherStatus | "">("");
  const [search, setSearch] = useState("");
  const toast = useToast();

  const fetchData = useCallback(async () => {
    try {
      const res = await teacherService.getRequests(statusFilter || undefined, search.trim() || undefined);
      setRequests(res.data);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load teacher requests"));
    } finally {
      setLoading(false);
    }
  }, [toast, statusFilter, search]);

  useEffect(() => {
    const timer = setTimeout(fetchData, 300);
    return () => clearTimeout(timer);
  }, [fetchData]);
  useEffect(() => {
    setLoading(true);
  }, [statusFilter]);
  useRealtimeRefresh(fetchData, [
    "teacher-profile:status-updated",
    "teacher-profile:created",
    "teacher-profile:updated",
  ]);

  const run = async (work: () => Promise<unknown>, done: string, failed: string) => {
    setBusy(true);
    try {
      await work();
      toast.success(done);
      setRejecting(null);
      setSelected(null);
      fetchData();
    } catch (err) {
      toast.error(getErrorMessage(err, failed));
    } finally {
      setBusy(false);
    }
  };

  const approve = (t: TeacherProfile, labels: TeacherLabels) =>
    run(() => teacherService.approve(t._id, "verified", { labels }), "Teacher approved", "Failed to approve the teacher");
  const sendForReview = (t: TeacherProfile) =>
    run(() => teacherService.approve(t._id, "in_review"), "Profile sent for review", "Failed to send the profile for review");
  const saveLabels = (t: TeacherProfile, labels: TeacherLabels) =>
    run(() => labelService.setForTeacher(t._id, labels), "Labels saved", "Couldn't save the labels");
  const reject = (rejectionReason: string, rejectionRemarks?: string) => {
    if (!rejecting) return;
    void run(
      () => teacherService.approve(rejecting._id, "rejected", { rejectionReason, rejectionRemarks }),
      "Teacher request rejected",
      "Failed to reject the teacher",
    );
  };

  const statusText = statusFilter ? `${labelFor("teacherStatus", statusFilter).toLowerCase()} ` : "";

  return (
    <div>
      <PageHeader title="Teacher Requests" subtitle="Review and verify teacher profiles" />
      <Toolbar>
        <FilterPills label="Verification status" options={STATUS_TABS} value={statusFilter} onChange={setStatusFilter} />
        <ToolbarSpacer />
        <CompactSearch className="sm:w-96" value={search} onChange={setSearch} placeholder="Search name, phone, address, qualification…" />
      </Toolbar>

      {loading ? (
        <Loading />
      ) : requests.length === 0 ? (
        <EmptyState
          message={search.trim() ? `No ${statusText}requests match "${search.trim()}"` : `No ${statusText || "verification "}requests`}
        />
      ) : (
        <DataTable compact columns={teacherColumns} data={requests} onRowClick={setSelected} minWidth={900} maxHeight="fill" />
      )}

      <TeacherReviewModal
        teacher={selected}
        busy={busy}
        onClose={() => setSelected(null)}
        onEdit={setEditing}
        onReject={setRejecting}
        onApprove={approve}
        onSendForReview={sendForReview}
        onSaveLabels={saveLabels}
      />
      <TeacherEditModal
        teacher={editing}
        onClose={() => setEditing(null)}
        onSaved={(profile) => {
          setSelected((current) => (current ? { ...current, ...profile, user: profile.user ?? current.user } : current));
          fetchData();
        }}
      />
      <RejectTeacherDialog teacher={rejecting} busy={busy} onClose={() => setRejecting(null)} onConfirm={reject} />
    </div>
  );
}
