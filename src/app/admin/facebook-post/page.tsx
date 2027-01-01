"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, Download, ImagePlus, Loader2 } from "lucide-react";
import { PageHeader } from "@/components/admin/PageHeader";
import { EmptyState, Loading } from "@/components/admin/UI";
import { primaryButton, secondaryButton } from "@/components/admin/labels/TeacherLabelsModal";
import { useToast } from "@/hooks/useToast";
import { getErrorMessage } from "@/lib/errors";
import { drawVacancies } from "@/lib/facebookImage";
import { gradeText, shortLocation } from "@/lib/fbPost";
import { todayKey } from "@/lib/nepalTime";
import { useRealtimeRefresh } from "@/lib/socket";
import { formatVacancyId } from "@/lib/vacancy";
import { parentService, type ParentProfile } from "@/services/parentService";

export default function FacebookPostPage() {
  const toast = useToast();
  const [vacant, setVacant] = useState<ParentProfile[] | null>(null);
  const [excluded, setExcluded] = useState<string[]>([]);
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [drawing, setDrawing] = useState(false);

  const load = useCallback(async () => {
    const { data } = await parentService.getRequests();
    const list = (data || [])
      .filter((r) => r.status === "vacant")
      .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    setVacant(list);
    return list;
  }, []);
  const refresh = useCallback(() => {
    load().catch((err) => toast.error(getErrorMessage(err, "Couldn't load the vacant tuitions")));
  }, [load, toast]);
  useEffect(refresh, [refresh]);
  useRealtimeRefresh(refresh, ["parent-request:status-updated", "parent-request:created", "parent-request:updated", "parent-request:deleted", "request:available", "request:fulfilled"], 500);
  useEffect(() => () => void (image && URL.revokeObjectURL(image.url)), [image]);

  const chosen = useMemo(() => (vacant ?? []).filter((r) => !excluded.includes(r._id)), [vacant, excluded]);

  /** Draws the picture from the vacancies as they are right now. */
  const generate = async () => {
    setDrawing(true);
    try {
      const fresh = (await load()).filter((r) => !excluded.includes(r._id));
      if (!fresh.length) return toast.error("No vacant tuition is chosen");
      const blob = await drawVacancies(fresh);
      setImage({ blob, url: URL.createObjectURL(blob) });
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't make the picture"));
    } finally {
      setDrawing(false);
    }
  };
  const copy = async () => {
    if (!image) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": image.blob })]);
      toast.success("Picture copied");
    } catch {
      toast.error("The browser didn't allow copying. Download it instead.");
    }
  };

  return (
    <div>
      <PageHeader title="Facebook post" subtitle="One picture of every vacant tuition" />
      {!vacant ? (
        <Loading />
      ) : vacant.length === 0 ? (
        <EmptyState message="No tuition is vacant right now" />
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
          <section aria-label="Tuitions in the picture" className="space-y-3">
            <button type="button" onClick={generate} disabled={drawing || !chosen.length} className={`${primaryButton} w-full justify-center py-2.5`}>
              {drawing ? <Loader2 size={16} className="animate-spin" /> : <ImagePlus size={16} />} Generate tuitions
            </button>
            <div className="flex items-center justify-between text-sm text-slate-600">
              <span>{chosen.length} of {vacant.length} included</span>
              <button type="button" className="cursor-pointer font-medium text-blue-700 hover:underline" onClick={() => setExcluded(chosen.length === vacant.length ? vacant.map((r) => r._id) : [])}>
                {chosen.length === vacant.length ? "Exclude all" : "Include all"}
              </button>
            </div>
            <ul className="scrollbar-none max-h-[calc(100dvh-13rem)] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white">
              {vacant.map((r) => (
                <li key={r._id}>
                  <label className="flex cursor-pointer items-start gap-3 px-3 py-2.5 text-sm hover:bg-slate-50">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 accent-blue-600"
                      checked={!excluded.includes(r._id)}
                      onChange={() => setExcluded((list) => (list.includes(r._id) ? list.filter((x) => x !== r._id) : [...list, r._id]))}
                    />
                    <span className="min-w-0 flex-1" title={r.location}>
                      <span className="block truncate font-medium text-slate-900">{shortLocation(r.location)}</span>
                      <span className="block truncate text-slate-500">{[formatVacancyId(r.vacancyNo), gradeText(r)].filter(Boolean).join(" · ")}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </section>
          <section aria-label="Picture" className="min-w-0">
            {image ? (
              <>
                <div className="mb-3 flex gap-2">
                  <a href={image.url} download={`agrade-tuitions-${todayKey()}.png`} className={primaryButton}><Download size={15} /> Download</a>
                  <button type="button" onClick={copy} className={secondaryButton}><Copy size={15} /> Copy picture</button>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image.url} alt={`Picture of ${chosen.length} vacant tuitions`} className="max-w-full rounded-lg border border-slate-200 lg:max-w-2xl" />
              </>
            ) : (
              <EmptyState message="Press Generate tuitions to make the picture" />
            )}
          </section>
        </div>
      )}
    </div>
  );
}
