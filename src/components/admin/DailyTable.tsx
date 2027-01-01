import { formatBsDay, formatBsHeading } from "@/lib/bsDate";
import { formatRs } from "@/lib/money";
import type { DailyFigures } from "@/services/revenueService";

const COLUMNS = ["Date", "Parent request", "Login", "Teacher request", "Pre-pay", "Post-pay", "Net revenue"];
const HINTS: Record<string, string> = {
  Login: "Teachers who signed up that day and have not submitted a CV",
  "Teacher request": "Teacher profiles submitted with a CV",
  "Pre-pay": "Paid in the app or by QR that day, less refunds",
  "Post-pay": "Converted post payments received that day",
  "Net revenue": "Pre-pay plus post-pay",
};

export const sumDays = (rows: DailyFigures[]) =>
  rows.reduce(
    (t, r) => ({
      requests: t.requests + r.requests,
      logins: t.logins + r.logins,
      teacherRequests: t.teacherRequests + r.teacherRequests,
      prepay: t.prepay + r.prepay,
      postpay: t.postpay + r.postpay,
      net: t.net + r.net,
    }),
    { requests: 0, logins: 0, teacherRequests: 0, prepay: 0, postpay: 0, net: 0 },
  );

const cells = (r: Omit<DailyFigures, "day">) => [
  String(r.requests),
  String(r.logins),
  String(r.teacherRequests),
  formatRs(r.prepay),
  formatRs(r.postpay),
  formatRs(r.net),
];

/** Each day's requests, sign-ups and money, with the total underneath. */
export function DailyTable({ rows }: { rows: DailyFigures[] }) {
  const last = COLUMNS.length - 2;
  return (
    <div className="scrollbar-none overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full min-w-190 text-[15px] tabular-nums text-slate-800">
        <thead>
          <tr className="border-b border-slate-200 text-sm text-slate-500">
            {COLUMNS.map((c, i) => (
              <th key={c} title={HINTS[c]} className={`whitespace-nowrap px-4 py-3 font-medium ${i ? "text-right" : "text-left"}`}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r) => (
            <tr key={r.day} className="hover:bg-slate-50">
              <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900" title={formatBsHeading(r.day)}>{formatBsDay(r.day)}</td>
              {cells(r).map((v, i) => (
                <td key={i} className={`whitespace-nowrap px-4 py-3 text-right ${i === last ? "font-semibold text-slate-900" : ""} ${v === "0" || v === formatRs(0) ? "text-slate-400" : ""}`}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
        {rows.length > 1 && (
          <tfoot>
            <tr className="border-t border-slate-300 font-semibold text-slate-900">
              <td className="px-4 py-3">Total</td>
              {cells(sumDays(rows)).map((v, i) => (
                <td key={i} className="whitespace-nowrap px-4 py-3 text-right">{v}</td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
