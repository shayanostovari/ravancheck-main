import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { dashboardConfig } from "@/config/dashboard";
import { djangoRequest, DjangoHttpError } from "@/lib/django-api";
import {
  WorkspaceApiError,
  patientSchema,
  assignmentSchema,
  assignmentSummarySchema,
  type AssessmentDetail,
  type AssessmentSummary,
  type Category,
  type AssessmentQuery,
  type AssignmentQuery,
  type Assignment,
  type PatientQuery,
  type WorkspaceApi,
} from "@/types/workspace";
import { z } from "zod";
import { mediaAssetSchema } from "@/types/content";
import { safeMedia } from "@/features/content/adapter";

const notConnected = () =>
  Promise.reject(
    new WorkspaceApiError(
      "unavailable",
      "سرویس روانچک هنوز متصل نشده است. پس از اتصال، اطلاعات حساب شما نمایش داده می‌شود.",
    ),
  );
// Production fails closed until the owner wires the Django contract; it never loads fixtures.
export const unconnectedWorkspaceApi: WorkspaceApi = {
  listCategories: notConnected,
  listAssessments: notConnected,
  getAssessment: notConnected,
  listPatients: notConnected,
  getPatient: notConnected,
  getPatientFields: notConnected,
  createPatient: notConnected,
  updatePatient: notConnected,
  listAssignments: notConnected,
  createAssignment: notConnected,
  listDocuments: notConnected,
  uploadDocument: notConnected,
};
const patientPageSchema = z.object({ items: z.array(patientSchema), total: z.number(), page: z.number(), pageSize: z.number() });
const catalogSchema = z.object({
  categories: z.array(z.object({ id: z.string(), name: z.string() })),
  assessments: z.array(z.object({
    id: z.string(), code: z.string(), title: z.string(), englishTitle: z.string().nullable(),
    categoryId: z.string(), categoryName: z.string(), description: z.string(), details: z.string(), questionCount: z.number().nullable(),
    durationMinutes: z.number().nullable(), targetPopulation: z.string().nullable(), available: z.boolean(),
    featured: z.boolean(), image: mediaAssetSchema.nullish(),
    instructions: z.string().nullable(), application: z.string().nullable(), references: z.array(z.string()), limitations: z.array(z.string()),
  })),
});
const documentItem = z.object({ id: z.string(), name: z.string(), typeLabel: z.string(), sizeBytes: z.number().nullable(), uploadedAt: z.string(), canView: z.boolean(), canDownload: z.boolean() });
const documentList = z.object({ policy: z.object({ accept: z.string(), acceptLabel: z.string(), maxSizeBytes: z.number().nullable() }), items: z.array(documentItem) });
const assignmentPage = z.object({ items: z.array(assignmentSchema), total: z.number(), page: z.number(), pageSize: z.number(), summary: assignmentSummarySchema });
async function workspaceRequest<T>(path: string, init: RequestInit | undefined, schema: z.ZodType<T>): Promise<T> {
  try {
    return schema.parse(await djangoRequest(path, init));
  } catch (error) {
    if (error instanceof DjangoHttpError) {
      const kind = error.status === 403 ? "denied" : error.status === 404 ? "notFound" : error.status === 409 ? "duplicate" : error.status === 400 ? "validation" : "unavailable";
      throw new WorkspaceApiError(kind, kind === "denied" ? "دسترسی به این پرونده مجاز نیست." : kind === "notFound" ? "پرونده پیدا نشد." : "دریافت اطلاعات پرونده ممکن نشد.");
    }
    if (error instanceof z.ZodError) throw new WorkspaceApiError("unavailable", "ساختار اطلاعات پرونده معتبر نیست.");
    throw new WorkspaceApiError("unavailable", "ارتباط با سرویس پرونده برقرار نشد.");
  }
}
async function getCatalog() {
  return workspaceRequest("/api/v1/public/content/", undefined, catalogSchema);
}
function assessmentSummary(row: z.infer<typeof catalogSchema>["assessments"][number]): AssessmentSummary {
  return {
    id: row.id, code: row.code, title: row.title, englishTitle: row.englishTitle,
    categoryId: row.categoryId, categoryName: row.categoryName, description: row.description,
    questionCount: row.questionCount, durationMinutes: row.durationMinutes, targetPopulation: row.targetPopulation,
    featured: row.featured, imageUrl: safeMedia(row.image)?.url ?? null, availability: row.available ? "available" : "unavailable",
  };
}
export const djangoWorkspaceApi: WorkspaceApi = {
  listCategories: async (): Promise<Category[]> => (await getCatalog()).categories,
  listAssessments: async (q) => {
    const catalog = await getCatalog();
    const needle = q.search.trim().toLocaleLowerCase();
    const filtered = catalog.assessments.filter((item) =>
      (!q.category || q.category === "all" || item.categoryId === q.category) &&
      (!needle || `${item.title} ${item.englishTitle ?? ""} ${item.code}`.toLocaleLowerCase().includes(needle)),
    );
    filtered.sort((a, b) => q.sort === "questions"
      ? (b.questionCount ?? -1) - (a.questionCount ?? -1) || a.title.localeCompare(b.title, "fa")
      : q.sort === "duration"
        ? (a.durationMinutes ?? Number.MAX_SAFE_INTEGER) - (b.durationMinutes ?? Number.MAX_SAFE_INTEGER) || a.title.localeCompare(b.title, "fa")
        : a.title.localeCompare(b.title, "fa"));
    const pageSize = 20;
    return { items: filtered.slice((q.page - 1) * pageSize, q.page * pageSize).map(assessmentSummary), total: filtered.length, page: q.page, pageSize };
  },
  getAssessment: async (id): Promise<AssessmentDetail> => {
    const item = (await getCatalog()).assessments.find((row) => row.id === id);
    if (!item) throw new WorkspaceApiError("notFound", "آزمون منتشرشده پیدا نشد.");
    return { ...assessmentSummary(item), details: item.details, application: item.application, instructions: item.instructions, references: item.references, limitations: item.limitations };
  },
  listPatients: (q) => {
    const params = new URLSearchParams({ page: String(q.page), sort: q.sort });
    if (q.search) params.set("search", q.search);
    return workspaceRequest(`/api/v1/patients/?${params}`, undefined, patientPageSchema);
  },
  getPatient: (id) => workspaceRequest(`/api/v1/patients/${encodeURIComponent(id)}/`, undefined, patientSchema),
  createPatient: (input) => workspaceRequest("/api/v1/patients/create/", { method: "POST", body: JSON.stringify(input) }, patientSchema),
  updatePatient: (id, input) => workspaceRequest(`/api/v1/patients/${encodeURIComponent(id)}/update/`, { method: "PATCH", body: JSON.stringify(input) }, patientSchema),
  listDocuments: (patientId) => workspaceRequest(`/api/v1/patients/${encodeURIComponent(patientId)}/documents/`, undefined, documentList),
  uploadDocument: async (patientId, file, onProgress) => {
    const form = new FormData();
    form.set("file", file);
    onProgress(0);
    const result = await workspaceRequest(`/api/v1/patients/${encodeURIComponent(patientId)}/documents/upload/`, { method: "POST", body: form }, documentItem);
    onProgress(100);
    return result;
  },
  listAssignments: async (q) => {
    const params = new URLSearchParams({ page: String(q.page), status: q.status, sort: q.sort });
    for (const [key, value] of [["search", q.search], ["assessment", q.assessment], ["from", q.from], ["to", q.to], ["patientId", q.patientId ?? ""]] as const) if (value) params.set(key, value);
    return workspaceRequest(`/api/v1/assignments/?${params}`, undefined, assignmentPage);
  },
  createAssignment: async (input): Promise<Assignment> => workspaceRequest(
    "/api/v1/assignments/create/", { method: "POST", body: JSON.stringify(input) }, assignmentSchema,
  ),
  getPatientFields: async () => [],
};
export async function workspaceApi(preview = dashboardConfig.preview): Promise<WorkspaceApi> {
  if (!import.meta.env.DEV || !preview) return djangoWorkspaceApi;
  const { previewWorkspaceApi } = await import("@/mocks/workspace");
  return previewWorkspaceApi;
}
const base = { retry: false, gcTime: 5 * 60_000 } as const;
export const workspaceQueries = {
  categories: () =>
    queryOptions({
      ...base,
      queryKey: ["workspace", "categories"],
      queryFn: async () => (await workspaceApi()).listCategories(),
    }),
  assessments: (q: AssessmentQuery) =>
    queryOptions({
      ...base,
      queryKey: ["workspace", "assessments", q],
      queryFn: async () => (await workspaceApi()).listAssessments(q),
      placeholderData: keepPreviousData,
    }),
  assessment: (id: string) =>
    queryOptions({
      ...base,
      queryKey: ["workspace", "assessment", id],
      queryFn: async () => (await workspaceApi()).getAssessment(id),
    }),
  patients: (q: PatientQuery) =>
    queryOptions({
      ...base,
      queryKey: ["workspace", "patients", q],
      queryFn: async () => (await workspaceApi()).listPatients(q),
      placeholderData: keepPreviousData,
    }),
  patient: (id: string) =>
    queryOptions({
      ...base,
      queryKey: ["workspace", "patient", id],
      queryFn: async () => (await workspaceApi()).getPatient(id),
    }),
  patientFields: () =>
    queryOptions({
      ...base,
      queryKey: ["workspace", "patient-fields"],
      queryFn: async () => (await workspaceApi()).getPatientFields(),
    }),
  assignments: (q: AssignmentQuery) =>
    queryOptions({
      ...base,
      queryKey: ["workspace", "assignments", q],
      queryFn: async () => (await workspaceApi()).listAssignments(q),
      placeholderData: keepPreviousData,
    }),
  documents: (patientId: string) =>
    queryOptions({
      ...base,
      queryKey: ["workspace", "documents", patientId],
      queryFn: async () => (await workspaceApi()).listDocuments(patientId),
    }),
};
