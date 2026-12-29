"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { TriangleAlert } from "lucide-react";
import { useToast } from "@/hooks/useToast";
import { getErrorMessage } from "@/lib/errors";
import { describePushProblem } from "@/lib/fcmErrors";
import { formatShortDate, formatTime } from "@/lib/nepalTime";
import { useSocket } from "@/lib/socket";
import { pushFailureService, type PushProblem } from "@/services/pushFailureService";

const FAILED_PUSHES = "/admin/push-failures";

/**
 * Shown on every page while pushes have been failing and no admin has marked
 * it as seen, so a failure is noticed even if nobody was online for the alert.
 */
export default function PushProblemBanner() {
  const pathname = usePathname();
  const toast = useToast();
  const [state, setState] = useState<{ unseen: number; latest: PushProblem | null }>({ unseen: 0, latest: null });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setState((await pushFailureService.unseen()).data);
    } catch {
      // Leave the banner as it is; it is checked again on the next event or page.
    }
  }, []);

  // Again on each page change: covers events missed while the socket was down
  useEffect(() => { load(); }, [load, pathname]);
  useSocket({ "push:problem": load, "push:problems-seen": load });

  const { unseen, latest } = state;
  if (!latest) return null;

  const markSeen = async () => {
    setSaving(true);
    try {
      await pushFailureService.markSeen(latest.at);
      await load();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not mark it as seen"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div role="alert" className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900 sm:px-6">
      <TriangleAlert size={18} className="shrink-0 text-red-600" />
      <p className="min-w-0 flex-1 basis-64">
        <strong>{unseen > 1 ? `${unseen} push notifications failed.` : "A push notification failed."}</strong>{" "}
        {unseen > 1 ? "Latest: " : ""}
        {latest.title || latest.label}, {formatShortDate(latest.at)} {formatTime(latest.at)}. {describePushProblem(latest)}
      </p>
      <div className="flex gap-2">
        {pathname !== FAILED_PUSHES && (
          <Link href={FAILED_PUSHES} className="rounded-lg bg-red-600 px-3 py-1.5 font-medium text-white hover:bg-red-700">
            See details
          </Link>
        )}
        <button
          type="button"
          onClick={markSeen}
          disabled={saving}
          className="cursor-pointer rounded-lg border border-red-300 bg-white px-3 py-1.5 font-medium text-red-800 hover:bg-red-100 disabled:opacity-50"
        >
          Mark as seen
        </button>
      </div>
    </div>
  );
}
