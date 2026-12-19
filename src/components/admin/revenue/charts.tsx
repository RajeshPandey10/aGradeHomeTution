"use client";

import { useEffect, useMemo, useRef, useState } from "react";

/**
 * Small SVG charts for the Revenue page. Specs (dataviz skill): bars <= 24px
 * with 4px rounded data-ends and a 2px surface gap between stacked
 * segments, 2px lines, hairline recessive grid, one y-axis, text in text
 * inks (never the series colour), and a hover tooltip on every mark.
 */

export const INK = { primary: "#191919", secondary: "#666666", grid: "#e7e7e7", axis: "#c2c2c2", surface: "#ffffff" };

/** Reference categorical order (validated: adjacent CVD ΔE ≥ 11.8, normal ≥ 23.8). */
export const SERIES_COLORS = {
  prepaid: "#257de0",
  qr: "#f47230",
  postpaid: "#00b894",
  unsold: "#f2a600",
  refunds: "#ec4647",
  net: "#191919",
} as const;

// ── helpers ───────────────────────────────────────────────────────────────

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    setWidth(Math.floor(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Round axis ticks from 0 up past `max`. */
export function niceTicks(max: number, count = 4) {
  if (!(max > 0)) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || 10 * mag;
  const ticks: number[] = [];
  for (let v = 0; v <= max + step * 0.0001; v += step) ticks.push(Math.round(v * 100) / 100);
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

/** 0 · 1,000 · 10K · 1.2L style axis labels (Nepali/Indian grouping). */
export function axisLabel(n: number) {
  const a = Math.abs(n);
  const sign = n < 0 ? "−" : "";
  if (a >= 100000) return `${sign}${+(a / 100000).toFixed(1)}L`;
  if (a >= 10000) return `${sign}${+(a / 1000).toFixed(1)}K`;
  return `${sign}${new Intl.NumberFormat("en-IN").format(Math.round(a))}`;
}

const rs = (n: number) => `Rs. ${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n)}`;

/** A bar path with a 4px rounded data-end and a square base. */
function barPath(x: number, y: number, w: number, h: number, up: boolean, r = 4) {
  if (h <= 0 || w <= 0) return "";
  const rr = Math.min(r, h, w / 2);
  if (up) {
    // data-end at the top
    return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
  }
  // data-end at the bottom (negative bar)
  return `M${x},${y}V${y + h - rr}Q${x},${y + h} ${x + rr},${y + h}H${x + w - rr}Q${x + w},${y + h} ${x + w},${y + h - rr}V${y}Z`;
}

interface TipRow {
  label: string;
  value: string;
  color?: string;
  strong?: boolean;
}

function Tooltip({ x, y, title, rows, width }: { x: number; y: number; title: string; rows: TipRow[]; width: number }) {
  const left = Math.min(Math.max(x + 12, 4), Math.max(width - 214, 4));
  return (
    <div
      className="pointer-events-none absolute z-10 w-52 rounded-lg bg-white px-3 py-2 text-xs shadow-lg ring-1 ring-black/10"
      style={{ left, top: Math.max(y - 10, 0) }}
      role="status"
    >
      <p className="mb-1 font-medium text-slate-500">{title}</p>
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-2 py-0.5">
          {r.color && <span className="h-0.5 w-3 shrink-0 rounded" style={{ background: r.color }} />}
          <span className="flex-1 text-slate-500">{r.label}</span>
          <span className={`tabular-nums ${r.strong ? "font-semibold text-slate-900" : "text-slate-800"}`}>{r.value}</span>
        </div>
      ))}
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string; kind?: "box" | "line" }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
      {items.map((i) => (
        <li key={i.label} className="inline-flex items-center gap-1.5">
          {i.kind === "line" ? (
            <span className="h-0.5 w-4 rounded" style={{ background: i.color }} />
          ) : (
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />
          )}
          {i.label}
        </li>
      ))}
    </ul>
  );
}

// ── Stacked revenue columns (+ refunds below the baseline, net line) ─────

export interface StackSeries {
  key: string;
  label: string;
  color: string;
}

export function RevenueColumns({
  points,
  series,
  negative,
  line,
  height = 280,
}: {
  points: { key: string; label: string; values: Record<string, number> }[];
  /** Stacked upward, in this order from the baseline. */
  series: StackSeries[];
  /** Drawn below the baseline (refunds). */
  negative?: StackSeries;
  /** A line over the columns on the same axis (net). */
  line?: StackSeries;
  height?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { top: 12, right: 8, bottom: 28, left: 52 };
  const plotW = Math.max(width - pad.left - pad.right, 10);
  const plotH = height - pad.top - pad.bottom;

  const { ticks, negTicks, zeroY, scale } = useMemo(() => {
    const maxUp = Math.max(0, ...points.map((p) => series.reduce((s, ser) => s + Math.max(p.values[ser.key] || 0, 0), 0)), ...(line ? points.map((p) => p.values[line.key] || 0) : []));
    const maxDown = negative ? Math.max(0, ...points.map((p) => Math.abs(p.values[negative.key] || 0)), ...(line ? points.map((p) => -(p.values[line.key] || 0)) : [])) : 0;
    const up = niceTicks(maxUp || 1);
    const top = up[up.length - 1];
    const down = maxDown > 0 ? niceTicks(maxDown, Math.max(1, Math.round((maxDown / (top + maxDown)) * 4))) : [0];
    const bottom = down[down.length - 1];
    const total = top + bottom || 1;
    const scale = plotH / total;
    return { ticks: up, negTicks: down.slice(1), zeroY: pad.top + top * scale, scale };
  }, [points, series, negative, line, plotH, pad.top]);

  const n = points.length || 1;
  const band = plotW / n;
  const barW = Math.min(24, Math.max(band * 0.62, 2));
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(plotW / 64, 1)));

  return (
    <div ref={ref} className="relative w-full" onPointerLeave={() => setHover(null)}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label="Revenue by period">
          {ticks.map((t) => (
            <g key={`u${t}`}>
              <line x1={pad.left} x2={width - pad.right} y1={zeroY - t * scale} y2={zeroY - t * scale} stroke={t === 0 ? INK.axis : INK.grid} strokeWidth={1} />
              <text x={pad.left - 8} y={zeroY - t * scale} dy="0.32em" textAnchor="end" fontSize={11} fill={INK.secondary} className="tabular-nums">
                {axisLabel(t)}
              </text>
            </g>
          ))}
          {negTicks.map((t) => (
            <g key={`d${t}`}>
              <line x1={pad.left} x2={width - pad.right} y1={zeroY + t * scale} y2={zeroY + t * scale} stroke={INK.grid} strokeWidth={1} />
              <text x={pad.left - 8} y={zeroY + t * scale} dy="0.32em" textAnchor="end" fontSize={11} fill={INK.secondary} className="tabular-nums">
                {axisLabel(-t)}
              </text>
            </g>
          ))}
          {points.map((p, i) => {
            const cx = pad.left + band * i + band / 2;
            const x = cx - barW / 2;
            let y = zeroY;
            const visible = series.filter((s) => (p.values[s.key] || 0) > 0);
            const segs = visible.map((s, si) => {
              const h = (p.values[s.key] || 0) * scale;
              const gap = si > 0 ? 2 : 0; // 2px surface gap between stacked segments
              y -= h;
              const isTop = si === visible.length - 1;
              const d = isTop ? barPath(x, y, barW, Math.max(h - gap, 0), true) : `M${x},${y}h${barW}v${Math.max(h - gap, 0)}h${-barW}Z`;
              return <path key={s.key} d={d} fill={s.color} opacity={hover === null || hover === i ? 1 : 0.45} />;
            });
            const neg = negative ? Math.abs(p.values[negative.key] || 0) * scale : 0;
            return (
              <g key={p.key}>
                {segs}
                {neg > 0 && (
                  <path d={barPath(x, zeroY + 2, barW, Math.max(neg - 2, 1), false)} fill={negative!.color} opacity={hover === null || hover === i ? 1 : 0.45} />
                )}
                {i % labelEvery === 0 && (
                  <text x={cx} y={height - 8} textAnchor="middle" fontSize={11} fill={INK.secondary}>
                    {p.label}
                  </text>
                )}
                {/* Hit target: the whole band */}
                <rect
                  x={pad.left + band * i}
                  y={pad.top}
                  width={band}
                  height={plotH}
                  fill="transparent"
                  tabIndex={0}
                  onPointerEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  aria-label={`${p.label}: ${series.map((s) => `${s.label} ${rs(p.values[s.key] || 0)}`).join(", ")}`}
                />
              </g>
            );
          })}
          {line && points.length > 1 && (
            <polyline
              fill="none"
              stroke={line.color}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              points={points.map((p, i) => `${pad.left + band * i + band / 2},${zeroY - (p.values[line.key] || 0) * scale}`).join(" ")}
              pointerEvents="none"
            />
          )}
          {line && hover !== null && (
            <>
              <line x1={pad.left + band * hover + band / 2} x2={pad.left + band * hover + band / 2} y1={pad.top} y2={pad.top + plotH} stroke={INK.axis} strokeWidth={1} pointerEvents="none" />
              <circle cx={pad.left + band * hover + band / 2} cy={zeroY - (points[hover].values[line.key] || 0) * scale} r={4} fill={line.color} stroke={INK.surface} strokeWidth={2} pointerEvents="none" />
            </>
          )}
        </svg>
      )}
      {hover !== null && points[hover] && (
        <Tooltip
          width={width}
          x={pad.left + band * hover + band / 2}
          y={pad.top}
          title={points[hover].label}
          rows={[
            ...(line ? [{ label: line.label, value: rs(points[hover].values[line.key] || 0), color: line.color, strong: true }] : []),
            ...series.map((s) => ({ label: s.label, value: rs(points[hover].values[s.key] || 0), color: s.color })),
            ...(negative ? [{ label: negative.label, value: `− ${rs(Math.abs(points[hover].values[negative.key] || 0))}`, color: negative.color }] : []),
          ]}
        />
      )}
    </div>
  );
}

// ── Lines (counts over time) ──────────────────────────────────────────────

export function LineChart({
  points,
  series,
  height = 220,
  format = (n: number) => String(n),
}: {
  points: { key: string; label: string; values: Record<string, number> }[];
  series: StackSeries[];
  height?: number;
  format?: (n: number) => string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { top: 12, right: 12, bottom: 28, left: 40 };
  const plotW = Math.max(width - pad.left - pad.right, 10);
  const plotH = height - pad.top - pad.bottom;
  const max = Math.max(1, ...points.flatMap((p) => series.map((s) => p.values[s.key] || 0)));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1];
  const n = points.length;
  const xAt = (i: number) => pad.left + (n <= 1 ? plotW / 2 : (plotW * i) / (n - 1));
  const yAt = (v: number) => pad.top + plotH - (v / top) * plotH;
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(plotW / 64, 1)));

  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const box = (e.currentTarget as SVGRectElement).getBoundingClientRect();
    const rel = (e.clientX - box.left) / Math.max(box.width, 1);
    setHover(Math.max(0, Math.min(n - 1, Math.round(rel * (n - 1)))));
  };

  return (
    <div ref={ref} className="relative w-full" onPointerLeave={() => setHover(null)}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={series.map((s) => s.label).join(" and ")}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={yAt(t)} y2={yAt(t)} stroke={t === 0 ? INK.axis : INK.grid} strokeWidth={1} />
              <text x={pad.left - 8} y={yAt(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={INK.secondary} className="tabular-nums">
                {format(t)}
              </text>
            </g>
          ))}
          {points.map((p, i) =>
            i % labelEvery === 0 ? (
              <text key={p.key} x={xAt(i)} y={height - 8} textAnchor="middle" fontSize={11} fill={INK.secondary}>
                {p.label}
              </text>
            ) : null,
          )}
          {series.map((s) => (
            <polyline
              key={s.key}
              fill="none"
              stroke={s.color}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              points={points.map((p, i) => `${xAt(i)},${yAt(p.values[s.key] || 0)}`).join(" ")}
            />
          ))}
          {hover !== null && (
            <>
              <line x1={xAt(hover)} x2={xAt(hover)} y1={pad.top} y2={pad.top + plotH} stroke={INK.axis} strokeWidth={1} />
              {series.map((s) => (
                <circle key={s.key} cx={xAt(hover)} cy={yAt(points[hover].values[s.key] || 0)} r={4} fill={s.color} stroke={INK.surface} strokeWidth={2} />
              ))}
            </>
          )}
          <rect x={pad.left} y={pad.top} width={plotW} height={plotH} fill="transparent" onPointerMove={onMove} />
        </svg>
      )}
      {hover !== null && points[hover] && (
        <Tooltip
          width={width}
          x={xAt(hover)}
          y={pad.top}
          title={points[hover].label}
          rows={series.map((s) => ({ label: s.label, value: format(points[hover].values[s.key] || 0), color: s.color, strong: true }))}
        />
      )}
    </div>
  );
}

// ── Horizontal bars (ranked lists) ────────────────────────────────────────

export function HBars({
  rows,
  color = SERIES_COLORS.prepaid,
  format = rs,
  empty = "Nothing in this range",
}: {
  rows: { key: string; label: string; value: number; sub?: string }[];
  color?: string;
  format?: (n: number) => string;
  empty?: string;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  if (!rows.length) return <p className="py-6 text-center text-sm text-slate-400">{empty}</p>;
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li
          key={r.key}
          className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm"
          onPointerEnter={() => setHover(r.key)}
          onPointerLeave={() => setHover(null)}
          title={`${r.label}: ${format(r.value)}${r.sub ? ` · ${r.sub}` : ""}`}
        >
          <span className="truncate text-slate-700">{r.label}</span>
          <span className="relative h-3 rounded-r bg-transparent">
            <span
              className="absolute inset-y-0 left-0 rounded-r transition-opacity"
              style={{ width: `${Math.max((Math.abs(r.value) / max) * 100, 1.5)}%`, background: color, opacity: hover && hover !== r.key ? 0.45 : 1 }}
            />
          </span>
          <span className="whitespace-nowrap text-right text-xs tabular-nums text-slate-800">
            {format(r.value)}
            {r.sub && <span className="block text-[11px] text-slate-400">{r.sub}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

// ── Segmented bar (one whole, split into parts) ───────────────────────────

export function SegmentedBar({
  parts,
  format = rs,
}: {
  parts: { key: string; label: string; value: number; color: string }[];
  format?: (n: number) => string;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const total = parts.reduce((s, p) => s + Math.max(p.value, 0), 0);
  return (
    <div>
      <div className="flex h-5 gap-0.5 overflow-hidden rounded-md bg-slate-100" role="img" aria-label={parts.map((p) => `${p.label} ${format(p.value)}`).join(", ")}>
        {total > 0 &&
          parts
            .filter((p) => p.value > 0)
            .map((p) => (
              <span
                key={p.key}
                className="h-full transition-opacity"
                style={{ width: `${(p.value / total) * 100}%`, background: p.color, opacity: hover && hover !== p.key ? 0.45 : 1 }}
                onPointerEnter={() => setHover(p.key)}
                onPointerLeave={() => setHover(null)}
                title={`${p.label}: ${format(p.value)} (${Math.round((p.value / total) * 100)}%)`}
              />
            ))}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
        {parts.map((p) => (
          <li key={p.key} className="min-w-0" onPointerEnter={() => setHover(p.key)} onPointerLeave={() => setHover(null)}>
            <span className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: p.color }} />
              <span className="truncate">{p.label}</span>
            </span>
            <span className="block text-sm font-semibold tabular-nums text-slate-900">{format(p.value)}</span>
            <span className="block text-[11px] tabular-nums text-slate-400">{total ? `${Math.round((Math.max(p.value, 0) / total) * 100)}%` : "—"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── Simple columns (single series) ────────────────────────────────────────

export function Columns({
  rows,
  color = SERIES_COLORS.prepaid,
  height = 200,
  format = rs,
  highlight,
}: {
  rows: { key: string; label: string; value: number; sub?: string }[];
  color?: string;
  height?: number;
  format?: (n: number) => string;
  /** Key of the column to call out (e.g. the best day). */
  highlight?: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { top: 20, right: 4, bottom: 24, left: 4 };
  const plotW = Math.max(width - pad.left - pad.right, 10);
  const plotH = height - pad.top - pad.bottom;
  const max = Math.max(1, ...rows.map((r) => r.value));
  const band = plotW / Math.max(rows.length, 1);
  const barW = Math.min(24, band * 0.6);
  return (
    <div ref={ref} className="relative w-full" onPointerLeave={() => setHover(null)}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={rows.map((r) => `${r.label} ${format(r.value)}`).join(", ")}>
          <line x1={pad.left} x2={width - pad.right} y1={pad.top + plotH} y2={pad.top + plotH} stroke={INK.axis} strokeWidth={1} />
          {rows.map((r, i) => {
            const h = (Math.max(r.value, 0) / max) * plotH;
            const cx = pad.left + band * i + band / 2;
            return (
              <g key={r.key}>
                <path d={barPath(cx - barW / 2, pad.top + plotH - h, barW, h, true)} fill={color} opacity={hover === null || hover === i ? 1 : 0.45} />
                {(r.key === highlight || hover === i) && r.value > 0 && (
                  <text x={cx} y={pad.top + plotH - h - 6} textAnchor="middle" fontSize={11} fill={INK.primary} className="tabular-nums">
                    {axisLabel(r.value)}
                  </text>
                )}
                <text x={cx} y={height - 6} textAnchor="middle" fontSize={11} fill={r.key === highlight ? INK.primary : INK.secondary} fontWeight={r.key === highlight ? 600 : 400}>
                  {r.label}
                </text>
                <rect x={pad.left + band * i} y={pad.top} width={band} height={plotH} fill="transparent" onPointerEnter={() => setHover(i)} tabIndex={0} onFocus={() => setHover(i)} onBlur={() => setHover(null)} aria-label={`${r.label}: ${format(r.value)}`} />
              </g>
            );
          })}
        </svg>
      )}
      {hover !== null && rows[hover] && (
        <Tooltip
          width={width}
          x={pad.left + band * hover + band / 2}
          y={pad.top}
          title={rows[hover].label}
          rows={[{ label: "Revenue", value: format(rows[hover].value), color, strong: true }, ...(rows[hover].sub ? [{ label: "Deals", value: rows[hover].sub! }] : [])]}
        />
      )}
    </div>
  );
}
