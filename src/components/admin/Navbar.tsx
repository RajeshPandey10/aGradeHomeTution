"use client";

import { Menu } from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { NAV_ACTION_SLOT, NAV_CENTER_SLOT, NAV_TITLE_SLOT } from "@/components/admin/PageHeader";
import NotificationSettings from "@/components/admin/NotificationSettings";

export default function Navbar() {
  const { user, setSidebarOpen } = useAuthStore();

  return (
    // One row on a desktop: the page's title, its view switch in the middle,
    // then its buttons, the bell and the account. PageHeader fills the slots;
    // on a phone the switch and buttons drop to a second row.
    <header className="relative z-20 flex min-h-16 shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-200 bg-white px-4 py-2 sm:px-6 lg:flex-nowrap">
      <button
        onClick={() => setSidebarOpen(true)}
        aria-label="Open navigation"
        className="cursor-pointer rounded-lg p-2 transition-colors hover:bg-slate-100 lg:hidden"
      >
        <Menu size={20} />
      </button>

      <div id={NAV_TITLE_SLOT} className="min-w-0 flex-1 basis-40 lg:basis-0" />
      <div id={NAV_CENTER_SLOT} className="order-last flex shrink-0 items-center empty:hidden lg:order-none" />

      <div className="order-last flex items-center justify-end gap-3 lg:order-none lg:min-w-0 lg:flex-1">
        <div id={NAV_ACTION_SLOT} className="flex shrink-0 items-center gap-2 empty:hidden" />
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <NotificationSettings />
        <div className="hidden text-right sm:block">
          <p className="text-sm font-medium text-slate-900">{user?.name}</p>
          <p className="text-xs text-slate-500 capitalize">{user?.role}</p>
        </div>
        <div className="w-9 h-9 rounded-full bg-blue-600 flex items-center justify-center text-white text-sm font-semibold">
          {user?.name?.charAt(0)?.toUpperCase() || "A"}
        </div>
      </div>
    </header>
  );
}
