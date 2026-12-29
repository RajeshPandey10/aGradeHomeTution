"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, TriangleAlert } from "lucide-react";
import { PageHeader } from "@/components/admin/DataTable";
import { EmptyState, Loading } from "@/components/admin/UI";
import { useToast } from "@/hooks/useToast";
import { getErrorMessage } from "@/lib/errors";
import { fcmErrorText } from "@/lib/fcmErrors";
import { formatShortDate, formatTime } from "@/lib/nepalTime";
import { useRealtimeRefresh } from "@/lib/socket";
import { pushFailureService, type FailedDevice, type PushFailure, type PushFailurePage } from "@/services/pushFailureService";

const PAGE_SIZE = 20;

function FailedSend({ send }: { send: PushFailure }) {
  const [all, setAll] = useState<FailedDevice[] | null>(null);
  const [loadingAll, setLoadingAll] = useState(false);
  const toast = useToast();
  const devices = all ?? send.failures;

  const showAll = async () => {
    setLoadingAll(true);
    try {
      setAll((await pushFailureService.devices(send._id)).data);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load the devices"));
    } finally {
      setLoadingAll(false);
    }
  };
  return (
    <li className={`rounded-xl border bg-white p-4 ${send.problem ? "border-red-300" : "border-slate-200"}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0 flex-1 basis-72">
          <p className="flex flex-wrap items-center gap-2 font-medium text-slate-900">
            {send.title || send.label}
            {send.problem && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
                <TriangleAlert size={12} /> Problem
              </span>
            )}
          </p>
          <p className="mt-0.5 text-sm text-slate-500">
            {formatShortDate(send.at)}, {formatTime(send.at)} · {send.label}
            {send.sender?.name ? ` · by ${send.sender.name}` : ""}
          </p>
        </div>
        <p className="text-sm tabular-nums text-slate-700">
          <strong className="text-red-700">{send.failed}</strong> of {send.devices} phones failed ·{" "}
          <span className="text-emerald-700">{send.delivered} accepted</span>
        </p>
      </div>

      <ul className="mt-2 space-y-0.5 text-sm text-slate-700">
        {send.error && <li className="text-red-700">Firebase didn&apos;t take the message: {send.error}</li>}
        {send.errorCodes.map((e) => (
          <li key={e.code}>{e.count} × {fcmErrorText(e.code)}</li>
        ))}
      </ul>

      {devices.length > 0 ? (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-medium text-blue-700 hover:text-blue-900">Which devices failed</summary>
          <ul className="mt-2 max-h-96 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
            {devices.map((f, i) => (
              <li key={i} className="px-3 py-2">
                <div className="flex flex-wrap justify-between gap-x-4">
                  <span className="text-slate-900">
                    {f.user?.name || "Deleted account"}{" "}
                    <span className="text-slate-500">{f.user?.phoneNumber || f.user?.email || ""}</span>
                  </span>
                  <span className="text-slate-700">{fcmErrorText(f.code)}</span>
                </div>
                <p className="mt-0.5 break-words text-xs text-slate-500">
                  {f.tokenEnd && (
                    <>
                      Device <span className="font-mono">…{f.tokenEnd}</span>
                      {f.deviceSeenAt ? `, last seen ${formatShortDate(f.deviceSeenAt)} ${formatTime(f.deviceSeenAt)}` : ""}
                      {" · "}
                    </>
                  )}
                  <span className="font-mono">{f.code}</span>
                  {f.message ? `: ${f.message}` : ""}
                </p>
              </li>
            ))}
          </ul>
          {send.failed > devices.length && (
            <p className="mt-1 text-slate-500">
              Showing {devices.length} of {send.failed}.{" "}
              {!all && (
                <button type="button" onClick={showAll} disabled={loadingAll} className="cursor-pointer font-medium text-blue-700 hover:text-blue-900 disabled:opacity-50">
                  Show all
                </button>
              )}
            </p>
          )}
        </details>
      ) : (
        <p className="mt-2 text-sm text-slate-500">Which devices failed wasn&apos;t recorded for this send.</p>
      )}

      {send.seenAt && (
        <p className="mt-2 text-xs text-slate-500">
          Seen by {send.seenBy?.name || "an admin"}, {formatShortDate(send.seenAt)} {formatTime(send.seenAt)}
        </p>
      )}
    </li>
  );
}

export default function PushFailuresPage() {
  const [data, setData] = useState<PushFailurePage | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const toast = useToast();

  const load = useCallback(async () => {
    try {
      setData((await pushFailureService.list(page, PAGE_SIZE)).data);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load failed pushes"));
    } finally {
      setLoading(false);
    }
  }, [page, toast]);

  useEffect(() => { load(); }, [load]);
  useRealtimeRefresh(load, ["push:problem", "push:problems-seen"], 500);

  const totalPages = Math.max(1, data?.totalPages ?? 1);
  const pageButton =
    "inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <div>
      <PageHeader
        title="Failed Pushes"
        subtitle="Notifications that didn't reach every phone. You are warned when at least 3 phones and 20% of a send fail; uninstalled apps don't count."
      />
      {loading ? (
        <Loading />
      ) : !data?.sends.length ? (
        <EmptyState message="No failed pushes" />
      ) : (
        <ul className="space-y-3">
          {data.sends.map((send) => <FailedSend key={send._id} send={send} />)}
        </ul>
      )}
      {totalPages > 1 && (
        <div className="mt-5 flex items-center justify-between">
          <p className="text-sm text-slate-500">Page {page} of {totalPages} ({data?.total} sends)</p>
          <div className="flex items-center gap-2">
            <button type="button" className={pageButton} disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft size={16} /> Prev
            </button>
            <button type="button" className={pageButton} disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Next <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
