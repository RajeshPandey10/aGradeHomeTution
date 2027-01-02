"use client";

import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";

export const NAV_TITLE_SLOT = "admin-nav-title";
export const NAV_CENTER_SLOT = "admin-nav-center";
export const NAV_ACTION_SLOT = "admin-nav-action";

/**
 * A page's title, view switch and buttons. They show in the navbar row (see
 * Navbar), so a page spends no height of its own on them.
 */
export function PageHeader({
  title,
  subtitle,
  center,
  action,
}: {
  title: string;
  subtitle?: string;
  /** Shown in the middle of the row, e.g. Day blocks / List. */
  center?: React.ReactNode;
  action?: React.ReactNode;
}) {
  const [slots, setSlots] = useState<(HTMLElement | null)[]>([]);
  useLayoutEffect(() => {
    setSlots([NAV_TITLE_SLOT, NAV_CENTER_SLOT, NAV_ACTION_SLOT].map((id) => document.getElementById(id)));
  }, []);
  const [titleSlot, centerSlot, actionSlot] = slots;
  return (
    <>
      {titleSlot &&
        createPortal(
          <>
            <h1 className="truncate text-base font-bold leading-tight text-slate-900 sm:text-lg">{title}</h1>
            {subtitle && (
              <p className="hidden truncate text-xs text-slate-500 sm:block" title={subtitle}>
                {subtitle}
              </p>
            )}
          </>,
          titleSlot,
        )}
      {centerSlot && center && createPortal(center, centerSlot)}
      {actionSlot && action && createPortal(action, actionSlot)}
    </>
  );
}

/** A round icon-only button for the navbar row, e.g. "+" for a new entry. */
export function NavIconButton({
  icon: Icon,
  label,
  onClick,
}: {
  icon: React.ComponentType<{ size?: number }>;
  /** Read out and shown on hover. */
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-blue-600 text-white transition-colors hover:bg-blue-700"
    >
      <Icon size={19} />
    </button>
  );
}
