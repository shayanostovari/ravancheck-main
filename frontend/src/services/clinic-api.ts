import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { clinicConfig } from "@/config/clinic";
import { normalizeClinicOverview } from "@/features/clinic/adapter";
import { djangoRequest, DjangoHttpError } from "@/lib/django-api";
import { createAccountQueries, djangoAccountApi } from "@/services/account-api";
import {
  createSupportQueries,
  djangoSupportApi,
  unconnectedSupportApi,
} from "@/services/support-api";
import type { AccountApi } from "@/types/account";
import type {
  ClinicApi,
  ClinicAssignmentQuery,
  ClinicPatientQuery,
  ClinicPsychologistQuery,
  ClinicResultQuery,
  ClinicPsychologistSummary,
  ClinicPsychologistDetail,
  ClinicPatientRecord,
  ClinicAssessmentAssignment,
  ClinicAssessmentResult,
  ClinicCapabilities,
} from "@/types/clinic";
import type { SupportApi } from "@/types/support";
import { WorkspaceApiError } from "@/types/workspace";
import { z } from "zod";

const notConnected = () =>
  Promise.reject(
    new WorkspaceApiError(
      "unavailable",
      "سرویس مدیریت کلینیک هنوز متصل نشده است. اطلاعات کلینیک پس از اتصال سرویس روانچک و تأیید دسترسی نمایش داده می‌شود.",
    ),
  );
// Production fails closed until the owner wires the Django contract. It never loads fixtures
// and never reuses the psychologist provider for clinic-wide data.
export const unconnectedClinicApi: ClinicApi = {
  getOverview: notConnected,
  listPsychologists: notConnected,
  getPsychologist: notConnected,
  listPatients: notConnected,
  getPatient: notConnected,
  listDocuments: notConnected,
  listAssignments: notConnected,
  listResults: notConnected,
  getReport: notConnected,
  listAnswers: notConnected,
  getComparison: notConnected,
  downloadPdf: notConnected,
};
const personRef = z.object({ id: z.string(), name: z.string() });
const activityItem = z.object({
  id: z.string(),
  type: z.enum(["patientRegistered", "assignmentCreated", "assessmentCompleted", "reportReady"]),
  psychologistId: z.string(),
  psychologistName: z.string(),
  assessmentName: z.string().nullable(),
  occurredAt: z.string(),
  target: z
    .object({ kind: z.enum(["result", "patient", "psychologist"]), id: z.string() })
    .nullable()
    .optional(),
});
const psychologistSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  initials: z.string(),
  photo: z.null(),
  licenseNumber: z.string().nullable(),
  membership: z.object({
    status: z.enum(["active", "inactive", "pending"]),
    statusLabel: z.string().nullable(),
    roleLabel: z.string().nullable(),
    joinedAt: z.string().nullable(),
    endedAt: z.string().nullable(),
  }),
  patientCount: z.number().nullable(),
  assignedCount: z.number().nullable(),
  completedCount: z.number().nullable(),
  lastActivityAt: z.string().nullable(),
});
const clinicPatientSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  initials: z.string(),
  code: z.string(),
  psychologist: personRef,
  registeredAt: z.string(),
  assessmentCount: z.number().nullable(),
  completedCount: z.number().nullable(),
  lastActivityAt: z.string().nullable(),
  mobile: z.string().nullable(),
  details: z.array(z.object({ label: z.string(), value: z.string() })),
  capabilities: z.object({ canViewDocuments: z.boolean(), canCompareResults: z.boolean() }),
});
const clinicAssignmentSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  patientName: z.string(),
  patientInitials: z.string(),
  psychologist: personRef,
  assessmentId: z.string(),
  assessmentName: z.string(),
  assessmentCode: z.string(),
  assignedAt: z.string(),
  expiresAt: z.string(),
  completedAt: z.string().nullable(),
  status: z.enum(["pending", "completed", "expired", "revoked"]),
  analysisStatus: z.enum(["ready", "processing", "unavailable"]),
  resultId: z.string().nullable(),
  capabilities: z.object({ canViewPatient: z.boolean(), canViewReport: z.boolean() }),
});
const resultSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  patientName: z.string(),
  patientInitials: z.string(),
  patientCode: z.string(),
  assessmentId: z.string(),
  assessmentName: z.string(),
  assessmentCode: z.string(),
  completedAt: z.string(),
  analysisStatus: z.enum(["ready", "processing", "unavailable", "failed"]),
  resultTypeLabel: z.string().nullable(),
  capabilities: z.object({
    canViewReport: z.boolean(),
    canViewPatient: z.boolean(),
    canDownloadPdf: z.boolean(),
  }),
  restrictionReason: z.string().nullable(),
  psychologist: personRef,
});
async function clinicRequest<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  try {
    return schema.parse(await djangoRequest(path));
  } catch (error) {
    const kind =
      error instanceof DjangoHttpError && error.status === 403
        ? "denied"
        : error instanceof DjangoHttpError && error.status === 404
          ? "notFound"
          : error instanceof DjangoHttpError && error.status === 400
            ? "validation"
            : "unavailable";
    throw new WorkspaceApiError(
      kind,
      kind === "denied" ? "دسترسی به اطلاعات کلینیک مجاز نیست." : "دریافت اطلاعات کلینیک ممکن نشد.",
    );
  }
}
const paged = <T extends z.ZodTypeAny>(item: T) =>
  z.object({ items: z.array(item), total: z.number(), page: z.number(), pageSize: z.number() });
const clinicListFilters = z.object({
  psychologists: z.array(personRef),
  assessments: z.array(personRef),
  patients: z.array(personRef),
});
const djangoClinicApi: ClinicApi = {
  ...unconnectedClinicApi,
  getOverview: async () => djangoRequest("/api/v1/clinic/overview/"),
  listPsychologists: async (query: ClinicPsychologistQuery) => {
    const params = new URLSearchParams({
      search: query.search,
      status: query.status,
      page: String(query.page),
    });
    return clinicRequest(
      `/api/v1/clinic/psychologists/?${params}`,
      paged(psychologistSchema).extend({
        statuses: z.array(z.enum(["active", "inactive", "pending"])),
      }),
    );
  },
  getPsychologist: (id) =>
    clinicRequest(
      `/api/v1/clinic/psychologists/${encodeURIComponent(id)}/`,
      psychologistSchema.extend({ recentActivity: z.array(activityItem) }),
    ),
  listPatients: async (query: ClinicPatientQuery) => {
    const params = new URLSearchParams({
      search: query.search,
      psychologist: query.psychologist,
      from: query.from,
      to: query.to,
      sort: query.sort,
      page: String(query.page),
    });
    return clinicRequest(
      `/api/v1/clinic/patients/?${params}`,
      paged(clinicPatientSchema).extend({
        filters: z.object({ psychologists: z.array(personRef) }),
      }),
    );
  },
  getPatient: (id) =>
    clinicRequest(`/api/v1/clinic/patients/${encodeURIComponent(id)}/`, clinicPatientSchema),
  listDocuments: async () => {
    throw new WorkspaceApiError("denied", "دسترسی مدیر کلینیک به اسناد پرونده فعال نیست.");
  },
  listAssignments: async (query: ClinicAssignmentQuery) => {
    const params = new URLSearchParams({
      search: query.search,
      psychologist: query.psychologist,
      assessment: query.assessment,
      patient: query.patient,
      status: query.status,
      from: query.from,
      to: query.to,
      sort: query.sort,
      page: String(query.page),
    });
    return clinicRequest(
      `/api/v1/clinic/assignments/?${params}`,
      paged(clinicAssignmentSchema).extend({
        summary: z.object({
          total: z.number().nullable(),
          pending: z.number().nullable(),
          completed: z.number().nullable(),
          expired: z.number().nullable(),
        }),
        filters: clinicListFilters,
      }),
    );
  },
  listResults: async (query: ClinicResultQuery) => {
    const params = new URLSearchParams({
      search: query.search,
      psychologist: query.psychologist,
      assessment: query.assessment,
      patient: query.patient,
      status: query.status,
      from: query.from,
      to: query.to,
      sort: query.sort,
      page: String(query.page),
    });
    return clinicRequest(
      `/api/v1/clinic/results/?${params}`,
      paged(resultSchema).extend({
        summary: z.object({
          completed: z.number().nullable(),
          ready: z.number().nullable(),
          processing: z.number().nullable(),
          failed: z.number().nullable(),
        }),
        filters: clinicListFilters,
      }),
    );
  },
};
export async function clinicApi(preview = clinicConfig.preview): Promise<ClinicApi> {
  if (!import.meta.env.DEV || !preview) return djangoClinicApi;
  const { previewClinicApi } = await import("@/mocks/clinic");
  return previewClinicApi;
}
/** The manager's own account; never another member's settings. */
export async function clinicAccountApi(preview = clinicConfig.preview): Promise<AccountApi> {
  if (!import.meta.env.DEV || !preview) return djangoAccountApi;
  const { previewClinicAccountApi } = await import("@/mocks/clinic-account");
  return previewClinicAccountApi;
}
/** The manager's own tickets; psychologists' private tickets are not exposed here. */
export async function clinicSupportApi(preview = clinicConfig.preview): Promise<SupportApi> {
  if (!import.meta.env.DEV || !preview) return djangoSupportApi;
  const { previewClinicSupportApi } = await import("@/mocks/clinic-account");
  return previewClinicSupportApi;
}

/** Every clinic query lives under this prefix so the whole scope can be cleared at once. */
export const CLINIC_QUERY_ROOT = ["clinic"] as const;
// Private data stays in memory only, with short retention.
const base = { retry: false, gcTime: 2 * 60_000 } as const;
export const clinicQueries = {
  overview: () =>
    queryOptions({
      queryKey: ["clinic", "overview"],
      queryFn: async () => normalizeClinicOverview(await (await clinicApi()).getOverview()),
      retry: false,
      staleTime: 60_000,
      gcTime: 0,
    }),
  psychologists: (q: ClinicPsychologistQuery) =>
    queryOptions({
      ...base,
      queryKey: ["clinic", "psychologists", q],
      queryFn: async () => (await clinicApi()).listPsychologists(q),
      placeholderData: keepPreviousData,
    }),
  psychologist: (id: string) =>
    queryOptions({
      ...base,
      queryKey: ["clinic", "psychologist", id],
      queryFn: async () => (await clinicApi()).getPsychologist(id),
    }),
  patients: (q: ClinicPatientQuery) =>
    queryOptions({
      ...base,
      queryKey: ["clinic", "patients", q],
      queryFn: async () => (await clinicApi()).listPatients(q),
      placeholderData: keepPreviousData,
    }),
  patient: (id: string) =>
    queryOptions({
      ...base,
      queryKey: ["clinic", "patient", id],
      queryFn: async () => (await clinicApi()).getPatient(id),
    }),
  documents: (patientId: string) =>
    queryOptions({
      ...base,
      queryKey: ["clinic", "documents", patientId],
      queryFn: async () => (await clinicApi()).listDocuments(patientId),
    }),
  assignments: (q: ClinicAssignmentQuery) =>
    queryOptions({
      ...base,
      queryKey: ["clinic", "assignments", q],
      queryFn: async () => (await clinicApi()).listAssignments(q),
      placeholderData: keepPreviousData,
    }),
  results: (q: ClinicResultQuery) =>
    queryOptions({
      ...base,
      queryKey: ["clinic", "results", "list", q],
      queryFn: async () => (await clinicApi()).listResults(q),
      placeholderData: keepPreviousData,
    }),
};
export const clinicAccountQueries = createAccountQueries(["clinic", "account"], () =>
  clinicAccountApi(),
);
export const clinicSupportQueries = createSupportQueries(["clinic", "support"], () =>
  clinicSupportApi(),
);
