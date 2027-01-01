import api from "@/lib/axios";
import type {
  OnlineClassLevel,
  OnlineTeachingStatus,
  TeacherStatus,
} from "@/lib/enums";
import { handleRequest } from "./api";
import type { TeacherLabels } from "./labelService";

/** A teacher's online teaching verification (needed for online tuitions). */
export interface OnlineTeaching {
  status: OnlineTeachingStatus;
  hasPenTablet?: boolean | null;
  demoVideoUrl?: string | null;
  classLevels?: OnlineClassLevel[];
  entrancePreparation?: string | null;
  otherClasses?: string | null;
  experience?: string | null;
  submittedAt?: string | null;
  reviewedAt?: string | null;
  rejectionReason?: string | null;
}

export interface TeacherProfile {
  _id: string;
  name?: string;
  phone?: string;
  address?: string;
  academicQualification?: string;
  experience?: string;
  about?: string;
  gender?: string;
  cv?: string;
  identification?: string[];
  status: TeacherStatus;
  rejectionReason?: string | null;
  rejectionRemarks?: string | null;
  rejectedAt?: string | null;
  /** Teacher's photo URL (JPEG/PNG), uploaded with the profile. */
  profilePicture?: string | null;
  onlineTeaching?: OnlineTeaching;
  /** Admins only (services/labelService.ts). */
  labels?: TeacherLabels | null;
  createdAt: string;
  user?: { _id: string; name: string; email: string; phoneNumber?: string; isVerified?: boolean };
}

/** What became of one tuition for a teacher (backend teacherHistoryController.js). */
export type TuitionOutcome =
  | "active"
  | "under_review"
  | "applying"
  | "refunded"
  | "left"
  | "cancelled"
  | "declined"
  | "dropped"
  | "deleted";

export interface TeacherTuition {
  _id: string;
  name?: string;
  parentName?: string | null;
  location?: string | null;
  salary?: string | null;
  duration?: string | null;
  tuitionType?: string | null;
  grade?: string[];
  subjects?: string[];
  requestStatus: string;
  type?: string | null;
  outcome: TuitionOutcome;
  wasBooked: boolean;
  bookings: number;
  startedAt?: string;
  bookedAt?: string | null;
  lastAt?: string;
  paid: number;
  events: { action: string; at: string; reason?: string | null }[];
}

export interface TeacherHistoryResponse {
  teacher: { _id: string; name?: string; email?: string; phoneNumber?: string | null; createdAt?: string } | null;
  profile: (Omit<TeacherProfile, "user" | "_id" | "createdAt"> & { _id: string; createdAt?: string }) | null;
  stats: {
    tuitions: number;
    successful: number;
    active: number;
    underReview: number;
    declined: number;
    refunded: number;
    left: number;
    cancelled: number;
    dropped: number;
    deleted: number;
    successRate: number | null;
    postPayments: number;
    postConverted: number;
    postPending: number;
    postRejected: number;
    postBlacklisted: number;
    paidUpFront: number;
    refundedAmount: number;
    postCollected: number;
    owed: number;
    totalPaid: number;
  };
  tuitions: TeacherTuition[];
  payments: {
    _id: string;
    kind: "prepaid" | "qr" | "unsold" | "refund";
    amount: number;
    at: string;
    medium?: string | null;
    tuitionRequest?: string | null;
    tuition?: string | null;
    location?: string | null;
    refundedAt?: string | null;
  }[];
}

export interface TeacherAccount {
  _id: string;
  name: string;
  email: string;
  phoneNumber?: string | null;
  isVerified?: boolean;
  createdAt: string;
}

export interface TeacherEditFields {
  name?: string;
  phone?: string;
  gender?: string;
  address?: string;
  academicQualification?: string;
  experience?: string;
  about?: string;
  cv?: File | null;
  /** Up to 2; replaces the documents on record. */
  identification?: File[];
  profilePicture?: File | null;
}

export const teacherService = {
  getRequests: (status?: TeacherStatus, search?: string) =>
    handleRequest<TeacherProfile[]>(() =>
      api.get("/api/admin/teacher-requests", {
        params: { ...(status ? { status } : {}), ...(search ? { search } : {}) },
      }),
    ),

  getAll: async (search?: string) => {
    const res = await api.get("/api/admin/teachers", { params: search ? { search } : {} });
    return {
      data: res.data.data as TeacherProfile[],
      /** Teachers who have submitted a profile. */
      registeredCount: (res.data.registeredCount ?? 0) as number,
      verifiedCount: (res.data.verifiedCount ?? 0) as number,
      /** Every teacher account, including those who haven't submitted a profile/CV. */
      accountCount: (res.data.accountCount ?? 0) as number,
      withoutProfileCount: (res.data.withoutProfileCount ?? 0) as number,
    };
  },

  /** Teacher accounts that haven't submitted a profile/CV yet, newest first. */
  getWithoutProfile: (search?: string) =>
    handleRequest<TeacherAccount[]>(() =>
      api.get("/api/admin/teachers/without-profile", { params: search ? { search } : {} }),
    ),

  /** Verifying ("verified") needs labels of all three kinds, sent here or already saved. */
  approve: (
    profileId: string,
    status: TeacherStatus,
    options: { rejectionReason?: string; rejectionRemarks?: string; labels?: TeacherLabels } = {},
  ) =>
    handleRequest<TeacherProfile>(() => api.post("/api/admin/teachers/approve", { profileId, status, ...options })),

  /** An admin's correction of a teacher's own details and documents. */
  edit: (profileId: string, fields: TeacherEditFields) => {
    const form = new FormData();
    const { identification, cv, profilePicture, ...text } = fields;
    for (const [key, value] of Object.entries(text)) if (value !== undefined) form.append(key, value);
    if (cv) form.append("cv", cv, cv.name);
    if (profilePicture) form.append("profilePicture", profilePicture, profilePicture.name);
    identification?.forEach((file) => form.append("identification", file, file.name));
    return handleRequest<TeacherProfile>(() =>
      api.patch(`/api/admin/teachers/${profileId}`, form, { headers: { "Content-Type": "multipart/form-data" } }),
    );
  },

  delete: (id: string) =>
    handleRequest<void>(() => api.delete(`/api/admin/teachers/${id}`)),

  /** A teacher's profile, past tuitions with what became of each, and payment totals. */
  history: (userId: string) =>
    handleRequest<TeacherHistoryResponse>(() => api.get(`/api/admin/teachers/${userId}/history`)),

  /** Teachers who submitted the online teaching form, those in review first. */
  getOnlineVerifications: async (status?: OnlineTeachingStatus, search?: string) => {
    const res = await api.get("/api/admin/online-verifications", {
      params: { ...(status ? { status } : {}), ...(search ? { search } : {}) },
    });
    return {
      data: res.data.data as TeacherProfile[],
      inReviewCount: (res.data.inReviewCount ?? 0) as number,
    };
  },

  /** Approve, or reject with a reason the teacher will see. */
  reviewOnlineVerification: (profileId: string, decision: "approve" | "reject", reason?: string) =>
    handleRequest<TeacherProfile>(() =>
      api.post(`/api/admin/online-verifications/${profileId}/review`, { decision, reason }),
    ),
};
