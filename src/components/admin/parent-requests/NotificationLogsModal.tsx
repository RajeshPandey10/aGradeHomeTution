"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing, CheckCheck, Eye, MailOpen, RefreshCw, Smartphone, TriangleAlert, Users } from "lucide-react";
import { Modal } from "@/components/admin/Modal";
import { EmptyState, Loading, StatusBadge } from "@/components/admin/UI";
import { getErrorMessage } from "@/lib/errors";
import { formatShortDate, formatTime } from "@/lib/nepalTime";
import { parentService, type ParentProfile, type RequestNotificationLogs } from "@/services/parentService";

// Plain words for the Firebase error codes admins will see most
const ERROR_TEXT: Record<string, string> = {
  "messaging/registration-token-not-registered": "App uninstalled or logged out (device removed)",
  "messaging/invalid-registration-token": "Invalid device token (device removed)",
  "messaging/invalid-argument": "Invalid device token",
  "messaging/mismatched-credential": "Token from another Firebase project",
  "messaging/internal-error": "Firebase internal error (temporary)",
  "messaging/server-unavailable": "Firebase unavailable (temporary)",
  "messaging/quota-exceeded": "Sending quota exceeded",
  "messaging/third-party-auth-error": "Apple push (APNs) rejected it",
  "app/invalid-credential": "Server's Firebase credentials rejected",
};
const errorText = (code: string) => ERROR_TEXT[code] || code;

const pct = (n: number | null) => (n === null ? "—" : `${n}%`);

function Tile({
  icon: Icon,
  label,
  value,
  sub,
  tone = "text-slate-900",
}: {
  icon: React.ComponentType<{ size?: number; className?: string }>;
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-500">
        <Icon size={12} /> {label}
      </p>
      <p className={`mt-1 text-xl font-semibold tabular-nums ${tone}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-blue-600">{title}</h4>
      {children}
    </section>
  );
}

/**
 * Notification logs for one request: how many devices each notification
 * reached, which failed and why, how many people read it in the app, and
 * which teachers acted on it.
 */
export function NotificationLogsModal({
  request,
  onClose,
  onViewTeacher,
}: {
  request: ParentProfile | null;
  onClose: () => void;
  onViewTeacher: (userId: string) => void;
}) {
  const [data, setData] = useState<RequestNotificationLogs | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await parentService.notificationLogs(id);
      setData(res.data);
    } catch (err) {
      setError(getErrorMessage(err, "Couldn't load the notification logs"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!request) return;
    setData(null);
    void load(request._id);
  }, [request, load]);

  const t = data?.totals;

  return (
    <Modal
      open={!!request}
      onClose={onClose}
      size="xl"
      title={`Notification logs${request?.name ? ` — ${request.name}` : ""}`}
    >
      {error ? (
        <EmptyState message={error} />
      ) : !data ? (
        <Loading />
      ) : (
        <div className="space-y-6 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500">
              {data.trackingSince
                ? `Device delivery is tracked from ${formatShortDate(data.trackingSince)}; earlier sends only show in-app reads.`
                : "No notification has been sent since delivery tracking started."}
            </p>
            <button
              type="button"
              onClick={() => request && load(request._id)}
              disabled={loading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
            <Tile icon={BellRing} label="Notifications sent" value={t!.sends} sub={`${t!.recipients} recipients in total`} />
            <Tile icon={Smartphone} label="Devices reached" value={t!.devices} sub="Devices Firebase was asked to deliver to" />
            <Tile icon={CheckCheck} label="Delivered" value={t!.delivered} tone="text-emerald-700" sub={`Delivery rate ${pct(t!.deliveryRate)}`} />
            <Tile icon={TriangleAlert} label="Failed devices" value={t!.failed} tone={t!.failed ? "text-red-700" : "text-slate-900"} sub={`${t!.removed} dead devices removed`} />
            <Tile icon={MailOpen} label="Read in app" value={`${data.inbox.read}/${data.inbox.sent}`} sub={`Read rate ${pct(data.inbox.readRate)}`} />
            <Tile icon={Users} label="Teachers who acted" value={data.engagement.teachersInteracted} sub={`${data.engagement.opened} applied · ${data.engagement.paid} paid`} />
          </div>

          <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
            Audience now: <span className="font-semibold text-slate-900">{data.audience.teachers}</span>{" "}teachers (
            {data.audience.verifiedTeachers} verified), of whom{" "}
            <span className="font-semibold text-slate-900">{data.audience.teachersWithDevice}</span>{" "}have the app on a device
            that can receive notifications.
          </p>

          <Section title="Each send">
            {data.dispatches.length === 0 ? (
              <p className="text-slate-500">Nothing sent for this request yet.</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="table-text w-full min-w-[760px] text-lg">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/60 text-left text-[13px] uppercase tracking-wider text-slate-500">
                      <th className="px-3 py-3">When</th>
                      <th className="px-3 py-3">Notification</th>
                      <th className="px-3 py-3 text-right">Recipients</th>
                      <th className="px-3 py-3 text-right">No device</th>
                      <th className="px-3 py-3 text-right">Devices</th>
                      <th className="px-3 py-3 text-right">Delivered</th>
                      <th className="px-3 py-3 text-right">Failed</th>
                      <th className="px-3 py-3">Why it failed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.dispatches.map((d) => (
                      <tr key={d._id} className="align-top">
                        <td className="whitespace-nowrap px-3 py-4 text-slate-600">
                          {formatShortDate(d.at)}, {formatTime(d.at)}
                        </td>
                        <td className="px-3 py-4">
                          <p className="font-medium text-slate-900">{d.label}</p>
                          <p className="max-w-72 truncate text-xs text-slate-500" title={d.body || ""}>
                            {d.title}
                            {d.body ? ` — ${d.body}` : ""}
                          </p>
                        </td>
                        <td className="px-3 py-4 text-right tabular-nums">{d.recipients}</td>
                        <td className="px-3 py-4 text-right tabular-nums text-slate-500">{d.recipientsWithoutDevice}</td>
                        <td className="px-3 py-4 text-right tabular-nums">{d.devices}</td>
                        <td className="px-3 py-4 text-right font-medium tabular-nums text-emerald-700">{d.delivered}</td>
                        <td className={`px-3 py-4 text-right font-medium tabular-nums ${d.failed ? "text-red-700" : "text-slate-400"}`}>
                          {d.failed}
                        </td>
                        <td className="px-3 py-4 text-xs text-slate-600">
                          {d.error && <p className="text-red-600">{d.error}</p>}
                          {d.errorCodes.map((e) => (
                            <p key={e.code}>
                              {e.count} × {errorText(e.code)}
                            </p>
                          ))}
                          {!d.error && !d.errorCodes.length && <span className="text-slate-300">—</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Section title="Read in the app">
              {data.inbox.byTitle.length === 0 ? (
                <p className="text-slate-500">No inbox notifications for this request.</p>
              ) : (
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {data.inbox.byTitle.map((row) => (
                    <li key={`${row.title}-${row.audience}`} className="flex items-center gap-3 px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-slate-900">{row.title}</p>
                        <p className="text-xs capitalize text-slate-500">To {row.audience}s</p>
                      </div>
                      <div className="w-32">
                        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-blue-500" style={{ width: `${row.readRate ?? 0}%` }} />
                        </div>
                        <p className="mt-0.5 text-right text-xs tabular-nums text-slate-600">
                          {row.read}/{row.sent} read
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title="Teachers who acted on it">
              {data.engagement.teachers.length === 0 ? (
                <p className="text-slate-500">No teacher has applied for this request yet.</p>
              ) : (
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {data.engagement.teachers.map((row) => (
                    <li key={row.teacher._id} className="flex items-center gap-3 px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-slate-900">{row.teacher.name || "Teacher"}</p>
                        <p className="truncate text-xs text-slate-500">
                          {Object.entries(row.actions)
                            .map(([action, n]) => `${action}${n && n > 1 ? ` ×${n}` : ""}`)
                            .join(" · ")}{" "}
                          · {formatShortDate(row.lastAt)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onViewTeacher(row.teacher._id)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-blue-200 px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50"
                      >
                        <Eye size={12} /> View
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </div>

          <Section title={`Failed devices (${data.failedDevices.length})`}>
            {data.failedDevices.length === 0 ? (
              <p className="text-slate-500">No failed devices.</p>
            ) : (
              <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200">
                <table className="table-text w-full text-lg">
                  <thead className="sticky top-0 bg-slate-50">
                    <tr className="text-left text-[13px] uppercase tracking-wider text-slate-500">
                      <th className="px-3 py-3">Person</th>
                      <th className="px-3 py-3">Role</th>
                      <th className="px-3 py-3">Notification</th>
                      <th className="px-3 py-3">Reason</th>
                      <th className="px-3 py-3">When</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.failedDevices.map((f, i) => (
                      <tr key={i}>
                        <td className="px-3 py-4">
                          <p className="font-medium text-slate-900">{f.user?.name || "Unknown"}</p>
                          <p className="text-xs text-slate-500">{f.user?.phoneNumber || f.user?.email || ""}</p>
                        </td>
                        <td className="px-3 py-4 capitalize text-slate-600">{f.role || f.user?.role || "—"}</td>
                        <td className="px-3 py-4 text-slate-600">{f.notification || "—"}</td>
                        <td className="px-3 py-4">
                          <span className="text-slate-700">{errorText(f.code)}</span>
                          {f.removed && (
                            <span className="ml-1.5">
                              <StatusBadge status="draft" label="Device removed" />
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-4 text-xs text-slate-500">
                          {formatShortDate(f.at)}, {formatTime(f.at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>
        </div>
      )}
    </Modal>
  );
}
