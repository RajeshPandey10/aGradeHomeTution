"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Expand, LocateFixed, MapPin, Minimize, RefreshCw } from "lucide-react";
import { Loading } from "@/components/admin/UI";
import { useToast } from "@/hooks/useToast";
import { getErrorMessage } from "@/lib/errors";
import { useRealtimeRefresh } from "@/lib/socket";
import { parentService, type ParentProfile } from "@/services/parentService";
import { inValley } from "@/components/admin/map/valley";

// Leaflet needs the browser
const VacancyMap = dynamic(() => import("@/components/admin/map/VacancyMap"), {
  ssr: false,
  loading: () => <Loading />,
});

/**
 * Every vacant request inside Kathmandu valley as a red pin. Hover a pin for
 * its details; click it to open the request. Updates live.
 */
export default function MapPage() {
  const toast = useToast();
  const router = useRouter();
  const [requests, setRequests] = useState<ParentProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fitVersion, setFitVersion] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const frameRef = useRef<HTMLDivElement>(null);

  const fetchAll = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await parentService.getRequests();
      setRequests(res.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load requests"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);
  useRealtimeRefresh(
    fetchAll,
    [
      "parent-request:status-updated",
      "parent-request:created",
      "parent-request:updated",
      "parent-request:deleted",
      "request:fulfilled",
      "request:available",
      "request:locked",
      "request:expired",
      "request:under-review",
    ],
    500,
  );

  // Fit the view to the pins once they first arrive
  const fitted = useRef(false);
  useEffect(() => {
    if (!loading && !fitted.current) {
      fitted.current = true;
      setFitVersion((v) => v + 1);
    }
  }, [loading]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === frameRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void frameRef.current?.requestFullscreen?.();
  };

  const { inside, outside, noCoordinates } = useMemo(() => {
    const vacant = requests.filter((r) => r.status === "vacant");
    const located = vacant.filter((r) => typeof r.latitude === "number" && typeof r.longitude === "number");
    return {
      inside: located.filter((r) => inValley(r.latitude, r.longitude)),
      outside: located.filter((r) => !inValley(r.latitude, r.longitude)).length,
      noCoordinates: vacant.length - located.length,
    };
  }, [requests]);

  return (
    <div className="-m-4 flex h-[calc(100dvh-4rem)] flex-col sm:-m-6">
      {/* `isolate` keeps Leaflet's high z-index panes (and the overlay
          below) inside the map, so the sidebar opens over it */}
      <div
        ref={frameRef}
        className="relative isolate min-h-0 flex-1 bg-slate-100"
      >
        {loading ? (
          <Loading />
        ) : (
          <VacancyMap
            vacancies={inside}
            fitVersion={fitVersion}
            sizeToken={fullscreen ? 1 : 0}
            onOpen={(r) => router.push(`/admin/parent-requests?request=${r._id}`)}
          />
        )}

        {/* Overlay: title, counts and controls (above Leaflet's panes) */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[1000] flex flex-wrap items-start justify-between gap-2 p-3">
          <div className="pointer-events-auto rounded-xl bg-white/95 px-4 py-2.5 shadow-md ring-1 ring-slate-200">
            <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <MapPin size={16} className="text-red-600" /> Vacancies in Kathmandu valley
              <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">{inside.length}</span>
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Hover a pin for details · click to open
              {outside > 0 && ` · ${outside} vacant outside the valley`}
              {noCoordinates > 0 && ` · ${noCoordinates} without a map location`}
            </p>
          </div>
          <div className="pointer-events-auto flex gap-1.5">
            {[
              { label: "Fit all pins", icon: LocateFixed, onClick: () => setFitVersion((v) => v + 1) },
              { label: "Refresh", icon: RefreshCw, onClick: () => fetchAll(), spin: refreshing },
              { label: fullscreen ? "Exit full screen" : "Full screen", icon: fullscreen ? Minimize : Expand, onClick: toggleFullscreen },
            ].map((b) => (
              <button
                key={b.label}
                type="button"
                onClick={b.onClick}
                title={b.label}
                aria-label={b.label}
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl bg-white/95 text-slate-700 shadow-md ring-1 ring-slate-200 hover:bg-white"
              >
                <b.icon size={18} className={b.spin ? "animate-spin" : ""} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
