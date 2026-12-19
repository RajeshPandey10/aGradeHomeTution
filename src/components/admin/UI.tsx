import { memo } from "react";
import { Check, type LucideIcon } from "lucide-react";
import { labelFor, type EnumKind } from "@/lib/enums";

const colors: Record<string, string> = {
  verified: "bg-emerald-100 text-emerald-700",
  rejected: "bg-red-100 text-red-700",
  in_review: "bg-amber-100 text-amber-700",
  unverified: "bg-slate-100 text-slate-600",
  pending: "bg-amber-100 text-amber-700",
  vacant: "bg-blue-100 text-blue-700",
  ongoing: "bg-purple-100 text-purple-700",
  under_review: "bg-orange-100 text-orange-700",
  not_submitted: "bg-slate-100 text-slate-600",
  // Calm grey with a tick, so a fulfilled request's status never looks like
  // its (green) payment status next to it; the colours stay on rows that
  // still need something.
  fulfilled: "bg-slate-200 text-slate-800",
  // post payments
  converted: "bg-emerald-100 text-emerald-700",
  blacklisted: "bg-zinc-800 text-white",
  draft: "bg-slate-50 text-slate-600 border border-dashed border-slate-300",
  postpaid: "bg-violet-100 text-violet-700",
  // how a request was paid for
  prepaid: "bg-sky-100 text-sky-700",
  qr: "bg-teal-100 text-teal-700",
  unsold: "bg-stone-200 text-stone-700",
  awaiting_review: "bg-orange-100 text-orange-700",
  no_revenue: "bg-white text-slate-500 ring-1 ring-inset ring-slate-300",
  collected: "bg-emerald-100 text-emerald-700",
  settled: "bg-emerald-100 text-emerald-700",
  // countdowns
  due_today: "bg-amber-100 text-amber-800",
  exceeded: "bg-red-100 text-red-700",
  days_left: "bg-emerald-100 text-emerald-700",
  // teacher history outcomes
  active: "bg-emerald-100 text-emerald-700",
  applying: "bg-purple-100 text-purple-700",
  left: "bg-amber-100 text-amber-700",
  cancelled: "bg-slate-200 text-slate-700",
  dropped: "bg-slate-100 text-slate-500",
  deleted: "bg-slate-100 text-slate-500",
  vacated: "bg-amber-100 text-amber-700",
  // lock history actions
  paid: "bg-orange-100 text-orange-700",
  approved: "bg-emerald-100 text-emerald-700",
  declined: "bg-red-100 text-red-700",
  refunded: "bg-orange-100 text-orange-700",
  refund_requested: "bg-amber-100 text-amber-700",
  new: "bg-blue-100 text-blue-700",
  read: "bg-slate-100 text-slate-600",
  replied: "bg-emerald-100 text-emerald-700",
};

const icons: Record<string, LucideIcon> = {
  fulfilled: Check,
};

/**
 * A coloured pill for a status value. Pass `kind` to show that enum's label
 * (src/lib/enums.ts), or `label` for anything else; colours follow `status`.
 */
export const StatusBadge = memo(function StatusBadge({
  status,
  kind,
  label,
}: {
  status: string;
  kind?: EnumKind;
  label?: string;
}) {
  const Icon = icons[status];
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[13px] font-medium ${colors[status] || "bg-slate-100 text-slate-700"}`}
    >
      {Icon && <Icon size={13} className="-ml-0.5 shrink-0" aria-hidden />}
      {label ?? (kind ? labelFor(kind, status) : status.replace(/_/g, " "))}
    </span>
  );
});

export const ActionButton = memo(function ActionButton({
  icon: Icon,
  label,
  onClick,
  color = "blue",
  disabled,
}: {
  icon: React.ComponentType<{ size?: number }>;
  label: string;
  onClick: () => void;
  color?: "blue" | "red" | "emerald" | "amber" | "slate" | "purple";
  disabled?: boolean;
}) {
  const colorClasses: Record<string, string> = {
    blue: "text-blue-600 hover:bg-blue-50 border-blue-200",
    red: "text-red-600 hover:bg-red-50 border-red-200",
    emerald: "text-emerald-600 hover:bg-emerald-50 border-emerald-200",
    amber: "text-amber-600 hover:bg-amber-50 border-amber-200",
    slate: "text-slate-600 hover:bg-slate-50 border-slate-200",
    purple: "text-purple-600 hover:bg-purple-50 border-purple-200",
  };

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${colorClasses[color]}`}
    >
      <Icon size={14} />
      {label}
    </button>
  );
});

export const ActionButtonSolid = memo(function ActionButtonSolid({
  icon: Icon,
  label,
  onClick,
  color = "blue",
  disabled,
}: {
  icon: React.ComponentType<{ size?: number }>;
  label: string;
  onClick: () => void;
  color?: "blue" | "red" | "emerald" | "amber" | "orange";
  disabled?: boolean;
}) {
  const colorClasses: Record<string, string> = {
    blue: "bg-blue-600 hover:bg-blue-700 text-white",
    red: "bg-red-600 hover:bg-red-700 text-white",
    emerald: "bg-emerald-600 hover:bg-emerald-700 text-white",
    amber: "bg-amber-600 hover:bg-amber-700 text-white",
    orange: "bg-orange-600 hover:bg-orange-700 text-white",
  };

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer ${colorClasses[color]}`}
    >
      <Icon size={16} />
      {label}
    </button>
  );
});

export const EmptyState = memo(function EmptyState({ message }: { message: string }) {
  return (
    <div className="text-center py-16">
      <p className="text-slate-400 text-sm">{message}</p>
    </div>
  );
});

export const Loading = memo(function Loading() {
  return (
    <div className="flex items-center justify-center py-16">
      <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
    </div>
  );
});

/** A teacher's photo, or their initials when they haven't uploaded one. */
export const TeacherAvatar = memo(function TeacherAvatar({
  name,
  src,
  size = 36,
}: {
  name?: string | null;
  /** Already resolved with getImageUrl. */
  src?: string | null;
  size?: number;
}) {
  const initials =
    (name || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "?";
  const style = { width: size, height: size };
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={name ? `${name}'s photo` : "Teacher photo"}
      style={style}
      className="rounded-full object-cover shrink-0 bg-slate-100 border border-slate-200"
    />
  ) : (
    <span
      style={{ ...style, fontSize: Math.round(size * 0.36) }}
      className="rounded-full shrink-0 inline-flex items-center justify-center bg-blue-100 text-blue-700 font-semibold"
      aria-hidden
    >
      {initials}
    </span>
  );
});
