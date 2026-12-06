"use client";

import { useEffect, useState, useCallback } from "react";
import {
  CheckCircle,
  XCircle,
  Eye,
  ExternalLink,
  FileText,
  ArrowLeft,
  Loader2,
  AlertTriangle,
  Phone,
} from "lucide-react";
import { useRealtimeRefresh } from "@/lib/socket";
import { teacherService, TeacherProfile } from "@/services/teacherService";
import { useToast } from "@/hooks/useToast";
import { getImageUrl } from "@/lib/image";
import { PageHeader, DataTable } from "@/components/admin/DataTable";
import {
  ActionButton,
  ActionButtonSolid,
  Loading,
  EmptyState,
  StatusBadge,
  TeacherAvatar,
} from "@/components/admin/UI";
import { Modal } from "@/components/admin/Modal";
import PdfViewer from "@/components/admin/pdf-viewer";
import { SearchInput } from "@/components/admin/SearchInput";
import { getErrorMessage } from "@/lib/errors";
import { labelFor, optionsFor, type TeacherStatus } from "@/lib/enums";

const STATUS_TABS = [{ label: "All", value: "" } as const, ...optionsFor("teacherStatus")];

const OTHER = "__other__";

/** Rejection reasons an admin picks from (the text stays editable). */
const REJECTION_REASONS = [
  "Invalid CV",
  "Invalid ID",
  "Invalid ID and CV",
  "Qualification insufficient",
  "Experience insufficient",
  "Unclear profile photo",
] as const;

/** Remarks shown to the teacher (the text stays editable). */
const REJECTION_REMARKS = [
  "Please upload a valid CV.",
  "Please upload a valid identification document such as Citizenship, NID, PAN, Driving license or any other identification document.",
  "Additional relevant teaching experience is required.",
  "Please upload a clear profile photo.",
  "Qualification does not meet the platform's requirements.",
] as const;

/** The remark that usually goes with a reason, filled in until the admin edits it. */
const REMARK_FOR_REASON: Record<string, string> = {
  "Invalid CV": REJECTION_REMARKS[0],
  "Invalid ID": REJECTION_REMARKS[1],
  "Invalid ID and CV": `${REJECTION_REMARKS[0]} ${REJECTION_REMARKS[1]}`,
  "Qualification insufficient": REJECTION_REMARKS[4],
  "Experience insufficient": REJECTION_REMARKS[2],
  "Unclear profile photo": REJECTION_REMARKS[3],
};

export default function TeacherRequestsPage() {
  const [requests, setRequests] = useState<TeacherProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<TeacherProfile | null>(null);
  const [rejectTarget, setRejectTarget] = useState<TeacherProfile | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [rejectionRemarks, setRejectionRemarks] = useState("");
  const [reasonChoice, setReasonChoice] = useState("");
  const [remarkChoice, setRemarkChoice] = useState("");
  // The remark text was filled in from the reason (so a new reason may replace it)
  const [remarkAuto, setRemarkAuto] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);
  const [viewingDoc, setViewingDoc] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<TeacherStatus | "">("");
  const [search, setSearch] = useState("");
  const toast = useToast();

  const fetchData = useCallback(async () => {
    try {
      const res = await teacherService.getRequests(
        statusFilter || undefined,
        search.trim() || undefined,
      );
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

  const handleApprove = useCallback(
    async (profileId: string, status: TeacherStatus = "verified") => {
      setProcessing(profileId);
      try {
        await teacherService.approve(profileId, status);
        toast.success(
          status === "verified"
            ? "Teacher approved successfully"
            : "Profile sent for review",
        );
        setSelected(null);
        fetchData();
      } catch (err) {
        toast.error(getErrorMessage(err, "Failed to update teacher status"));
      } finally {
        setProcessing(null);
      }
    },
    [fetchData, toast],
  );

  const handleReject = useCallback(async () => {
    if (!rejectTarget) return;
    if (!rejectionReason.trim()) {
      toast.error("Rejection reason is required");
      return;
    }
    setProcessing(rejectTarget._id);
    try {
      await teacherService.approve(
        rejectTarget._id,
        "rejected",
        rejectionReason.trim(),
        rejectionRemarks.trim() || undefined,
      );
      toast.success("Teacher request rejected");
      setRejectTarget(null);
      setRejectionReason("");
      setRejectionRemarks("");
      setSelected(null);
      fetchData();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to reject teacher"));
    } finally {
      setProcessing(null);
    }
  }, [rejectTarget, rejectionReason, rejectionRemarks, fetchData, toast]);

  const openReject = (profile: TeacherProfile) => {
    setRejectTarget(profile);
    setRejectionReason("");
    setRejectionRemarks("");
    setReasonChoice("");
    setRemarkChoice("");
    setRemarkAuto(true);
  };

  const chooseReason = (choice: string) => {
    setReasonChoice(choice);
    setRejectionReason(choice === OTHER ? "" : choice);
    const suggested = REMARK_FOR_REASON[choice];
    if (remarkAuto && suggested) {
      setRejectionRemarks(suggested);
      setRemarkChoice(REJECTION_REMARKS.includes(suggested as (typeof REJECTION_REMARKS)[number]) ? suggested : OTHER);
    }
  };

  const chooseRemark = (choice: string) => {
    setRemarkChoice(choice);
    setRejectionRemarks(choice === OTHER ? "" : choice);
    setRemarkAuto(false);
  };

  return (
    <div>
      <PageHeader
        title="Teacher Verification"
        subtitle="Review and verify teacher profiles"
      />

      <SearchInput
        value={search}
        onChange={setSearch}
        placeholder="Search name, email, phone, address, qualification…"
        shown={requests.length}
      />

      {/* Status Filter Tabs */}
      <div className="flex gap-1.5 mb-5 flex-wrap">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value}
            onClick={() => setStatusFilter(tab.value)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              statusFilter === tab.value
                ? "bg-blue-600 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Profile Detail Modal */}
      <Modal
        open={!!selected}
        onClose={() => {
          setSelected(null);
          setViewingDoc(null);
        }}
        title={viewingDoc ? "Document Viewer" : "Profile Details"}
        wide={!!viewingDoc}
      >
        {selected && !viewingDoc && (
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-3 mb-1">
              {selected.profilePicture ? (
                <button
                  onClick={() => setViewingDoc(getImageUrl(selected.profilePicture))}
                  title="View full photo"
                  className="cursor-zoom-in rounded-full"
                >
                  <TeacherAvatar
                    name={selected.name || selected.user?.name}
                    src={getImageUrl(selected.profilePicture)}
                    size={64}
                  />
                </button>
              ) : (
                <TeacherAvatar name={selected.name || selected.user?.name} size={64} />
              )}
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <StatusBadge status={selected.status} kind="teacherStatus" />
                  {selected.createdAt && (
                    <span className="text-slate-400 text-xs">
                      Submitted {new Date(selected.createdAt).toLocaleDateString()}
                    </span>
                  )}
                </div>
                {!selected.profilePicture && (
                  <p className="text-xs text-slate-400 italic">No profile photo</p>
                )}
              </div>
            </div>

            {[
              ["Name", selected.name || selected.user?.name],
              ["Email", selected.user?.email],
              [
                "Phone",
                selected.phone || selected.user?.phoneNumber || "Not provided",
              ],
              ["Gender", selected.gender],
              ["Address", selected.address],
              ["Qualification", selected.academicQualification],
              ["Experience", selected.experience],
              ["About", selected.about],
            ]
              .filter(([, v]) => v)
              .map(([label, value]) => (
                <div key={label as string}>
                  <span className="font-medium text-slate-400 text-xs uppercase tracking-wider">
                    {label as string}
                  </span>
                  <p
                    className={`mt-0.5 ${value === "Not provided" ? "text-slate-400 italic" : "text-slate-900"}`}
                  >
                    {label === "Phone" && (
                      <Phone size={13} className="inline mr-1.5 -mt-0.5" />
                    )}
                    {value as string}
                  </p>
                </div>
              ))}

            {selected.status === "rejected" && selected.rejectionReason && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-3 mt-2">
                <span className="font-medium text-red-600 text-xs uppercase tracking-wider">
                  Rejection Reason
                </span>
                <p className="text-red-800 mt-0.5 font-medium">
                  {selected.rejectionReason}
                </p>
                {selected.rejectionRemarks && (
                  <>
                    <span className="font-medium text-red-600 text-xs uppercase tracking-wider mt-2 block">
                      Remarks
                    </span>
                    <p className="text-red-700 mt-0.5">
                      {selected.rejectionRemarks}
                    </p>
                  </>
                )}
                {selected.rejectedAt && (
                  <p className="text-red-400 text-xs mt-2">
                    Rejected on{" "}
                    {new Date(selected.rejectedAt).toLocaleDateString()}
                  </p>
                )}
              </div>
            )}

            {(() => {
              const cvUrl = selected.cv;
              return cvUrl ? (
                <div>
                  <span className="font-medium text-slate-400 text-xs uppercase tracking-wider">
                    CV
                  </span>
                  <p className="mt-0.5">
                    <button
                      onClick={() => setViewingDoc(getImageUrl(cvUrl))}
                      className="inline-flex items-center gap-1 text-blue-600 hover:underline text-sm"
                    >
                      <FileText size={14} /> View CV <ExternalLink size={12} />
                    </button>
                  </p>
                </div>
              ) : null;
            })()}
            {(() => {
              const ids = selected.identification;
              return ids?.length ? (
                <div>
                  <span className="font-medium text-slate-400 text-xs uppercase tracking-wider">
                    Identification
                  </span>
                  <div className="mt-0.5 space-y-1">
                    {ids.map((url, i) => (
                      <button
                        key={i}
                        onClick={() => setViewingDoc(getImageUrl(url))}
                        className="inline-flex items-center gap-1 text-blue-600 hover:underline text-sm"
                      >
                        <FileText size={14} /> ID {i + 1}{" "}
                        <ExternalLink size={12} />
                      </button>
                    ))}
                  </div>
                </div>
              ) : null;
            })()}
            <div className="flex gap-3 justify-end pt-4 border-t border-slate-200 mt-4">
              <ActionButton
                icon={XCircle}
                label="Close"
                onClick={() => setSelected(null)}
                color="slate"
              />
              {selected.status === "in_review" && (
                <>
                  <ActionButtonSolid
                    icon={XCircle}
                    label="Reject"
                    onClick={() => openReject(selected)}
                    disabled={processing === selected._id}
                    color="red"
                  />
                  <ActionButtonSolid
                    icon={CheckCircle}
                    label="Approve"
                    onClick={() => handleApprove(selected._id)}
                    disabled={processing === selected._id}
                    color="emerald"
                  />
                </>
              )}
              {selected.status === "rejected" && (
                <>
                  <ActionButtonSolid
                    icon={XCircle}
                    label="Re-reject"
                    onClick={() => openReject(selected)}
                    disabled={processing === selected._id}
                    color="red"
                  />
                  <ActionButtonSolid
                    icon={CheckCircle}
                    label="Re-approve"
                    onClick={() => handleApprove(selected._id)}
                    disabled={processing === selected._id}
                    color="emerald"
                  />
                </>
              )}
              {selected.status === "unverified" && (
                <ActionButtonSolid
                  icon={CheckCircle}
                  label="Send for Review"
                  onClick={() => handleApprove(selected._id, "in_review")}
                  disabled={processing === selected._id}
                  color="blue"
                />
              )}
            </div>
          </div>
        )}
        {selected && viewingDoc && (
          <div className="flex flex-col h-full">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 mb-3">
              <button
                onClick={() => setViewingDoc(null)}
                className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 text-sm"
              >
                <ArrowLeft size={16} /> Back to profile
              </button>
              <a
                href={getImageUrl(viewingDoc)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:underline text-sm inline-flex items-center gap-1"
              >
                <ExternalLink size={14} /> Open in new tab
              </a>
            </div>
            {viewingDoc.match(/\.(jpg|jpeg|png|gif|webp)(\?|$)/i) ? (
              <div className="flex items-center justify-center bg-slate-100 rounded-lg min-h-125 p-4">
                <img
                  src={viewingDoc}
                  alt="Document"
                  className="max-w-full max-h-[70vh] object-contain rounded-lg shadow-md"
                />
              </div>
            ) : (
              <PdfViewer url={viewingDoc} />
            )}
          </div>
        )}
      </Modal>

      {/* Rejection Dialog with Reason + Remarks */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => {
              if (!processing) {
                setRejectTarget(null);
              }
            }}
          />
          <div
            className="relative bg-white rounded-xl shadow-2xl w-full max-w-md mx-4 p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col items-center text-center mb-4">
              <div className="w-12 h-12 rounded-full flex items-center justify-center mb-3 bg-red-100 text-red-600">
                <AlertTriangle size={24} />
              </div>
              <h2 className="text-lg font-semibold text-slate-900">
                Reject Teacher Profile
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Rejecting{" "}
                <span className="font-medium text-slate-700">
                  {rejectTarget.name || rejectTarget.user?.name}
                </span>
                . The teacher will be notified via email, push notification, and
                in-app notification.
              </p>
            </div>
            <div className="space-y-4">
              <div>
                <label htmlFor="reject-reason" className="block text-sm font-medium text-slate-700 mb-1">
                  Reason <span className="text-red-500">*</span>
                </label>
                <select
                  id="reject-reason"
                  value={reasonChoice}
                  onChange={(e) => chooseReason(e.target.value)}
                  disabled={!!processing}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-500"
                >
                  <option value="">Choose a reason…</option>
                  {REJECTION_REASONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                  <option value={OTHER}>Other (type your own)</option>
                </select>
                {reasonChoice && (
                  <input
                    type="text"
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="Type the reason"
                    aria-label="Reason text (you can edit it)"
                    className="mt-2 w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent"
                    disabled={!!processing}
                    autoFocus={reasonChoice === OTHER}
                  />
                )}
                {reasonChoice && reasonChoice !== OTHER && (
                  <p className="mt-1 text-xs text-slate-400">You can edit the text above.</p>
                )}
              </div>
              <div>
                <label htmlFor="reject-remark" className="block text-sm font-medium text-slate-700 mb-1">
                  Remarks <span className="text-slate-400">(shown to the teacher)</span>
                </label>
                <select
                  id="reject-remark"
                  value={remarkChoice}
                  onChange={(e) => chooseRemark(e.target.value)}
                  disabled={!!processing}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-500"
                >
                  <option value="">No remark</option>
                  {REJECTION_REMARKS.map((r) => (
                    <option key={r} value={r}>{r.length > 70 ? `${r.slice(0, 67)}…` : r}</option>
                  ))}
                  <option value={OTHER}>Other (type your own)</option>
                </select>
                {(remarkChoice || rejectionRemarks) && (
                  <textarea
                    value={rejectionRemarks}
                    onChange={(e) => {
                      setRejectionRemarks(e.target.value);
                      setRemarkAuto(false);
                    }}
                    placeholder="Type the remark"
                    aria-label="Remark text (you can edit it)"
                    rows={3}
                    className="mt-2 w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent resize-none"
                    disabled={!!processing}
                  />
                )}
              </div>
            </div>
            <div className="flex gap-3 mt-5">
              <button
                onClick={() => {
                  setRejectTarget(null);
                  setRejectionReason("");
                  setRejectionRemarks("");
                  setReasonChoice("");
                  setRemarkChoice("");
                }}
                disabled={!!processing}
                className="flex-1 px-4 py-2.5 border border-slate-300 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-40 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleReject}
                disabled={!!processing || !rejectionReason.trim()}
                className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium text-white bg-red-600 hover:bg-red-700 transition-colors disabled:opacity-40 cursor-pointer inline-flex items-center justify-center gap-2"
              >
                {processing && <Loader2 size={16} className="animate-spin" />}
                {processing ? "Rejecting..." : "Reject"}
              </button>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <Loading />
      ) : requests.length === 0 ? (
        <EmptyState
          message={
            search.trim()
              ? `No ${statusFilter ? `${labelFor("teacherStatus", statusFilter).toLowerCase()} ` : ""}requests match "${search.trim()}"`
              : statusFilter
                ? `No ${labelFor("teacherStatus", statusFilter).toLowerCase()} requests`
                : "No verification requests"
          }
        />
      ) : (
        <DataTable
          columns={[
            {
              key: "name",
              header: "Name",
              render: (r) => (
                <span className="inline-flex items-center gap-2.5">
                  <TeacherAvatar
                    name={r.name || r.user?.name}
                    src={r.profilePicture ? getImageUrl(r.profilePicture) : null}
                    size={32}
                  />
                  <span className="font-medium text-slate-900">
                    {r.name || r.user?.name}
                  </span>
                </span>
              ),
            },
            {
              key: "email",
              header: "Email",
              render: (r) => (
                <span className="text-slate-500">{r.user?.email || "—"}</span>
              ),
            },
            {
              key: "phone",
              header: "Phone",
              render: (r) => (
                <span className="inline-flex items-center gap-1.5 text-slate-500">
                  <Phone size={13} />
                  {r.phone || r.user?.phoneNumber || "Not provided"}
                </span>
              ),
            },
            {
              key: "qualification",
              header: "Qualification",
              render: (r) => (
                <span className="text-slate-500 max-w-64 inline-block truncate">
                  {r.academicQualification || "—"}
                </span>
              ),
            },
            {
              key: "status",
              header: "Status",
              render: (r) => (
                <div>
                  <StatusBadge status={r.status} kind="teacherStatus" />
                  {r.status === "rejected" && r.rejectionReason && (
                    <p
                      className="text-red-500 text-xs mt-0.5 max-w-48 truncate"
                      title={r.rejectionReason}
                    >
                      {r.rejectionReason}
                    </p>
                  )}
                </div>
              ),
            },
            {
              key: "actions",
              header: "",
              render: (r) => (
                <div className="flex gap-1.5 justify-end">
                  <ActionButton
                    icon={Eye}
                    label="View"
                    onClick={() => setSelected(r)}
                    color="blue"
                  />
                  {r.status === "in_review" && (
                    <>
                      <ActionButton
                        icon={XCircle}
                        label="Reject"
                        onClick={() => openReject(r)}
                        disabled={processing === r._id}
                        color="red"
                      />
                      <ActionButton
                        icon={CheckCircle}
                        label="Approve"
                        onClick={() => handleApprove(r._id)}
                        disabled={processing === r._id}
                        color="emerald"
                      />
                    </>
                  )}
                  {r.status === "rejected" && (
                    <ActionButton
                      icon={CheckCircle}
                      label="Re-approve"
                      onClick={() => handleApprove(r._id)}
                      disabled={processing === r._id}
                      color="emerald"
                    />
                  )}
                  {r.status === "unverified" && (
                    <ActionButton
                      icon={CheckCircle}
                      label="Review"
                      onClick={() => handleApprove(r._id, "in_review")}
                      disabled={processing === r._id}
                      color="blue"
                    />
                  )}
                </div>
              ),
            },
          ]}
          data={requests}
        />
      )}
    </div>
  );
}
