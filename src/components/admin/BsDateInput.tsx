"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  BS_MONTHS,
  FIRST_BS_YEAR,
  LAST_BS_YEAR,
  WEEKDAYS,
  daysInBsMonth,
  formatBsDate,
  fromBs,
  shiftBsMonth,
  toBs,
} from "@/lib/bsDate";
import { todayKey } from "@/lib/nepalTime";

const YEARS = Array.from({ length: LAST_BS_YEAR - FIRST_BS_YEAR + 1 }, (_, i) => FIRST_BS_YEAR + i);
const PANEL_WIDTH = 288;
const PANEL_HEIGHT = 340;

/**
 * A date field that shows and picks Nepali (BS) dates. Its value stays the AD
 * day (YYYY-MM-DD), so nothing that stores or sends the date changes.
 */
export function BsDateInput({
  value,
  onChange,
  min,
  max,
  id,
  className = "",
  placeholder = "Choose a date",
  disabled,
  clearable = false,
  ...aria
}: {
  value: string;
  onChange: (value: string) => void;
  /** AD days (YYYY-MM-DD), inclusive. */
  min?: string;
  max?: string;
  id?: string;
  className?: string;
  placeholder?: string;
  disabled?: boolean;
  clearable?: boolean;
  "aria-label"?: string;
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState({ year: 2083, month: 1 });
  const [spot, setSpot] = useState({ top: 0, left: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const today = todayKey();

  const show = () => {
    const at = toBs(value || (max && max < today ? max : today)) ?? toBs(today);
    if (at) setView({ year: at.year, month: at.month });
    setOpen(true);
  };

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const box = buttonRef.current?.getBoundingClientRect();
      if (!box) return;
      const below = box.bottom + 6;
      const top = below + PANEL_HEIGHT > window.innerHeight ? Math.max(8, box.top - PANEL_HEIGHT - 6) : below;
      setSpot({ top, left: Math.max(8, Math.min(box.left, window.innerWidth - PANEL_WIDTH - 8)) });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!panelRef.current?.contains(target) && !buttonRef.current?.contains(target)) setOpen(false);
    };
    // Closes the calendar only, not the dialog it is in
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  const length = daysInBsMonth(view.year, view.month);
  const first = fromBs(view.year, view.month, 1);
  const lead = first ? new Date(`${first}T00:00:00Z`).getUTCDay() : 0;
  const step = (n: number) => {
    const next = shiftBsMonth(view.year, view.month, n);
    if (daysInBsMonth(next.year, next.month)) setView(next);
  };
  const allowed = (key: string) => (!min || key >= min) && (!max || key <= max);
  const pick = (key: string) => {
    onChange(key);
    setOpen(false);
    buttonRef.current?.focus();
  };

  return (
    <>
      <span className={`relative inline-flex items-center ${className ? "" : "w-full"}`}>
        <button
          ref={buttonRef}
          id={id}
          type="button"
          disabled={disabled}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={aria["aria-label"] ? `${aria["aria-label"]}: ${value ? formatBsDate(value) : "not set"}` : undefined}
          onClick={() => (open ? setOpen(false) : show())}
          className={`inline-flex cursor-pointer items-center gap-2 text-left disabled:cursor-not-allowed disabled:opacity-50 ${
            className || "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
          }`}
        >
          <CalendarDays size={15} className="shrink-0 text-slate-400" />
          <span className={`flex-1 whitespace-nowrap ${value ? "" : "text-slate-400"}`}>
            {value ? formatBsDate(value) : placeholder}
          </span>
        </button>
        {clearable && value && !disabled && (
          <button
            type="button"
            aria-label="Clear date"
            onClick={() => onChange("")}
            className="absolute right-1.5 cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-100"
          >
            <X size={13} />
          </button>
        )}
      </span>
      {open &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label="Choose a Nepali date"
            onClick={(e) => e.stopPropagation()}
            style={{ top: spot.top, left: spot.left, width: PANEL_WIDTH }}
            className="fixed z-[1100] rounded-xl border border-slate-200 bg-white p-3 text-slate-900 shadow-xl"
          >
            <div className="mb-2 flex items-center gap-1">
              <button type="button" aria-label="Previous month" onClick={() => step(-1)} className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
                <ChevronLeft size={16} />
              </button>
              <select
                aria-label="Month"
                value={view.month}
                onChange={(e) => setView((v) => ({ ...v, month: Number(e.target.value) }))}
                className="min-w-0 flex-1 cursor-pointer rounded-lg bg-white px-1 py-1 text-sm font-semibold hover:bg-slate-50"
              >
                {BS_MONTHS.map((m, i) => (
                  <option key={m} value={i + 1}>{m}</option>
                ))}
              </select>
              <select
                aria-label="Year"
                value={view.year}
                onChange={(e) => setView((v) => ({ ...v, year: Number(e.target.value) }))}
                className="cursor-pointer rounded-lg bg-white px-1 py-1 text-sm font-semibold hover:bg-slate-50"
              >
                {YEARS.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
              <button type="button" aria-label="Next month" onClick={() => step(1)} className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
                <ChevronRight size={16} />
              </button>
            </div>
            <div className="grid grid-cols-7 text-center text-xs text-slate-400">
              {WEEKDAYS.map((d) => (
                <span key={d} className="py-1">{d.slice(0, 2)}</span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-0.5">
              {Array.from({ length: lead }, (_, i) => (
                <span key={`gap-${i}`} />
              ))}
              {Array.from({ length }, (_, i) => {
                const key = fromBs(view.year, view.month, i + 1);
                const chosen = key === value;
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={!allowed(key)}
                    aria-label={formatBsDate(key)}
                    aria-pressed={chosen}
                    onClick={() => pick(key)}
                    className={`h-9 cursor-pointer rounded-lg text-sm tabular-nums disabled:cursor-not-allowed disabled:text-slate-300 ${
                      chosen
                        ? "bg-blue-600 font-semibold text-white"
                        : key === today
                          ? "font-semibold text-blue-700 ring-1 ring-inset ring-blue-300 enabled:hover:bg-blue-50"
                          : "enabled:hover:bg-slate-100"
                    }`}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
            {allowed(today) && (
              <button type="button" onClick={() => pick(today)} className="mt-2 w-full cursor-pointer rounded-lg py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-50">
                Today
              </button>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}

/**
 * Nepali date plus a time. The value is the `YYYY-MM-DDTHH:mm` string a
 * datetime-local input would give (see lib/datetime.ts).
 */
export function BsDateTimeInput({
  value,
  onChange,
  max,
  min,
  id,
  disabled,
  className = "",
  clearable,
  ...aria
}: {
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
  clearable?: boolean;
  "aria-label"?: string;
}) {
  const [day = "", clock = ""] = value.split("T");
  return (
    <span className={`flex gap-2 ${className}`}>
      <span className="min-w-0 flex-1">
        <BsDateInput
          id={id}
          value={day}
          min={min?.slice(0, 10)}
          max={max?.slice(0, 10)}
          disabled={disabled}
          clearable={clearable}
          onChange={(d) => onChange(d ? `${d}T${clock || "12:00"}` : "")}
          aria-label={aria["aria-label"]}
        />
      </span>
      <input
        type="time"
        aria-label={`${aria["aria-label"] || "Date"} time`}
        value={clock}
        disabled={disabled || !day}
        onChange={(e) => e.target.value && onChange(`${day}T${e.target.value}`)}
        className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
      />
    </span>
  );
}
