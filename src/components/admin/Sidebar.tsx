"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  LayoutDashboard,
  FileText,
  FileSpreadsheet,
  Users,
  GraduationCap,
  ClipboardCheck,
  ClipboardList,
  Bell,
  BellOff,
  History,
  Ticket,
  CreditCard,
  LogOut,
  ShieldCheck,
  RotateCcw,
  Mail,
  MonitorPlay,
  HandCoins,
  Map as MapIcon,
  TrendingUp,
  FileDown,
  Smartphone,
  PhoneCall,
  Image as ImageIcon,
  Tags,
  X,
} from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";

const navItems = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/notices", label: "Notices", icon: FileText },
  { href: "/admin/cms", label: "CMS", icon: FileSpreadsheet },
  { href: "/admin/parents", label: "Parents", icon: Users },
  { href: "/admin/teachers", label: "Teachers", icon: GraduationCap },
  {
    href: "/admin/teacher-requests",
    label: "Teacher Requests",
    icon: ClipboardCheck,
  },
  { href: "/admin/labels", label: "Labels", icon: Tags },
  {
    href: "/admin/online-verifications",
    label: "Online Verifications",
    icon: MonitorPlay,
  },
  {
    href: "/admin/parent-requests",
    label: "Parent Requests",
    icon: ClipboardList,
  },
  { href: "/admin/follow-ups", label: "Follow Up", icon: PhoneCall },
  { href: "/admin/map", label: "Map", icon: MapIcon },
  { href: "/admin/facebook-post", label: "Facebook Post", icon: ImageIcon },
  { href: "/admin/post-payments", label: "Post Payments", icon: HandCoins },
  { href: "/admin/refunds", label: "Refunds", icon: RotateCcw },
  { href: "/admin/payments", label: "Pre Payments", icon: CreditCard },
  { href: "/admin/revenue", label: "Revenue", icon: TrendingUp },
  { href: "/admin/reports", label: "Daily Reports", icon: FileDown },
  { href: "/admin/coupons", label: "Coupons", icon: Ticket },
  { href: "/admin/notifications", label: "Send Notification", icon: Bell },
  {
    href: "/admin/notification-logs",
    label: "Notification Logs",
    icon: History,
  },
  { href: "/admin/push-failures", label: "Failed Pushes", icon: BellOff },
  { href: "/admin/email-senders", label: "Email Senders", icon: Mail },
  { href: "/admin/app-settings", label: "App Settings", icon: Smartphone },
  { href: "/admin/audit-logs", label: "Audit Logs", icon: ShieldCheck },
];

// Labels (and the full title) fade in as the bar widens on desktop; on a
// phone the drawer is always wide, so they always show.
const LABEL =
  "whitespace-nowrap transition-opacity duration-150 lg:opacity-0 lg:group-hover/sidebar:opacity-100 lg:group-has-focus-visible/sidebar:opacity-100";

/**
 * The admin navigation. On desktop it is a slim rail of icons that opens
 * over the page while the mouse is on it (or a keyboard user tabs into it)
 * and closes again when the mouse leaves, so the page keeps its full width.
 * On a phone it is a drawer opened from the navbar's menu button.
 */
export default function Sidebar() {
  const pathname = usePathname();
  const { sidebarOpen, setSidebarOpen, logout } = useAuthStore();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  return (
    <>
      {sidebarOpen && (
        <button
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
        />
      )}
      {/* Desktop: the rail's space in the layout; the bar itself sits on top */}
      <div className="hidden w-16 shrink-0 lg:block" aria-hidden />
      <aside
        className={`group/sidebar fixed inset-y-0 left-0 z-40 flex h-full min-h-0 w-64 flex-col overflow-hidden bg-slate-900 text-white shadow-xl transition-[translate,width,box-shadow] duration-200 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } lg:z-45 lg:w-16 lg:translate-x-0 lg:shadow-none lg:hover:w-64 lg:hover:shadow-2xl lg:hover:delay-100 lg:has-focus-visible:w-64 lg:has-focus-visible:shadow-2xl`}
      >
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-slate-700 px-4">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-sm font-bold" aria-hidden>
            aG
          </span>
          <span className={`text-lg font-bold tracking-wide ${LABEL}`}>aGrade Admin</span>
          <button
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
            className="ml-auto cursor-pointer rounded-lg p-1.5 transition-colors hover:bg-slate-700 lg:hidden"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto overflow-x-hidden overscroll-contain px-2 py-4">
          {navItems.map((item) => {
            // Every admin route starts with /admin, so Dashboard matches only itself.
            const isActive =
              item.href === "/admin"
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => {
                  if (window.innerWidth < 1024) setSidebarOpen(false);
                }}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                  isActive
                    ? "bg-blue-600 text-white"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <item.icon size={20} className="shrink-0" />
                <span className={`text-sm font-medium ${LABEL}`}>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-slate-700 p-2">
          <button
            onClick={() => setLogoutOpen(true)}
            className="flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
          >
            <LogOut size={20} className="shrink-0" />
            <span className={`text-sm font-medium ${LABEL}`}>Logout</span>
          </button>
        </div>
      </aside>
      <ConfirmDialog
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        onConfirm={() => {
          setLoggingOut(true);
          void logout();
        }}
        loading={loggingOut}
        title="Logout"
        message="Are you sure you want to logout from the admin panel?"
        confirmLabel="Logout"
        confirmColor="red"
      />
    </>
  );
}
