"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Loader2, MessageCircle, RotateCcw } from "lucide-react";
import { PageHeader } from "@/components/admin/DataTable";
import { Loading } from "@/components/admin/UI";
import { useToast } from "@/hooks/useToast";
import { getErrorMessage } from "@/lib/errors";
import { formatShortDate, formatTime } from "@/lib/nepalTime";
import { appSettingsService, type AppSettings, type WhatsAppField } from "@/services/appSettingsService";

const NUMBERS: { field: WhatsAppField; title: string; usedFor: string[] }[] = [
  {
    field: "adminChat",
    title: "Admin chat",
    usedFor: [
      "The green WhatsApp button on Tuition Details",
      "The WhatsApp button on the booked tuition page",
      "The second WhatsApp button in Help & Support",
    ],
  },
  {
    field: "support",
    title: "Support",
    usedFor: [
      "The first WhatsApp button in Help & Support",
      "The WhatsApp icon in Help & Support, for parents (for teachers it opens the WhatsApp channel)",
    ],
  },
];

const inputClass =
  "min-w-0 flex-1 rounded-lg border bg-white px-3 py-2 text-[15px] text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500";

/** A wa.me link for "+9779716950123", to check the number opens the right chat. */
const waLink = (number: string) => `https://wa.me/${number.replace(/\D/g, "")}`;

function NumberCard({
  spec,
  settings,
  onSaved,
}: {
  spec: (typeof NUMBERS)[number];
  settings: AppSettings;
  onSaved: (settings: AppSettings, message: string) => void;
}) {
  const current = settings.whatsapp[spec.field];
  const usingDefault = settings.usingDefault.whatsapp[spec.field];
  const fallback = settings.defaults.whatsapp[spec.field];
  // The card is remounted (keyed by the saved number) after a save, so this starts from it
  const [value, setValue] = useState(current);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<"save" | "reset" | null>(null);
  const changed = value.trim() !== "" && value.trim() !== current;

  const save = async (next: string | null) => {
    setSaving(next === null ? "reset" : "save");
    setError(null);
    try {
      const { data } = await appSettingsService.updateWhatsApp({ [spec.field]: next });
      onSaved(data, next === null ? `${spec.title} number is back to the default` : `${spec.title} number saved`);
    } catch (err) {
      setError(getErrorMessage(err, "Couldn't save the number"));
    } finally {
      setSaving(null);
    }
  };

  const id = `whatsapp-${spec.field}`;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <MessageCircle size={18} className="text-green-600" aria-hidden /> {spec.title}
        </h2>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${usingDefault ? "bg-slate-100 text-slate-600" : "bg-green-100 text-green-700"}`}
        >
          {usingDefault ? "Default" : "Changed"}
        </span>
      </div>
      <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-slate-600">
        {spec.usedFor.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>

      <form
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (changed && !saving) void save(value.trim());
        }}
      >
        <label htmlFor={id} className="text-xs font-medium uppercase tracking-wider text-slate-400">
          WhatsApp number
        </label>
        <div className="mt-1 flex flex-wrap gap-2">
          <input
            id={id}
            type="tel"
            inputMode="tel"
            autoComplete="off"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setError(null);
            }}
            placeholder="+977 98XXXXXXXX"
            aria-invalid={!!error}
            aria-describedby={`${id}-help`}
            className={`${inputClass} ${error ? "border-red-400" : "border-slate-300"}`}
          />
          <button
            type="submit"
            disabled={!changed || !!saving}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-[15px] font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {saving === "save" && <Loader2 size={16} className="animate-spin" />} Save
          </button>
          <button
            type="button"
            onClick={() => void save(null)}
            disabled={usingDefault || !!saving}
            title={`Use ${fallback} again`}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-[15px] font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {saving === "reset" ? <Loader2 size={16} className="animate-spin" /> : <RotateCcw size={15} />} Use default
          </button>
        </div>
        {error && <p className="mt-1.5 text-sm text-red-600">{error}</p>}
        <p id={`${id}-help`} className="mt-1.5 text-xs text-slate-500">
          Default {fallback}.{" "}
          <a href={waLink(current)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-blue-600 hover:underline">
            Open {current} in WhatsApp <ExternalLink size={11} aria-hidden />
          </a>
        </p>
      </form>
    </section>
  );
}

/** The WhatsApp numbers the mobile app opens a chat with. */
export default function AppSettingsPage() {
  const toast = useToast();
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchSettings = useCallback(async () => {
    try {
      const { data } = await appSettingsService.get();
      setSettings(data);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to load the app settings"));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void fetchSettings();
  }, [fetchSettings]);

  return (
    <div>
      <PageHeader title="App Settings" subtitle="The WhatsApp numbers the mobile app opens a chat with" />

      {loading ? (
        <Loading />
      ) : !settings ? (
        <p className="text-sm text-slate-600">The settings couldn&apos;t be loaded. Reload the page to try again.</p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {NUMBERS.map((spec) => (
              <NumberCard
                key={`${spec.field}:${settings.whatsapp[spec.field]}`}
                spec={spec}
                settings={settings}
                onSaved={(next, message) => {
                  setSettings(next);
                  toast.success(message);
                }}
              />
            ))}
          </div>
          <div className="mt-4 space-y-1 text-sm text-slate-600">
            <p>
              Type the number with its country code. A Nepal mobile number can be typed as it is: 98XXXXXXXX is saved as +977 98XXXXXXXX.
            </p>
            <p>Phones get a changed number the next time the app is opened. The phone-call buttons in Help &amp; Support don&apos;t change.</p>
            {settings.updatedAt && (
              <p className="text-xs text-slate-400">
                Last changed {formatShortDate(settings.updatedAt)}, {formatTime(settings.updatedAt)}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
