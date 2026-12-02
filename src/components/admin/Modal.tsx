import { memo, useEffect, useRef } from "react";
import { X } from "lucide-react";

// Open dialogs, oldest first
const openStack: symbol[] = [];

const SIZES = {
  md: "max-w-lg",
  lg: "max-w-3xl",
  wide: "max-w-5xl",
  xl: "max-w-6xl",
} as const;

/**
 * A dialog over the page. The header and an optional `footer` stay put while
 * the body scrolls, so action buttons are always in reach.
 *
 * `size`: md (default) · lg · wide (same as the `wide` flag) · xl.
 * `tall` makes the dialog use most of the screen height (long forms).
 */
export const Modal = memo(function Modal({
  open,
  onClose,
  title,
  wide,
  size,
  tall,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  wide?: boolean;
  size?: keyof typeof SIZES;
  tall?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const token = Symbol("modal");
    openStack.push(token);
    // Escape closes only the dialog on top when several are stacked
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && openStack[openStack.length - 1] === token) closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      const index = openStack.indexOf(token);
      if (index >= 0) openStack.splice(index, 1);
    };
  }, [open]);

  if (!open) return null;
  const width = SIZES[size || (wide ? "wide" : "md")];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={onClose}>
      <div className="fixed inset-0 bg-black/40" />
      <div
        role="dialog"
        aria-modal="true"
        className={`relative mx-2 flex w-full flex-col overflow-hidden rounded-xl bg-white shadow-xl sm:mx-4 ${width} ${tall ? "h-[94dvh]" : "max-h-[90dvh]"}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-6">
          <h2 className="min-w-0 truncate text-lg font-semibold text-slate-900">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="shrink-0 cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
          >
            <X size={20} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">{children}</div>
        {footer && (
          <div className="shrink-0 border-t border-slate-200 bg-white px-4 py-3 sm:px-6">{footer}</div>
        )}
      </div>
    </div>
  );
});
