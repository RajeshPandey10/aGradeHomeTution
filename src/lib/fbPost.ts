import { labelFor } from "@/lib/enums";
import type { ParentProfile } from "@/services/parentService";

/** The WhatsApp number teachers are asked to write to in every Facebook post. */
export const FB_WHATSAPP = "9716950123";

/** "Near Bal Vikash School, Suryabinayak" — the first two parts of the address. */
export const shortLocation = (location?: string) =>
  String(location || "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 2)
    .join(", ") || "—";

/** One "7 (NEB)" per student. */
export const gradeParts = (r: ParentProfile): string[] => {
  const count = Math.max(r.grade?.length || 0, r.board?.length || 0);
  const parts: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const b = r.board?.[i];
    const board = b === "other" ? r.specificBoard?.[i] || "Other" : b ? labelFor("board", b) : "";
    const grade = r.grade?.[i] || "";
    if (grade || board) parts.push(board ? `${grade || "—"} (${board})` : grade);
  }
  return parts;
};

export const gradeText = (r: ParentProfile) => gradeParts(r).join(", ") || "—";

export const timeText = (r: ParentProfile) =>
  (r.timeSlots || []).map((s) => `${s.start}-${s.end}`).join(" or ") || "—";

export const salaryText = (salary?: string) => {
  const s = String(salary || "").trim();
  if (!s) return "—";
  return /^\d[\d,.]*$/.test(s) ? `Rs. ${s} per month` : s;
};

/** Every subject once, in the order entered (each student has one comma-joined string). */
export const subjectsText = (r: ParentProfile) => {
  const seen = new Set<string>();
  const all = (r.subjects || [])
    .flatMap((s) => String(s || "").split(","))
    .map((s) => s.trim())
    .filter((s) => {
      const key = s.toLowerCase();
      if (!s || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  return all.join(", ") || "—";
};

/** The rows of a vacancy, in the order the Facebook post gives them. */
export const vacancyRows = (r: ParentProfile): [string, string][] => [
  ["location", shortLocation(r.location)],
  ["Grade", gradeText(r)],
  ["Salary", salaryText(r.salary)],
  ["Teacher Preferred", labelFor("teacherGender", r.teacherGender) || "Any"],
  ["Time", timeText(r)],
  ["Subjects", subjectsText(r)],
];

/** A vacancy as the text pasted into a Facebook post. */
export function fbPostText(r: ParentProfile): string {
  const requirement = String(r.requirements || "").replace(/\s+/g, " ").trim() || "Friendly and polite teacher";
  return [
    "Home Tutor Required:",
    ...vacancyRows(r).map(([label, value]) => `${label}: ${value}`),
    "",
    `Requirement:- ${requirement}`,
    "",
    `Interested and qualified teachers are requested to contact us via WhatsApp ${FB_WHATSAPP}`,
  ].join("\n");
}

/** Copies text; falls back to a hidden field where the clipboard API is missing (plain http). */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement("textarea");
    field.value = text;
    field.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(field);
    field.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      /* not allowed */
    }
    field.remove();
    return ok;
  }
}
