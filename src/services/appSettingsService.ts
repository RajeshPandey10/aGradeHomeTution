import api from "@/lib/axios";
import { handleRequest } from "./api";

/** The two WhatsApp numbers the mobile app opens a chat with. */
export type WhatsAppField = "adminChat" | "support";

export interface AppSettings {
  /** The numbers the app uses now (the default when none was set), e.g. "+9779716950123". */
  whatsapp: Record<WhatsAppField, string>;
  usingDefault: { whatsapp: Record<WhatsAppField, boolean> };
  defaults: { whatsapp: Record<WhatsAppField, string> };
  updatedAt: string | null;
}

export const appSettingsService = {
  get: () => handleRequest<AppSettings>(() => api.get("/api/admin/app-settings")),

  /**
   * Saves the numbers given; the server adds +977 to a 10-digit Nepal number.
   * null puts a number back to its default.
   */
  updateWhatsApp: (whatsapp: Partial<Record<WhatsAppField, string | null>>) =>
    handleRequest<AppSettings>(() => api.put("/api/admin/app-settings", { whatsapp })),
};
