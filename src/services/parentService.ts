import api from "@/lib/axios";
import type {
  Board,
  CouponType,
  Duration,
  FulfillmentType,
  LockAction,
  PostPaymentSource,
  PostPaymentStatus,
  RequestStatus,
  TeacherGender,
  TeacherStatus,
  TuitionType,
} from "@/lib/enums";
import { handleRequest } from "./api";

// A user the backend sends either populated or as a bare id.
export type UserRef =
  | string
  | { _id: string; name?: string; email?: string }
  | null;

/** The populated user behind a UserRef, or undefined when it is only an id. */
export const populatedUser = (ref?: UserRef) =>
  ref && typeof ref === "object" ? ref : undefined;

export interface StoredFile {
  url: string;
  originalName?: string | null;
  mimeType?: string | null;
  size?: number;
}

/** A teacher an admin entered by hand on a post payment: not registered in the app. */
export interface ExternalTeacher {
  name: string;
  phone?: string | null;
  address?: string | null;
  cv?: StoredFile | null;
  identification?: StoredFile[];
}

export interface ParentProfile {
  _id: string;
  /** Vacancy number, shown as "#AHT-12" (lib/vacancy.ts) */
  vacancyNo?: number | null;
  name?: string;
  phone?: string;
  address?: string;
  location?: string;
  duration?: Duration;
  tuitionType?: TuitionType;
  daysPerWeek?: string;
  numberOfDays?: number | null;
  teacherGender?: TeacherGender;
  numberOfStudents?: string;
  salary?: string;
  status: RequestStatus;
  // Per-student arrays, aligned by index. subjects[i] is ONE comma-joined
  // string for student i; level and medium may hold free text.
  subjects?: string[];
  board?: (Board | "")[];
  specificBoard?: string[];
  level?: string[];
  grade?: string[];
  medium?: string[];
  timeSlots?: { start: string; end: string }[];
  requirements?: string;
  /** The admin's own note (requests entered in the panel); admins only, never sent to the apps. */
  adminNote?: string;
  latitude?: number;
  longitude?: number;
  lockHistory?: {
    teacher?: { _id: string; name: string; email: string; phoneNumber?: string };
    teacherProfile?: {
      name?: string;
      address?: string;
      phone?: string;
      gender?: string;
      academicQualification?: string;
      experience?: string;
      about?: string;
      cv?: string;
      identification?: string[];
    };
    action: LockAction;
    at: string;
    expiresAt?: string | null;
    reason?: string | null;
  }[];
  createdAt?: string;
  user?: { name: string; email: string };
  parent?: { _id: string; name: string; email: string; phoneNumber?: string };
  assignedTeacher?: { _id: string; name: string; email: string; phoneNumber?: string };
  /** The teacher holding the request: applying (ongoing), or paid and awaiting review (under_review). */
  lockedBy?: { _id: string; name: string; email: string; phoneNumber?: string };
  /** The fee that applies now: this request's own, or the standard for its duration. */
  platformFeePercent?: number;
  /** The teacher's commission set for this request by an admin; null = the standard one. */
  commissionPercent?: number | null;
  /** The standard fee for the request's duration. */
  standardFeePercent?: number;
  /** When it was fulfilled (payment accepted, post-pay recorded or marked unsold). */
  fulfilledAt?: string | null;
  /** How a fulfilled request was paid for; null/missing on older ones (prepaid). */
  fulfillmentType?: FulfillmentType | null;
  /** A QR payment an admin recorded (fulfillmentType "qr"); the amount is in paymentSlip. */
  qrPayment?: {
    proof?: { url: string; originalName?: string | null; mimeType?: string | null; size?: number } | null;
    note?: string | null;
    recordedBy?: { _id: string; name?: string } | string | null;
    recordedAt?: string | null;
  } | null;
  /** Marked fulfilled outside the app with no teacher booked (fulfillmentType "unsold"). */
  manualFulfillment?: {
    reason: string;
    revenueCollected: boolean;
    amount: number;
    by?: { _id: string; name?: string } | string | null;
    at?: string;
  } | null;
  /** Money this request has brought in (pre/QR/unsold payments + post-payment money − refunds). */
  revenue?: { income: number; refunded: number; postpaid: number; net: number };
  /** Id of the post payment holding the request (post-paid only). */
  postPayment?: string | null;
  /** Summary of that post payment, attached by the admin request list. */
  postPaymentInfo?: {
    _id: string;
    status: PostPaymentStatus;
    source: PostPaymentSource;
    commissionPercent: number;
    commissionAmount: number;
    partialPaidAmount: number;
    returnDays: number;
    recordedAt: string;
    dueDate: string;
    collected: number;
    pending: number;
    badDebt: number;
    daysLeft: number | null;
    /** The teacher, when they have no account in the app. */
    externalTeacher?: ExternalTeacher | null;
  } | null;
  payment?: {
    grossAmount: number;
    total: number;
    payable: number;
    percentage: number;
    couponCode?: string | null;
    couponType?: CouponType | null;
    couponValue?: number;
  };
  paymentSlip?: {
    paymentAmount: number;
    medium: string;
    paymentRef: string;
    paidAt?: string;
  };
  refund?: {
    reason?: string;
    reasons?: string;
    phoneNumber?: string;
    qrImage?: string;
    refundedBy?: UserRef;
    refundedAt?: string;
    requestedBy?: UserRef;
    requestedAt?: string;
  };
  teacherProfile?: {
    name: string;
    address: string;
    phone?: string;
    gender?: string;
    academicQualification?: string;
    experience?: string;
    about?: string;
    cv?: string;
    identification?: string[];
    status?: TeacherStatus;
  };
}

export interface NotificationDispatch {
  _id: string;
  type?: string | null;
  label: string;
  title?: string | null;
  body?: string | null;
  target?: string | null;
  at: string;
  sender?: { _id: string; name?: string } | null;
  recipients: number;
  recipientsWithDevice: number;
  recipientsWithoutDevice: number;
  inbox: number;
  devices: number;
  delivered: number;
  failed: number;
  removed: number;
  errorCodes: { code: string; count: number }[];
  error?: string | null;
}

export interface RequestNotificationLogs {
  request: { _id: string; name?: string; location?: string; status: RequestStatus; createdAt?: string };
  /** When delivery tracking started; sends before this weren't recorded. */
  trackingSince: string | null;
  audience: { teachers: number; verifiedTeachers: number; teachersWithDevice: number };
  totals: {
    sends: number;
    recipients: number;
    devices: number;
    delivered: number;
    failed: number;
    removed: number;
    deliveryRate: number | null;
  };
  dispatches: NotificationDispatch[];
  inbox: {
    sent: number;
    read: number;
    unread: number;
    readRate: number | null;
    byTitle: {
      title: string;
      audience: string;
      sent: number;
      read: number;
      unread: number;
      readRate: number | null;
      lastReadAt?: string | null;
      firstAt?: string;
    }[];
  };
  engagement: {
    teachersInteracted: number;
    opened: number;
    paid: number;
    expired: number;
    released: number;
    teachers: {
      teacher: { _id: string; name?: string; email?: string; phoneNumber?: string };
      actions: Partial<Record<LockAction, number>>;
      lastAt: string;
    }[];
  };
  failedDevices: {
    at: string;
    notification?: string | null;
    user: { _id: string; name?: string; email?: string; phoneNumber?: string; role?: string } | null;
    role?: string | null;
    code: string;
    removed: boolean;
  }[];
}

/** "Notify all teachers" for one request: every teacher, in batches a fixed interval apart. */
export interface TeacherBroadcast {
  _id: string;
  tuitionRequest: string;
  status: "running" | "completed" | "stopped";
  /** admin, request_deleted, or request_<status> (e.g. request_fulfilled) when it stopped by itself. */
  stopReason?: string | null;
  sender?: UserRef;
  stoppedBy?: UserRef;
  title: string;
  message: string;
  total: number;
  sent: number;
  batchSize: number;
  intervalMs: number;
  batchesSent: number;
  totalBatches: number;
  inbox: number;
  devices: number;
  delivered: number;
  failed: number;
  startedAt: string;
  nextBatchAt: string | null;
  finishedAt: string | null;
  estimatedFinishAt: string | null;
}

/** How a new send would be split right now. */
export interface TeacherBroadcastPlan {
  total: number;
  batchSize: number;
  batches: number;
  intervalMs: number;
  durationMs: number;
}

export interface TeacherBroadcastInfo {
  /** The request's latest send, or null if it was never sent. */
  current: TeacherBroadcast | null;
  plan: TeacherBroadcastPlan;
}

export interface QrPayFields {
  teacherId: string;
  amount: number | string;
  /** ISO timestamp; defaults to now on the server. */
  paidAt?: string | null;
  paymentRef?: string;
  note?: string;
  proof?: File | null;
}

export interface ParentAccount {
  _id: string;
  name: string;
  email: string;
  phoneNumber?: string;
}

export interface CreateParentRequestPayload {
  /** Registered parent to link the request to; omit for walk-in / phone requests. */
  parentId?: string;
  name: string;
  phone: string;
  location: string;
  latitude?: number | null;
  longitude?: number | null;
  duration: Duration;
  tuitionType: TuitionType;
  daysPerWeek: string;
  numberOfDays?: number | null;
  teacherGender: TeacherGender;
  numberOfStudents: string;
  board: (Board | "")[];
  specificBoard: string[];
  level: string[];
  grade: string[];
  subjects: string[];
  medium: string[];
  timeSlots: { start: string; end: string }[];
  salary: string;
  requirements?: string;
  /** Optional; only admins ever see it. */
  adminNote?: string;
}

export const parentService = {
  getRequests: () =>
    handleRequest<ParentProfile[]>(() => api.get("/api/admin/parent-requests")),

  create: (data: CreateParentRequestPayload) =>
    handleRequest<ParentProfile>(() => api.post("/api/admin/parent-requests", data)),

  getAccounts: () =>
    handleRequest<ParentAccount[]>(() => api.get("/api/admin/parents")),

  getRequestDetail: (id: string) =>
    handleRequest<ParentProfile>(() => api.get(`/api/admin/parent-requests/${id}`)),

  getAll: () =>
    handleRequest<ParentProfile[]>(() => api.get("/api/admin/parents")),

  approve: (profileId: string) =>
    handleRequest<ParentProfile>(() => api.post("/api/admin/parent-requests/approve", { profileId })),

  /** Accept a teacher's paid booking (status under_review): the teacher gets the parent's contact. */
  approveBooking: (id: string) =>
    handleRequest<ParentProfile>(() => api.post(`/api/admin/parent-requests/${id}/approve-booking`)),

  /** Decline a teacher's paid booking: the request goes back to vacant. `note` is internal only. */
  declineBooking: (id: string, note?: string) =>
    handleRequest<ParentProfile>(() => api.post(`/api/admin/parent-requests/${id}/decline-booking`, { note })),

  refund: (id: string, reason: string) =>
    handleRequest<ParentProfile>(() => api.post(`/api/requests/${id}/refund`, { reason })),

  approveRefund: (id: string, resolution: "vacant" | "delete", reason: string) =>
    handleRequest<ParentProfile & { deleted?: boolean }>(() => api.post(`/api/admin/parent-requests/${id}/approve-refund`, { resolution, reason })),

  rejectRefund: (id: string, reason: string, resolution: "keep" | "vacant" | "delete" = "keep") =>
    handleRequest<ParentProfile & { deleted?: boolean }>(() => api.post(`/api/admin/parent-requests/${id}/reject-refund`, { reason, resolution })),

  /** Only the fields a parent could enter; status, payment and refund have their own endpoints. */
  update: (
    id: string,
    data: Partial<Omit<CreateParentRequestPayload, "parentId">> & {
      /** The teacher's commission for this request; null = the standard one. */
      commissionPercent?: number | null;
    },
  ) =>
    handleRequest<ParentProfile>(() => api.put(`/api/parent/parent-request/${id}`, data)),

  delete: (id: string) =>
    handleRequest<void>(() => api.delete(`/api/admin/parent-requests/${id}`)),

  /** The teacher paid by QR outside the app: the request becomes fulfilled (multipart, optional screenshot). */
  qrPay: (id: string, fields: QrPayFields, onProgress?: (percent: number) => void) => {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) {
      if (value === undefined || value === null || value === "") continue;
      if (value instanceof File) form.append(key, value, value.name);
      else form.append(key, String(value));
    }
    return handleRequest<ParentProfile>(() =>
      api.post(`/api/admin/parent-requests/${id}/qr-pay`, form, {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: onProgress
          ? (e) => {
              if (e.total) onProgress(Math.round((e.loaded / e.total) * 100));
            }
          : undefined,
      }),
    );
  },

  /** Fulfilled → vacant again; teachers are notified like a new request. */
  vacate: (id: string, reason?: string) =>
    handleRequest<ParentProfile>(() => api.post(`/api/admin/parent-requests/${id}/vacate`, { reason })),

  /** Vacant → closed as "unsold": the deal could not be made and no revenue was collected. */
  markUnsold: (id: string, body: { reason: string }) =>
    handleRequest<ParentProfile>(() =>
      api.post(`/api/admin/parent-requests/${id}/mark-fulfilled`, { ...body, revenueCollected: false }),
    ),

  /** Devices reached, failures, reads and teacher interactions for one request's notifications. */
  notificationLogs: (id: string) =>
    handleRequest<RequestNotificationLogs>(() => api.get(`/api/admin/parent-requests/${id}/notification-logs`)),

  /** The request's latest "Notify all teachers" send and how a new one would be split. */
  teacherBroadcast: (id: string) =>
    handleRequest<TeacherBroadcastInfo>(() => api.get(`/api/admin/parent-requests/${id}/teacher-broadcast`)),

  /** Sends a vacant request to every teacher, in batches. */
  notifyAllTeachers: (id: string) =>
    handleRequest<{ broadcast: TeacherBroadcast; canApply: number; withDevice: number }>(() =>
      api.post(`/api/admin/parent-requests/${id}/teacher-broadcast`),
    ),

  /** Stops the running send; teachers already sent to keep their notification. */
  stopTeacherBroadcast: (id: string) =>
    handleRequest<{ broadcast: TeacherBroadcast }>(() => api.post(`/api/admin/parent-requests/${id}/teacher-broadcast/stop`)),
};
