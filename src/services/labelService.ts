import { isAxiosError } from "axios";
import api from "@/lib/axios";
import { handleRequest } from "./api";
import type { TeacherProfile } from "./teacherService";

/**
 * Labels admins put on teachers to find the right one fast. Three kinds:
 * gender (one), quality (several) and location (several). A teacher needs at
 * least one of each before they can be verified. The apps never get them.
 * Backend: src/controllers/labelController.js.
 */
export interface TeacherLabels {
  gender: string | null;
  quality: string[];
  /** Location label ids. */
  locations: string[];
}

export interface FixedLabel {
  value: string;
  label: string;
  /** Teachers who have it. */
  count: number;
}

export interface LocationLabel {
  _id: string;
  name: string;
  count: number;
}

export interface LabelLists {
  gender: FixedLabel[];
  quality: FixedLabel[];
  locations: LocationLabel[];
}

export interface TeacherLabelFilter {
  gender?: string;
  /** Teachers with ALL of these. */
  quality?: string[];
  /** Teachers with ANY of these. */
  locations?: string[];
  status?: string;
  /** Teachers still missing at least one kind of label. */
  unlabelled?: boolean;
}

export const emptyLabels = (gender?: string | null): TeacherLabels => ({
  gender: gender || null,
  quality: [],
  locations: [],
});

/** The kinds still missing: [] when a teacher can be verified. */
export const missingLabels = (labels?: Partial<TeacherLabels> | null) =>
  [
    !labels?.gender && "gender",
    !labels?.quality?.length && "quality",
    !labels?.locations?.length && "location",
  ].filter(Boolean) as string[];

/** How many teachers must be moved before this label can go, or null. */
export function transferNeeded(err: unknown): number | null {
  if (!isAxiosError(err) || err.response?.status !== 409) return null;
  const body = err.response.data as { code?: string; data?: { count?: number } } | undefined;
  return body?.code === "TRANSFER_REQUIRED" ? (body.data?.count ?? 0) : null;
}

const BASE = "/api/admin/labels";

export const labelService = {
  list: () => handleRequest<LabelLists>(() => api.get(BASE)),

  findTeachers: (filter: TeacherLabelFilter) =>
    handleRequest<TeacherProfile[]>(() =>
      api.get(`${BASE}/teachers`, {
        params: {
          ...(filter.gender ? { gender: filter.gender } : {}),
          ...(filter.quality?.length ? { quality: filter.quality.join(",") } : {}),
          ...(filter.locations?.length ? { locations: filter.locations.join(",") } : {}),
          ...(filter.status ? { status: filter.status } : {}),
          ...(filter.unlabelled ? { unlabelled: 1 } : {}),
        },
      }),
    ),

  setForTeacher: (profileId: string, labels: TeacherLabels) =>
    handleRequest<{ _id: string; labels: TeacherLabels }>(() =>
      api.put(`/api/admin/teachers/${profileId}/labels`, labels),
    ),

  addLocations: (names: string[]) =>
    handleRequest<unknown>(() => api.post(`${BASE}/locations`, { names })),

  renameLocation: (id: string, name: string) =>
    handleRequest<unknown>(() => api.patch(`${BASE}/locations/${id}`, { name })),

  deleteLocation: (id: string, transferTo?: string) =>
    handleRequest<unknown>(() =>
      api.delete(`${BASE}/locations/${id}`, { data: transferTo ? { transferTo } : {} }),
    ),

  combineLocations: (ids: string[], into: string) =>
    handleRequest<unknown>(() => api.post(`${BASE}/locations/combine`, { ids, into })),

  transferTeachers: (from: string, to: string, profileIds?: string[]) =>
    handleRequest<{ moved: number }>(() =>
      api.post(`${BASE}/locations/transfer`, { from, to, ...(profileIds ? { profileIds } : {}) }),
    ),
};
