"use client";

import { useEffect, useMemo } from "react";
import L from "leaflet";
import { MapContainer, Marker, Popup, Rectangle, TileLayer, Tooltip, ZoomControl, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import type { ParentProfile } from "@/services/parentService";
import { labelFor } from "@/lib/enums";
import { VALLEY_BOUNDS, VALLEY_CENTER } from "./valley";

// A red map pin drawn in SVG (no image assets to configure)
const redPin = L.divIcon({
  className: "",
  html: `<svg width="30" height="40" viewBox="0 0 30 40" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M15 1C7.3 1 1 7.2 1 14.9 1 25.3 15 39 15 39s14-13.7 14-24.1C29 7.2 22.7 1 15 1z" fill="#dc2626" stroke="#7f1d1d" stroke-width="1.5"/>
    <circle cx="15" cy="15" r="5.5" fill="#fff"/>
  </svg>`,
  iconSize: [30, 40],
  iconAnchor: [15, 39],
  tooltipAnchor: [0, -36],
  popupAnchor: [0, -36],
});

/** "kadaghari, birendra chowk" — the first two parts of the address. */
const shortLocation = (location?: string) =>
  String(location || "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 2)
    .join(", ") || "—";

/** "10 (NEB)", one per student. */
const gradeText = (r: ParentProfile) => {
  const count = Math.max(r.grade?.length || 0, r.board?.length || 0);
  const parts: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const b = r.board?.[i];
    const board = b === "other" ? r.specificBoard?.[i] || "Other" : b ? labelFor("board", b) : "";
    const grade = r.grade?.[i] || "";
    if (grade || board) parts.push(board ? `${grade || "—"} (${board})` : grade);
  }
  return parts.join(", ") || "—";
};

const timeText = (r: ParentProfile) =>
  (r.timeSlots || []).map((s) => `${s.start}-${s.end}`).join(" and ") || "—";

const salaryText = (salary?: string) => {
  const s = String(salary || "").trim();
  if (!s) return "—";
  return /^\d[\d,.]*$/.test(s) ? `Rs. ${s} per month` : s;
};

const subjectsText = (r: ParentProfile) => (r.subjects || []).filter(Boolean).join(", ") || "—";

function Details({ r }: { r: ParentProfile }) {
  const rows: [string, string][] = [
    ["location", shortLocation(r.location)],
    ["Teacher Preferred", labelFor("teacherGender", r.teacherGender) || "Any"],
    ["Grade", gradeText(r)],
    ["Time", timeText(r)],
    ["Salary", salaryText(r.salary)],
    ["Subjects", subjectsText(r)],
  ];
  return (
    <div className="min-w-56 max-w-72 space-y-0.5 text-[13px] leading-snug text-slate-800">
      {rows.map(([label, value]) => (
        <p key={label} className="whitespace-normal">
          <span className="font-semibold">{label}:</span> {value}
        </p>
      ))}
    </div>
  );
}

function FitTo({ points, version }: { points: [number, number][]; version: number }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 0) map.fitBounds(VALLEY_BOUNDS, { padding: [20, 20] });
    else if (points.length === 1) map.setView(points[0], 15);
    else map.fitBounds(points, { padding: [40, 40], maxZoom: 15 });
    // Only when asked (first load / "Fit all"), not on every live refresh
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, version]);
  return null;
}

/** Keeps the map's size right when its container changes (full screen). */
function SizeWatcher({ token }: { token: number }) {
  const map = useMap();
  useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 150);
    return () => clearTimeout(t);
  }, [map, token]);
  return null;
}

export default function VacancyMap({
  vacancies,
  fitVersion,
  sizeToken,
  onOpen,
}: {
  /** Vacant requests inside the valley, with coordinates. */
  vacancies: ParentProfile[];
  /** Change to re-fit the view to the pins. */
  fitVersion: number;
  sizeToken: number;
  onOpen: (r: ParentProfile) => void;
}) {
  const points = useMemo(
    () => vacancies.map((r) => [r.latitude as number, r.longitude as number] as [number, number]),
    [vacancies],
  );
  return (
    <MapContainer
      center={VALLEY_CENTER}
      zoom={12}
      minZoom={10}
      maxBounds={[
        [27.3, 84.9],
        [28.1, 85.85],
      ]}
      scrollWheelZoom
      zoomControl={false}
      className="h-full w-full"
    >
      <ZoomControl position="bottomright" />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Rectangle bounds={VALLEY_BOUNDS} pathOptions={{ color: "#64748b", weight: 1, dashArray: "6 6", fill: false }} />
      <FitTo points={points} version={fitVersion} />
      <SizeWatcher token={sizeToken} />
      {vacancies.map((r) => (
        <Marker key={r._id} position={[r.latitude as number, r.longitude as number]} icon={redPin}>
          <Tooltip direction="top" opacity={1}>
            <Details r={r} />
          </Tooltip>
          <Popup>
            <Details r={r} />
            <button
              type="button"
              onClick={() => onOpen(r)}
              className="mt-2 w-full cursor-pointer rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Open request
            </button>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
