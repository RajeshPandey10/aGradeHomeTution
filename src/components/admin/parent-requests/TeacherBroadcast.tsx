"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, CheckCircle2, Loader2, PauseCircle, Square } from "lucide-react";
import { Modal } from "@/components/admin/Modal";
import { labelFor } from "@/lib/enums";
import { formatShortDate, formatTime } from "@/lib/nepalTime";
import { useSocket } from "@/lib/socket";
import {
  parentService,
  populatedUser,
  type ParentProfile,
  type TeacherBroadcast,
  type TeacherBroadcastInfo,
  type TeacherBroadcastPlan,
} from "@/services/parentService";

// While a send is running and the socket is down, the panel still moves on
const POLL_MS = 15_000;

/**
 * The request's "Notify all teachers" state, kept live: refetched when the
 * server announces a change for this request (teacher-broadcast:updated),
 * every 15 s while a send is running, and when `refreshKey` changes.
 */
export function useTeacherBroadcast(requestId: string | null, refreshKey?: unknown) {
  // Kept with the request it belongs to, so another request never shows it
  const [loaded, setLoaded] = useState<{ id: string; info: TeacherBroadcastInfo } | null>(null);
  const idRef = useRef(requestId);
  useEffect(() => {
    idRef.current = requestId;
  }, [requestId]);

  const load = useCallback(async () => {
    const id = idRef.current;
    if (!id) return;
    try {
      const res = await parentService.teacherBroadcast(id);
      if (idRef.current === id) setLoaded({ id, info: res.data });
    } catch {
      /* keep what is shown; the next update or poll tries again */
    }
  }, []);
  const info = loaded && loaded.id === requestId ? loaded.info : null;

  useEffect(() => {
    if (requestId) void load();
  }, [requestId, refreshKey, load]);

  useSocket({
    "teacher-broadcast:updated": (payload?: { tuitionRequest?: string }) => {
      if (payload?.tuitionRequest && String(payload.tuitionRequest) === idRef.current) void load();
    },
  });

  const running = info?.current?.status === "running";
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(timer);
  }, [running, load]);

  return { info, reload: load };
}

/** "45 s", "1 min", "5.5 min" */
export const formatSpan = (ms: number) => {
  if (ms < 60_000) return `${Math.max(0, Math.round(ms / 1000))} s`;
  const minutes = Math.round((ms / 60_000) * 2) / 2;
  return `${minutes} min`;
};

/** How a send is split, in words: "12 batches of up to 25, 30 s apart, about 5.5 min". */
export const describePlan = (plan: Pick<TeacherBroadcastPlan, "batches" | "batchSize" | "intervalMs" | "durationMs">) =>
  plan.batches <= 1
    ? "all at once"
    : `${plan.batches} batches of up to ${plan.batchSize}, ${formatSpan(plan.intervalMs)} apart, about ${formatSpan(plan.durationMs)}`;

const when = (value?: string | null) => (value ? `${formatShortDate(value)}, ${formatTime(value)}` : "");

/** Why a send stopped, in words. */
const stopReasonText = (b: TeacherBroadcast) => {
  const reason = b.stopReason || "";
  if (reason === "admin") {
    const name = populatedUser(b.stoppedBy)?.name;
    return name ? `stopped by ${name}` : "stopped by an admin";
  }
  if (reason === "request_deleted") return "the request was deleted";
  if (reason === "request_fulfilled") return "the request was filled";
  if (reason === "request_under_review") return "a teacher paid to book it";
  if (reason.startsWith("request_")) {
    return `the request is now "${labelFor("requestStatus", reason.slice("request_".length))}"`;
  }
  return "stopped";
};

/** Seconds until `at`, ticking each second while `active`. */
function useCountdown(at: string | null, active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [active]);
  return at ? Math.max(0, Math.ceil((new Date(at).getTime() - now) / 1000)) : null;
}

/** The latest send: live progress with Stop while running, otherwise how it ended. */
export function TeacherBroadcastPanel({
  broadcast,
  onStop,
}: {
  broadcast: TeacherBroadcast;
  onStop: () => void;
}) {
  const b = broadcast;
  const running = b.status === "running";
  const nextIn = useCountdown(b.nextBatchAt, running);
  const percent = b.total ? Math.min(100, Math.round((b.sent / b.total) * 100)) : 0;
  const reach =
    b.devices > 0
      ? `${b.delivered} of ${b.devices} devices reached${b.failed ? ` · ${b.failed} failed` : ""}`
      : "no devices reached (in-app inbox only)";

  if (running) {
    return (
      <div className="rounded-lg border border-orange-200 bg-orange-50 p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <BellRing size={16} className="shrink-0 text-orange-600" aria-hidden />
          <p className="min-w-0 flex-1 font-semibold text-orange-900">Notifying all teachers</p>
          <button
            type="button"
            onClick={onStop}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-orange-300 bg-white px-3 py-1 text-xs font-medium text-orange-800 hover:bg-orange-100"
          >
            <Square size={11} aria-hidden /> Stop
          </button>
        </div>
        <div
          className="mt-2.5 h-2 overflow-hidden rounded-full bg-orange-100"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={b.total}
          aria-valuenow={b.sent}
          aria-label="Teachers notified"
        >
          <div className="h-full rounded-full bg-orange-500 transition-[width] duration-500" style={{ width: `${percent}%` }} />
        </div>
        <p className="mt-2 text-sm text-orange-900">
          <span className="font-semibold tabular-nums">{b.sent}</span> of <span className="tabular-nums">{b.total}</span> teachers · batch{" "}
          {b.batchesSent} of {b.totalBatches}
        </p>
        <p className="mt-0.5 text-xs text-orange-800">
          {b.sent < b.total
            ? nextIn
              ? `Next batch of ${Math.min(b.batchSize, b.total - b.sent)} in ${nextIn} s`
              : "Sending the next batch…"
            : "Finishing…"}
          {b.estimatedFinishAt ? ` · done about ${formatTime(b.estimatedFinishAt)}` : ""}
          {" · "}
          {reach}
        </p>
      </div>
    );
  }

  const completed = b.status === "completed";
  const Icon = completed ? CheckCircle2 : PauseCircle;
  return (
    <div className={`flex items-start gap-2.5 rounded-lg border p-3 ${completed ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-slate-50"}`}>
      <Icon size={16} className={`mt-0.5 shrink-0 ${completed ? "text-emerald-600" : "text-slate-500"}`} aria-hidden />
      <div className="min-w-0 text-sm">
        <p className={`font-medium ${completed ? "text-emerald-900" : "text-slate-800"}`}>
          {completed
            ? `Sent to all ${b.total} teachers`
            : `Notify all teachers stopped at ${b.sent} of ${b.total}: ${stopReasonText(b)}`}
        </p>
        <p className={`mt-0.5 text-xs ${completed ? "text-emerald-800" : "text-slate-600"}`}>
          {completed ? "Finished" : "Stopped"} {when(b.finishedAt || b.startedAt)}
          {populatedUser(b.sender)?.name ? ` · started by ${populatedUser(b.sender)?.name}` : ""} · {reach}
        </p>
      </div>
    </div>
  );
}

/** Confirms a new send, with how it will be split. */
export function NotifyTeachersDialog({
  request,
  info,
  busy,
  onClose,
  onConfirm,
}: {
  request: ParentProfile | null;
  info: TeacherBroadcastInfo | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const plan = info?.plan;
  const previous = info?.current && info.current.status !== "running" ? info.current : null;
  const place = (request?.location || "").split(",")[0].trim();
  return (
    <Modal
      open={!!request}
      onClose={() => !busy && onClose()}
      title="Notify all teachers"
      footer={
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="flex-1 cursor-pointer rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy || !plan || plan.total === 0}
            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-orange-700 disabled:opacity-40"
          >
            {busy && <Loader2 size={16} className="animate-spin" />}
            {busy ? "Starting…" : plan ? `Send to ${plan.total} ${plan.total === 1 ? "teacher" : "teachers"}` : "Send"}
          </button>
        </div>
      }
    >
      <div className="space-y-3 text-sm text-slate-700">
        <p>
          Every teacher gets <span className="font-medium text-slate-900">&ldquo;Tuition available&rdquo;</span> for{" "}
          <span className="font-medium text-slate-900">{request?.name || "this request"}</span>
          {place ? ` in ${place}` : ""}, in the app&apos;s inbox and as a push. Tapping it opens the tuition.
        </p>
        {plan ? (
          plan.total > 0 ? (
            <div className="rounded-lg border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-orange-900">
              <p className="font-semibold">
                {plan.total} {plan.total === 1 ? "teacher" : "teachers"}, {describePlan(plan)}
              </p>
              <p className="mt-0.5 text-xs text-orange-800">
                Sent in batches so the server isn&apos;t hit by every teacher opening the app at once.
              </p>
            </div>
          ) : (
            <p className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-slate-600">There are no teachers to notify.</p>
          )
        ) : (
          <p className="flex items-center gap-2 text-slate-500">
            <Loader2 size={14} className="animate-spin" /> Counting teachers…
          </p>
        )}
        <ul className="list-disc space-y-1 pl-5 text-slate-600">
          <li>Teachers who can apply hear first (verified, and verified for online teaching for an online tuition), then the nearest.</li>
          <li>It stops by itself once the request is booked, and you can stop it at any time.</li>
        </ul>
        {previous && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-amber-900">
            Already sent to {previous.sent} {previous.sent === 1 ? "teacher" : "teachers"} on {when(previous.startedAt)}. They will get it again.
          </p>
        )}
      </div>
    </Modal>
  );
}

/** Confirms stopping the running send. */
export function StopNotifyDialog({
  broadcast,
  busy,
  onClose,
  onConfirm,
}: {
  broadcast: TeacherBroadcast | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const left = broadcast ? Math.max(broadcast.total - broadcast.sent, 0) : 0;
  return (
    <Modal
      open={!!broadcast}
      onClose={() => !busy && onClose()}
      title="Stop notifying teachers?"
      footer={
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="flex-1 cursor-pointer rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            Keep sending
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-40"
          >
            {busy && <Loader2 size={16} className="animate-spin" />}
            {busy ? "Stopping…" : "Stop"}
          </button>
        </div>
      }
    >
      <p className="text-sm text-slate-700">
        {broadcast?.sent ?? 0} of {broadcast?.total ?? 0} teachers already have it and keep it.{" "}
        {left ? `The other ${left} won't be notified.` : ""}
      </p>
    </Modal>
  );
}
