import api from "@/lib/axios";
import type { RequestStatus } from "@/lib/enums";
import { handleRequest } from "./api";

/**
 * Revenue, pre payments and the daily PDF reports. Backend:
 * src/services/revenueService.js and src/services/reportService.js.
 *
 * Revenue = app pre-pay + QR pay + unsold collections + post-payment money
 * collected − refunds.
 */

export type Granularity = "day" | "month" | "year";

export interface RevenueTotals {
  prepaid: number;
  qr: number;
  unsold: number;
  postpaid: number;
  refunds: number;
  net: number;
  gross: number;
  deals: number;
  refundCount: number;
}

export interface RevenuePoint extends RevenueTotals {
  /** YYYY-MM-DD, YYYY-MM or YYYY (Nepal time). */
  key: string;
  /** Requests created in this period. */
  requests: number;
}

export interface RevenueOverview {
  range: { from: string; to: string; granularity: Granularity; previousFrom: string; previousTo: string };
  totals: RevenueTotals;
  previous: RevenueTotals;
  change: { net: number | null; gross: number | null; deals: number | null; refunds: number | null };
  averageDeal: number;
  refundRate: number;
  series: RevenuePoint[];
  mix: { kind: "prepaid" | "qr" | "postpaid" | "unsold"; label: string; amount: number }[];
  topTeachers: { teacherId: string; name: string; amount: number; deals: number }[];
  topAreas: { area: string; amount: number; deals: number }[];
  /** 0 = Sunday, Nepal time. */
  weekdays: { day: number; amount: number; deals: number }[];
  durations: { duration: string; amount: number; deals: number }[];
  postPayments: {
    pending: number;
    overdue: number;
    converted: number;
    rejected: number;
    blacklisted: number;
    pendingRevenue: number;
    overdueRevenue: number;
    badDebt: number;
    collected: number;
    expected: number;
    collectionRate: number | null;
  };
  requests: {
    created: number;
    fulfilledFromRange: number;
    fulfillmentRate: number | null;
    pending: number;
    vacant: number;
    ongoing: number;
    underReview: number;
    fulfilled: number;
  };
  allTimeNet: number;
  generatedAt: string;
}

export interface TuitionSnapshot {
  name?: string | null;
  phone?: string | null;
  location?: string | null;
  salary?: string | null;
  duration?: string | null;
  tuitionType?: string | null;
  teacherGender?: string | null;
  grade?: string[];
  board?: string[];
  specificBoard?: string[];
  subjects?: string[];
  timeSlots?: { start: string; end: string }[];
  parentName?: string | null;
  parentPhone?: string | null;
}

export type PrepaymentStatus = "paid" | "refund_requested" | "refunded";

export interface PrepaymentEntry {
  _id: string;
  kind: "prepaid" | "qr";
  amount: number;
  at: string;
  dayKey: string;
  medium?: string | null;
  paymentRef?: string | null;
  grossAmount: number;
  feePercent: number;
  coupon?: { code?: string | null; type?: string | null; value?: number };
  proof?: { url: string; originalName?: string | null; mimeType?: string | null } | null;
  note?: string | null;
  teacher?: string | null;
  tuitionSnapshot: TuitionSnapshot;
  teacherSnapshot: { name?: string; email?: string; phoneNumber?: string };
  tuitionRequest: { _id: string; status: RequestStatus; name?: string; location?: string } | null;
  requestId: string | null;
  /** The teacher still holds the request through this payment. */
  stillAssigned: boolean;
  status: PrepaymentStatus;
  refundedAt?: string | null;
  refundedBy?: { _id: string; name?: string } | null;
  refundReason?: string | null;
  refund: { amount: number; at: string; note?: string | null } | null;
  createdBy?: { _id: string; name?: string } | null;
}

export interface AwaitingBooking {
  _id: string;
  name?: string;
  location?: string;
  salary?: string;
  duration?: string;
  dayKey: string;
  teacher: { _id: string; name?: string; email?: string; phoneNumber?: string } | null;
  parent: { _id: string; name?: string; phoneNumber?: string } | null;
  payment?: { payable?: number; percentage?: number; couponCode?: string | null };
  paymentSlip?: { paymentAmount?: number | null; medium?: string | null; paymentRef?: string | null; paidAt?: string | null };
}

export interface DailyReport {
  _id: string;
  day: string;
  type: "prepayment" | "postpayment";
  size: number;
  count: number;
  total: number;
  generatedAt: string;
  generatedBy?: { _id: string; name?: string } | null;
  auto: boolean;
}

/** A report covering a period: everything up to `to`, or `from` to `to` (days inclusive). */
export interface RangeReport {
  _id: string;
  scope: "upto" | "between";
  /** null for "upto" (from the very first record). */
  from: string | null;
  to: string;
  type: "prepayment" | "postpayment";
  size: number;
  count: number;
  total: number;
  generatedAt: string;
  generatedBy?: { _id: string; name?: string } | null;
}

/** What "Generate now" makes: one day's reports, or one pair covering a period. */
export type GenerateRequest =
  | { mode: "day"; day: string }
  | { mode: "upto"; to: string }
  | { mode: "between"; from: string; to: string };

export interface ReportSettings {
  autoEnabled: boolean;
  /** HH:mm, Nepal time. */
  autoTime: string;
  lastAutoDay?: string | null;
}

/** One Nepal day of the dashboard's table (backend dailyFiguresService.js). */
export interface DailyFigures {
  /** YYYY-MM-DD */
  day: string;
  requests: number;
  /** Teachers who signed up that day and have no CV yet. */
  logins: number;
  teacherRequests: number;
  prepay: number;
  postpay: number;
  net: number;
}

export const revenueService = {
  /** Oldest day first. Refunds are already taken out. */
  daily: (range: { from: string; to: string }) =>
    handleRequest<DailyFigures[]>(() => api.get("/api/admin/revenue/daily", { params: range })),

  overview: (params: { from?: string; to?: string; granularity?: Granularity }) =>
    handleRequest<RevenueOverview>(() => api.get("/api/admin/revenue/overview", { params })),

  prepayments: () =>
    handleRequest<{ entries: PrepaymentEntry[]; awaiting: AwaitingBooking[] }>(() =>
      api.get("/api/admin/revenue/prepayments"),
    ),

  reports: () =>
    handleRequest<{ reports: DailyReport[]; ranges?: RangeReport[]; settings: ReportSettings; today: string }>(() =>
      api.get("/api/admin/reports"),
    ),

  generateReports: (request: GenerateRequest) =>
    handleRequest<(DailyReport | RangeReport)[]>(() => api.post("/api/admin/reports/generate", request)),

  saveReportSettings: (settings: Partial<Pick<ReportSettings, "autoEnabled" | "autoTime">>) =>
    handleRequest<ReportSettings>(() => api.put("/api/admin/reports/settings", settings)),

  deleteReports: (range: { to: string; from?: string | null }) =>
    handleRequest<{ deleted: number }>(() => api.delete("/api/admin/reports", { data: range })),

  /** Deletes one report, a day's or a period's. */
  deleteReport: (id: string) => handleRequest<{ deleted: number }>(() => api.delete(`/api/admin/reports/${id}`)),

  /** The PDF (day or period report) as a blob (the file needs the admin's token, so it can't be a plain link). */
  reportFile: async (id: string) => {
    const res = await api.get(`/api/admin/reports/${id}/file`, { responseType: "blob" });
    return res.data as Blob;
  },
};
