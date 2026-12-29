import api from "@/lib/axios";
import { handleRequest } from "@/services/api";

export interface PushProblem {
  _id: string;
  label: string;
  title: string | null;
  at: string;
  /** Too many phones failed, or Firebase never took the message. */
  problem: boolean;
  /** Phones that failed out of those tried, uninstalled apps left out. */
  failed: number;
  tried: number;
  /** Most common Firebase error code. */
  reason: string | null;
  /** Set when Firebase never took the message. */
  error: string | null;
}

/** One phone a send failed on. */
export interface FailedDevice {
  user: { _id: string; name?: string; email?: string; phoneNumber?: string } | null;
  role: string | null;
  /** Null for sends before devices were recorded. */
  device: string | null;
  tokenEnd: string | null;
  /** When the phone last registered or sent its location. */
  deviceSeenAt: string | null;
  code: string;
  /** Firebase's own words. */
  message: string | null;
  removed: boolean;
}

export interface PushFailure extends PushProblem {
  body: string | null;
  target: string | null;
  sender: { _id: string; name?: string } | null;
  recipients: number;
  devices: number;
  delivered: number;
  removed: number;
  errorCodes: { code: string; count: number }[];
  /** The first 100 phones it failed on (none recorded for older sends); devices() has all. */
  failures: FailedDevice[];
  seenAt: string | null;
  seenBy: { _id: string; name?: string } | null;
}

export interface PushFailurePage {
  sends: PushFailure[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const pushFailureService = {
  list: (page: number, limit: number) =>
    handleRequest<PushFailurePage>(() => api.get("/api/admin/push-failures", { params: { page, limit } })),
  devices: (id: string) =>
    handleRequest<FailedDevice[]>(() => api.get(`/api/admin/push-failures/${id}`)),
  unseen: () =>
    handleRequest<{ unseen: number; latest: PushProblem | null }>(() => api.get("/api/admin/push-failures/unseen")),
  markSeen: (upTo: string) =>
    handleRequest<{ marked: number }>(() => api.post("/api/admin/push-failures/seen", { upTo })),
};
