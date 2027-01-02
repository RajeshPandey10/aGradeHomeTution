"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, LayoutList, Layers, Search, X } from "lucide-react";

/**
 * Pieces for one-row list toolbars: status pills on the left, then view
 * toggle / dropdowns, and a small search box at the right end.
 */

export function Toolbar({ children }: { children: React.ReactNode }) {
  return <div className="mb-3 flex flex-wrap items-center gap-2">{children}</div>;
}

/** Pushes everything after it to the right end of the toolbar. */
export const ToolbarSpacer = () => <span className="hidden flex-1 md:block" aria-hidden />;

export interface PillOption<V extends string> {
  value: V;
  label: string;
  count?: number;
  /** Highlights the count (e.g. something needs action). */
  alert?: boolean;
}

export function FilterPills<V extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly PillOption<V>[];
  value: V;
  onChange: (value: V) => void;
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-1">
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
              active ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-200/70"
            }`}
          >
            {opt.label}
            {typeof opt.count === "number" && (
              <span
                className={`ml-1 inline-flex min-w-4 justify-center rounded-full px-1 text-xs font-semibold tabular-nums ${
                  active
                    ? "text-blue-100"
                    : opt.alert && opt.count > 0
                      ? "bg-orange-500 text-white"
                      : "text-slate-400"
                }`}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Day blocks ↔ single list. */
export function ViewToggle({ grouped, onChange }: { grouped: boolean; onChange: (grouped: boolean) => void }) {
  return (
    <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5" role="group" aria-label="View">
      {[
        { value: true, label: "Day blocks", icon: Layers },
        { value: false, label: "List", icon: LayoutList },
      ].map((opt) => (
        <button
          key={opt.label}
          type="button"
          aria-pressed={grouped === opt.value}
          onClick={() => onChange(opt.value)}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors ${
            grouped === opt.value ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
          }`}
        >
          <opt.icon size={14} /> {opt.label}
        </button>
      ))}
    </div>
  );
}

/** A narrow search box for the right end of a toolbar. */
export function CompactSearch({
  value,
  onChange,
  placeholder = "Search",
  className = "",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={`relative w-full sm:w-64 ${className}`}>
      <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && onChange("")}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-8 text-[15px] text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange("")}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-100"
        >
          <X size={13} />
        </button>
      )}
    </div>
  );
}

export interface MenuOption<V extends string> {
  value: V;
  label: string;
  hint?: string;
  count?: number;
}

/**
 * A toolbar button with a dropdown list. Single choice by default; with
 * `multiple`, `value` is the list of chosen values and each click toggles.
 */
export function Dropdown<V extends string>({
  label,
  icon: Icon,
  options,
  value,
  onChange,
  multiple = false,
  active,
  align = "left",
  footer,
}: {
  label: string;
  icon?: React.ComponentType<{ size?: number; className?: string }>;
  options: readonly MenuOption<V>[];
  value: V | V[];
  onChange: (value: V) => void;
  multiple?: boolean;
  /** Highlights the button (a filter is applied). */
  active?: boolean;
  align?: "left" | "right";
  footer?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const chosen = (v: V) => (Array.isArray(value) ? value.includes(v) : value === v);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-sm font-medium transition-colors ${
          active ? "border-blue-300 bg-blue-50 text-blue-700" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
        }`}
      >
        {Icon && <Icon size={13} />}
        <span className="max-w-44 truncate">{label}</span>
        <ChevronDown size={13} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div
          id={id}
          role="listbox"
          aria-multiselectable={multiple || undefined}
          className={`absolute top-full z-40 mt-1 max-h-80 w-64 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg ${align === "right" ? "right-0" : "left-0"}`}
        >
          {options.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={chosen(opt.value)}
              onClick={() => {
                onChange(opt.value);
                if (!multiple) setOpen(false);
              }}
              className="flex w-full cursor-pointer items-start gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50"
            >
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center text-blue-600">
                {chosen(opt.value) && <Check size={14} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block ${chosen(opt.value) ? "font-medium text-slate-900" : "text-slate-700"}`}>{opt.label}</span>
                {opt.hint && <span className="block text-xs text-slate-400">{opt.hint}</span>}
              </span>
              {typeof opt.count === "number" && (
                <span className="shrink-0 rounded-full bg-slate-100 px-1.5 text-[11px] font-semibold tabular-nums text-slate-500">
                  {opt.count}
                </span>
              )}
            </button>
          ))}
          {footer && <div className="border-t border-slate-100 px-3 py-2">{footer}</div>}
        </div>
      )}
    </div>
  );
}
