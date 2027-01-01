"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { isAxiosError } from "axios";
import api from "@/lib/axios";
import {
  Users,
  GraduationCap,
  ClipboardCheck,
  ClipboardList,
  TrendingUp,
  CreditCard,
  DollarSign,
  ShieldCheck,
  UserPlus,
  UserCheck,
} from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { useRealtimeRefresh } from "@/lib/socket";
import { useToast } from "@/hooks/useToast";
import { StatCard, PageHeader } from "@/components/admin/DataTable";
import type { ParentAccount, ParentProfile } from "@/services/parentService";
import type { TeacherProfile } from "@/services/teacherService";
import { revenueService, type DailyFigures } from "@/services/revenueService";
import { BsDateInput } from "@/components/admin/BsDateInput";
import { DailyTable } from "@/components/admin/DailyTable";
import { getErrorMessage } from "@/lib/errors";
import { shiftDay, todayKey, useToday } from "@/lib/nepalTime";

const DATE_FIELD = "rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-700";

type StatKey =
  | "parents"
  | "teachersSignedUp"
  | "teachersWithCv"
  | "teachersVerified"
  | "teachersToReview"
  | "parentRequestsToApprove"
  | "bookingsToReview"
  | "tuitionsBooked"
  | "feesEarned";

const formatRupees = (amount: number) => `Rs. ${amount.toLocaleString("en-IN")}`;

// Each card says in plain words what its number counts and links to the page
// behind it. The three teacher cards read as a funnel:
// signed up → uploaded a CV → verified.
const STAT_CARDS: {
  key: StatKey;
  label: string;
  description: string;
  href: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  color: string;
  bg: string;
  format?: (value: number) => string;
}[] = [
  {
    key: "parents",
    label: "Parents",
    description: "Parent accounts registered",
    href: "/admin/parents",
    icon: Users,
    color: "text-blue-600",
    bg: "bg-blue-100",
  },
  {
    key: "teachersSignedUp",
    label: "Teachers signed up",
    description: "Every teacher account, with or without a CV",
    href: "/admin/teachers?view=no-profile",
    icon: UserPlus,
    color: "text-sky-600",
    bg: "bg-sky-100",
  },
  {
    key: "teachersWithCv",
    label: "Teachers with CV",
    description: "Submitted their profile and CV",
    href: "/admin/teachers",
    icon: GraduationCap,
    color: "text-emerald-600",
    bg: "bg-emerald-100",
  },
  {
    key: "teachersVerified",
    label: "Verified teachers",
    description: "Approved — can apply for tuitions",
    href: "/admin/teachers",
    icon: ShieldCheck,
    color: "text-teal-600",
    bg: "bg-teal-100",
  },
  {
    key: "teachersToReview",
    label: "Teachers to review",
    description: "Profiles waiting for your approval",
    href: "/admin/teacher-requests",
    icon: ClipboardCheck,
    color: "text-amber-600",
    bg: "bg-amber-100",
  },
  {
    key: "parentRequestsToApprove",
    label: "Parent requests to approve",
    description: "Tuition requests not yet published",
    href: "/admin/parent-requests",
    icon: ClipboardList,
    color: "text-rose-600",
    bg: "bg-rose-100",
  },
  {
    key: "bookingsToReview",
    label: "Bookings to review",
    description: "A teacher paid — accept or decline",
    href: "/admin/parent-requests",
    icon: UserCheck,
    color: "text-orange-600",
    bg: "bg-orange-100",
  },
  {
    key: "tuitionsBooked",
    label: "Tuitions fulfilled",
    description: "Requests fulfilled now (pre-paid, QR, post-paid or unsold)",
    href: "/admin/payments",
    icon: CreditCard,
    color: "text-indigo-600",
    bg: "bg-indigo-100",
  },
  {
    key: "feesEarned",
    label: "Net revenue (all time)",
    description: "Pre-pay + QR + post-pay collected + unsold − refunds",
    href: "/admin/revenue",
    icon: DollarSign,
    color: "text-emerald-600",
    bg: "bg-emerald-100",
    format: formatRupees,
  },
];

const EMPTY_STATS: Record<StatKey, number> = {
  parents: 0,
  teachersSignedUp: 0,
  teachersWithCv: 0,
  teachersVerified: 0,
  teachersToReview: 0,
  parentRequestsToApprove: 0,
  bookingsToReview: 0,
  tuitionsBooked: 0,
  feesEarned: 0,
};

// Reflects whether this page's own stats requests just succeeded.
type ApiStatus = "checking" | "online" | "error" | "unreachable";

const API_STATUS: Record<ApiStatus, { label: string; color: string }> = {
  checking: { label: "Checking...", color: "text-slate-500" },
  online: { label: "Online", color: "text-emerald-600" },
  error: { label: "Responding with errors", color: "text-amber-600" },
  unreachable: { label: "Unreachable", color: "text-red-600" },
};

interface TeachersResponse {
  data: TeacherProfile[];
  accountCount?: number;
  registeredCount?: number;
  verifiedCount?: number;
  withoutProfileCount?: number;
}

export default function AdminDashboard() {
  const { isAuthenticated, initialize } = useAuthStore();
  const toast = useToast();
  const today = useToday();
  const [fromDate, setFromDate] = useState(() => shiftDay(todayKey(), 6));
  const [toDate, setToDate] = useState(todayKey);
  const [days, setDays] = useState<DailyFigures[]>([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [teachersWithoutCv, setTeachersWithoutCv] = useState(0);
  const [apiStatus, setApiStatus] = useState<ApiStatus>("checking");

  const fetchStats = useCallback(async () => {
    try {
      const [parentsRes, teachersRes, teacherReqsRes, parentReqsRes, revenueRes, dailyRes] =
        await Promise.all([
          api.get<{ data: ParentAccount[] }>("/api/admin/parents"),
          api.get<TeachersResponse>("/api/admin/teachers"),
          api.get<{ data: TeacherProfile[] }>("/api/admin/teacher-requests"),
          api.get<{ data: ParentProfile[] }>("/api/admin/parent-requests"),
          // Money comes from the revenue ledger, so it stays right after a
          // request is refunded, made vacant or deleted
          revenueService.overview({ from: toDate, to: toDate, granularity: "day" }),
          revenueService.daily({ from: fromDate, to: toDate }),
        ]);
      const revenue = revenueRes.data;
      // Latest day first
      setDays([...dailyRes.data].reverse());

      const pendingTeachers =
        teacherReqsRes.data.data?.filter((t) => t.status === "in_review")
          .length || 0;
      const pendingParents =
        parentReqsRes.data.data?.filter((t) => t.status === "pending")
          .length || 0;
      const parentReqs = parentReqsRes.data.data || [];
      const fulfilledReqs = parentReqs.filter((r) => r.status === "fulfilled");
      setStats({
        parents: parentsRes.data.data?.length || 0,
        teachersSignedUp: teachersRes.data.accountCount ?? 0,
        teachersWithCv:
          teachersRes.data.registeredCount ?? teachersRes.data.data?.length ?? 0,
        teachersVerified: teachersRes.data.verifiedCount ?? 0,
        teachersToReview: pendingTeachers,
        parentRequestsToApprove: pendingParents,
        bookingsToReview: parentReqs.filter((r) => r.status === "under_review").length,
        tuitionsBooked: fulfilledReqs.length,
        feesEarned: revenue.allTimeNet,
      });
      setTeachersWithoutCv(teachersRes.data.withoutProfileCount ?? 0);
      setApiStatus("online");
    } catch (err) {
      // Only a failed request says anything about the API itself.
      if (isAxiosError(err)) setApiStatus(err.response ? "error" : "unreachable");
      else setApiStatus("online");
      toast.error(getErrorMessage(err, "Failed to load dashboard stats"));
    }
  }, [fromDate, toDate, toast]);

  useEffect(() => {
    initialize();
  }, [initialize]);

  useEffect(() => {
    if (isAuthenticated && fromDate <= toDate) fetchStats();
  }, [fromDate, toDate, isAuthenticated, fetchStats]);

  useRealtimeRefresh(fetchStats, [
    "teacher-profile:status-updated",
    "parent-request:status-updated",
    "parent-request:created",
    "request:under-review",
    "revenue:updated",
    "post-payment:updated",
  ], 800);

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-linear-to-br from-slate-900 via-slate-800 to-slate-900">
        <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-md">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-slate-900 mb-2">
              Access Denied
            </h1>
            <p className="text-slate-500 mb-6">
              Please log in to access the admin panel.
            </p>
            <a
              href="/admin/login"
              className="inline-block px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition-colors"
            >
              Go to Login
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Dashboard" subtitle="Overview of your platform" />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
        {STAT_CARDS.map(({ key, format, description, ...card }) => (
          <StatCard
            key={key}
            {...card}
            tooltip={description}
            value={format ? format(stats[key]) : stats[key]}
            hint={
              key === "teachersSignedUp" && teachersWithoutCv > 0
                ? `${teachersWithoutCv} still ${teachersWithoutCv === 1 ? "needs" : "need"} to upload a CV`
                : undefined
            }
          />
        ))}
      </div>

      <section aria-label="Day by day" className="mt-6">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-auto font-semibold text-slate-900">Day by day</h2>
          <BsDateInput aria-label="From" className={DATE_FIELD} value={fromDate} max={toDate} onChange={setFromDate} />
          <span className="text-sm text-slate-500">to</span>
          <BsDateInput aria-label="To" className={DATE_FIELD} value={toDate} min={fromDate} max={today} onChange={setToDate} />
          <Link href="/admin/monthly" className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700">
            More
          </Link>
        </div>
        <DailyTable rows={days} />
      </section>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp size={18} className="text-blue-600" />
            <h2 className="font-semibold text-slate-900">Quick Actions</h2>
          </div>
          <div className="space-y-2">
            {[
              {
                href: "/admin/teacher-requests",
                label: "Review Teacher Verification Requests",
              },
              {
                href: "/admin/parent-requests",
                label: "Review Parent Tuition Requests",
              },
              { href: "/admin/payments", label: "View Pre Payments & Invoices" },
              { href: "/admin/post-payments", label: "Track Post Payments" },
              { href: "/admin/notices", label: "Manage Notices" },
              { href: "/admin/cms", label: "Update CMS Content" },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="block px-3 py-2.5 rounded-lg text-sm text-slate-600 hover:bg-blue-50 hover:text-blue-700 transition-colors font-medium"
              >
                {item.label}
              </a>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h2 className="font-semibold text-slate-900 mb-4">Platform Info</h2>
          <div className="space-y-2.5 text-sm">
            {[
              {
                label: "API Status",
                value: API_STATUS[apiStatus].label,
                color: API_STATUS[apiStatus].color,
              },
              {
                label: "Environment",
                value: process.env.NEXT_PUBLIC_API_URL || "Local",
              },
            ].map((item) => (
              <div
                key={item.label}
                className="flex justify-between py-2 border-b border-slate-100 last:border-0"
              >
                <span className="text-slate-500">{item.label}</span>
                <span
                  className={`font-medium text-slate-900 ${item.color || ""}`}
                >
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
