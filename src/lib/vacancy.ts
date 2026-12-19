/**
 * Vacancy numbers: every tuition request has one, shown as "#AHT-12"
 * (the backend's TuitionRequest.vacancyNo, given in order of creation).
 */
export const formatVacancyId = (n?: number | null): string =>
  typeof n === "number" && n > 0 ? `#AHT-${n}` : "";

/**
 * The vacancy number a search names, or null: "AHT-12", "#AHT-12", "aht 12",
 * "AHT12" or "#12". A bare "12" is searched as text (it is more often a class).
 * Same rule as the backend and the app.
 */
export function parseVacancyNo(text: string): number | null {
  const value = text.trim();
  const match = value.match(/^#?\s*aht\s*[-#:]?\s*(\d{1,9})$/i) ?? value.match(/^#\s*(\d{1,9})$/);
  if (!match) return null;
  const n = Number(match[1]);
  return n > 0 ? n : null;
}
