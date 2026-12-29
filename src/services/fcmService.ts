import api from "@/lib/axios";

export interface FcmBatchResult {
  successCount: number;
  failureCount: number;
  errors?: string[];
  removedStaleTokens?: number;
}

export interface FcmSummary {
  recipients: number;
  /** Recipients with no phone registered: they only get it in the app's inbox */
  withoutDevice: number;
  devices: number;
  delivered: number;
  failed: number;
  removed: number;
  errorCodes: { code: string; count: number }[];
}

export interface FcmResult {
  message: string;
  summary?: FcmSummary;
  results?: FcmBatchResult[];
}

export const fcmService = {
  send: async (payload: { title: string; body: string; role?: string; user_id?: string }) => {
    const res = await api.post("/api/fcm/send", payload);
    return res.data as FcmResult;
  },

  delete: async (id: string) => {
    const res = await api.delete(`/api/public/notifications/${id}`);
    return res.data;
  },
};
