"use client";

import { ArrowLeft, ExternalLink } from "lucide-react";
import PdfViewer from "@/components/admin/pdf-viewer";
import { getImageUrl } from "@/lib/image";

const isImage = (url: string) => /\.(jpe?g|png|gif|webp)(\?|$)/i.test(url);

/** A teacher's document (photo, CV or ID) inside a dialog, with a way back. */
export function DocumentView({ url, onBack }: { url: string; onBack: () => void }) {
  return (
    <div>
      <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-3">
        <button type="button" onClick={onBack} className="inline-flex cursor-pointer items-center gap-1 text-sm text-slate-600 hover:text-slate-900">
          <ArrowLeft size={16} /> Back
        </button>
        <a href={getImageUrl(url)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline">
          <ExternalLink size={14} /> Open in new tab
        </a>
      </div>
      {isImage(url) ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={getImageUrl(url)} alt="Teacher document" className="mx-auto max-h-[70vh] max-w-full rounded-lg object-contain" />
      ) : (
        <PdfViewer url={getImageUrl(url)} />
      )}
    </div>
  );
}
