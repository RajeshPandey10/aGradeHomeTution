import api from "@/lib/axios";
import { handleRequest } from "./api";

/** Notes on vacancies not confirmed yet. Backend: src/controllers/followUpController.js. */
export interface FollowUpCall {
  _id: string;
  at: string;
  response: string;
  details: string;
  nextFollowUpOn: string | null;
  by?: { _id: string; name?: string } | null;
}

export interface FollowUp {
  _id: string;
  parentName: string;
  parentPhone: string;
  details: string;
  /** Nepal days, YYYY-MM-DD. */
  entryOn: string;
  followUpOn: string | null;
  favourite: boolean;
  status: "open" | "closed";
  calls: FollowUpCall[];
  createdBy?: { _id: string; name?: string } | null;
  createdAt: string;
}

export type DueFollowUp = Pick<FollowUp, "_id" | "parentName" | "parentPhone" | "followUpOn" | "favourite">;
export type FollowUpFields = Pick<FollowUp, "parentName" | "parentPhone" | "details" | "entryOn" | "followUpOn">;

const BASE = "/api/admin/follow-ups";

export const followUpService = {
  list: () => handleRequest<FollowUp[]>(() => api.get(BASE)),
  /** Open notes whose follow-up day is today or has passed. */
  due: () => handleRequest<DueFollowUp[]>(() => api.get(`${BASE}/due`)),
  create: (fields: FollowUpFields) => handleRequest<FollowUp>(() => api.post(BASE, fields)),
  update: (id: string, fields: Partial<FollowUpFields & Pick<FollowUp, "favourite" | "status">>) =>
    handleRequest<FollowUp>(() => api.patch(`${BASE}/${id}`, fields)),
  remove: (id: string) => handleRequest<unknown>(() => api.delete(`${BASE}/${id}`)),
  addCall: (
    id: string,
    call: { at: string | null; response: string; details: string; nextFollowUpOn: string | null; close: boolean },
  ) => handleRequest<FollowUp>(() => api.post(`${BASE}/${id}/calls`, call)),
  removeCall: (id: string, callId: string) =>
    handleRequest<FollowUp>(() => api.delete(`${BASE}/${id}/calls/${callId}`)),
};
