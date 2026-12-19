"use client";

import Link from "next/link";
import { memo, useLayoutEffect, useRef, useState } from "react";
import { ChevronRight } from "lucide-react";

export interface Column<T> {
  key: string;
  header: string;
  render: (item: T) => React.ReactNode;
  /** Extra classes for this column's cells (e.g. "text-right"). */
  className?: string;
  /** Keeps the column in view while the table scrolls sideways. */
  sticky?: "left" | "right";
}

// A pinned column sits over the ones scrolling under it: same background as
// its row, and a soft edge on the scrolling side.
const STICKY_EDGE = {
  left: "left-0 shadow-[6px_0_8px_-6px_rgba(15,23,42,0.18)]",
  right: "right-0 shadow-[-6px_0_8px_-6px_rgba(15,23,42,0.18)]",
} as const;

/** The nearest ancestor that scrolls vertically (the admin <main>), if any. */
function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const { overflowY } = getComputedStyle(p);
    if (overflowY === "auto" || overflowY === "scroll") return p;
  }
  return null;
}

/**
 * The height that lets a box reach the bottom of its scrolling area (less
 * that area's bottom padding) when the area is scrolled to the top, so the
 * box's own scrollbars are on screen. Re-measured on resize and when `key`
 * changes (e.g. the rows, which can change what sits above the box).
 */
function useFillHeight(enabled: boolean, key: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    const measure = () => {
      const parent = scrollParent(el);
      const areaTop = parent ? parent.getBoundingClientRect().top : 0;
      const areaHeight = parent ? parent.clientHeight : window.innerHeight;
      const padBottom = parent ? parseFloat(getComputedStyle(parent).paddingBottom) || 0 : 0;
      const top = el.getBoundingClientRect().top - areaTop + (parent?.scrollTop || 0);
      setHeight(Math.max(320, Math.floor(areaHeight - top - padBottom)));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [enabled, key]);
  return { ref, height };
}

/**
 * A table of rows. `compact` keeps every row on one line with tight
 * padding (long values are cut with an ellipsis and shown in full on hover
 * where the cell sets a title). The table scrolls sideways (and, with
 * `maxHeight`, up and down under a header that stays in view) with
 * scrollbars that are always shown.
 */
export function DataTable<T extends { _id: string }>({
  columns,
  data,
  onRowClick,
  compact = false,
  minWidth = 700,
  maxHeight,
}: {
  columns: Column<T>[];
  data: T[];
  onRowClick?: (item: T) => void;
  compact?: boolean;
  /** Below this width the table scrolls sideways instead of squashing. */
  minWidth?: number;
  /**
   * Caps the table's height: a CSS length (e.g. "calc(100dvh - 11rem)"), or
   * "fill" to reach the bottom of the screen from where the table starts.
   * Longer tables scroll inside, which keeps the sideways scrollbar on
   * screen.
   */
  maxHeight?: string;
}) {
  const fill = useFillHeight(maxHeight === "fill", data.length);
  if (data.length === 0) return null;

  const capped = maxHeight === "fill" ? (fill.height != null ? `${fill.height}px` : undefined) : maxHeight;

  const cellPad = compact ? "px-3.5 py-5" : "px-5 py-5.5";
  const headPad = compact ? "px-3.5 py-4" : "px-5 py-4.5";

  return (
    <div
      ref={fill.ref}
      // `isolate` keeps the pinned header's and columns' z-index inside the
      // table, so menus from the navbar or toolbar still open above it
      className="scrollbar-visible isolate overflow-auto overscroll-x-contain rounded-xl border border-slate-200 bg-white"
      style={capped ? { maxHeight: capped } : undefined}
    >
      <table className="table-text w-full border-separate border-spacing-0" style={{ minWidth }}>
        <thead>
          <tr className="bg-slate-100">
            {columns.map((col) => (
              <th
                key={col.key}
                className={`sticky top-0 ${col.sticky ? `${STICKY_EDGE[col.sticky]} z-30` : "z-20"} border-b border-slate-200 bg-slate-100 text-left ${headPad} whitespace-nowrap text-[13px] font-semibold uppercase tracking-wide text-slate-600 ${col.className || ""}`}
              >
                {col.header}
              </th>
            ))}
            {onRowClick && !compact && <th className="sticky top-0 z-20 w-10 border-b border-slate-200 bg-slate-100" />}
          </tr>
        </thead>
        <tbody className="[&>tr:last-child>td]:border-b-0">
          {data.map((item) => (
            <tr
              key={item._id}
              className={`group bg-white transition-colors even:bg-slate-50 ${onRowClick ? "cursor-pointer hover:bg-blue-50" : "hover:bg-slate-100"}`}
              onClick={() => onRowClick?.(item)}
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`${cellPad} border-b border-slate-100 text-lg text-slate-800 ${compact ? "whitespace-nowrap" : ""} ${col.sticky ? `sticky ${STICKY_EDGE[col.sticky]} z-10 bg-inherit` : ""} ${col.className || ""}`}
                >
                  {col.render(item)}
                </td>
              ))}
              {onRowClick && !compact && (
                <td className="border-b border-slate-100 pr-4 text-slate-300 transition-colors group-hover:text-slate-500">
                  <ChevronRight size={16} />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const StatCard = memo(function StatCard({
  label,
  value,
  icon: Icon,
  color,
  bg,
  description,
  hint,
  href,
}: {
  label: string;
  value: number | string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  color: string;
  bg: string;
  /** Plain-words explanation of what the number counts. */
  description?: string;
  /** Something that needs attention, shown highlighted under the description. */
  hint?: string;
  /** Makes the whole card a link to the page behind the number. */
  href?: string;
}) {
  const body = (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">{label}</p>
        <p className="text-2xl font-bold text-slate-900 mt-1">{value}</p>
        {description && <p className="mt-1 text-xs text-slate-500">{description}</p>}
        {hint && <p className="mt-1 text-xs font-medium text-amber-700">{hint}</p>}
      </div>
      <div className={`w-11 h-11 shrink-0 rounded-xl ${bg} flex items-center justify-center`}>
        <Icon size={22} className={color} />
      </div>
    </div>
  );
  const cardClass = "block h-full bg-white rounded-xl border border-slate-200 p-5 transition-shadow";
  return href ? (
    <Link href={href} className={`${cardClass} hover:border-slate-300 hover:shadow-sm`}>
      {body}
    </Link>
  ) : (
    <div className={`${cardClass} hover:shadow-sm`}>{body}</div>
  );
});

export const PageHeader = memo(function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-2">
      <div>
        <h1 className="text-lg sm:text-xl font-bold text-slate-900">{title}</h1>
        {subtitle && <p className="text-sm text-slate-500 mt-0.5">{subtitle}</p>}
      </div>
      {action && <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">{action}</div>}
    </div>
  );
});
