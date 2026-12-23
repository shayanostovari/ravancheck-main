import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { dashboardConfig } from "@/config/dashboard";
import { djangoRequest, DjangoHttpError } from "@/lib/django-api";
import { WorkspaceApiError } from "@/types/workspace";
import type { ResultList, ResultQuery, ResultsApi } from "@/types/results";
import { z } from "zod";

const notConnected = () =>
  Promise.reject(
    new WorkspaceApiError(
      "unavailable",
      "سرویس روانچک هنوز متصل نشده است. پس از اتصال، نتایج و تحلیل‌ها نمایش داده می‌شود.",
    ),
  );
// Unsupported result operations stay unavailable; production never loads preview fixtures.
export const unconnectedResultsApi: ResultsApi = {
  listResults: notConnected,
  getReport: notConnected,
  listAnswers: notConnected,
  getComparison: notConnected,
  downloadPdf: notConnected,
};
const resultListSchema = z.object({
  items: z.array(
    z.object({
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
    }),
  ),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  summary: z.object({
    completed: z.number().nullable(),
    ready: z.number().nullable(),
    processing: z.number().nullable(),
    failed: z.number().nullable(),
  }),
  filters: z.object({
    assessments: z.array(z.object({ id: z.string(), name: z.string() })),
    patients: z.array(z.object({ id: z.string(), name: z.string() })),
  }),
});
const resultDetailSchema = z.object({
  id: z.string(), assessmentId: z.string(), assessmentName: z.string(), assessmentCode: z.string(),
  versionId: z.string(), versionNumber: z.number(), versionLabel: z.string(), questionCount: z.number(),
  patient: z.object({ id: z.string(), name: z.string(), code: z.string() }),
  assignment: z.object({ id: z.string(), status: z.literal("completed"), assignedAt: z.string(), expiresAt: z.string(), completedAt: z.string() }),
  submission: z.object({ id: z.string(), status: z.literal("submitted"), submittedAt: z.string(), answeredQuestionCount: z.number(), questionCount: z.number() }),
  completedAt: z.string(), generatedAt: z.string().nullable(), analysisStatus: z.enum(["ready", "processing", "unavailable", "failed"]),
  analysis: z.record(z.string(), z.unknown()).nullable(),
  capabilities: z.object({ canViewReport: z.boolean(), canDownloadPdf: z.boolean(), canViewAnswers: z.boolean(), canViewPatient: z.boolean() }),
  restriction: z.object({ kind: z.enum(["subscription", "permission"]), message: z.string() }).nullable(),
});
const answerPageSchema = z.object({
  items: z.array(z.object({
    number: z.number(), questionId: z.string(), order: z.number(), sourcePosition: z.number(), required: z.boolean(),
    question: z.string(), kind: z.enum(["single", "multiple", "image"]), answers: z.array(z.string()),
    imageUrl: z.string().nullable(), imageAlt: z.string(),
    selectedOptions: z.array(z.object({ id: z.string(), text: z.string(), imageUrl: z.string().nullable(), imageAlt: z.string() })),
  })),
  total: z.number(), page: z.number(), pageSize: z.number(), questionCount: z.number(), answeredCount: z.number(),
});
const comparisonSchema = z.object({
  patient: z.object({ id: z.string(), name: z.string(), code: z.string(), initials: z.string() }),
  canCompare: z.boolean(), restriction: z.string().nullable(),
  instruments: z.array(z.object({
    assessmentId: z.string(), name: z.string(), code: z.string(), scoreKindLabel: z.string().nullable(),
    comparable: z.boolean(), unavailableReason: z.string().nullable(), notes: z.array(z.string()),
    limitations: z.array(z.string()), scales: z.array(z.object({ code: z.string(), name: z.string() })),
    results: z.array(z.object({ resultId: z.string(), completedAt: z.string(), formVersion: z.string().nullable(),
      compatible: z.boolean(), incompatibilityReason: z.string().nullable(), values: z.record(z.string(), z.number().nullable()) })),
  })),
});
async function resultRequest<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  try {
    return schema.parse(await djangoRequest(path));
  } catch (error) {
    const kind = error instanceof DjangoHttpError && error.status === 403 ? "denied"
      : error instanceof DjangoHttpError && error.status === 404 ? "notFound"
      : "unavailable";
    throw new WorkspaceApiError(kind, kind === "denied" ? "دسترسی به این نتیجه یا پاسخ‌ها مجاز نیست."
      : kind === "notFound" ? "نتیجه پیدا نشد." : "دریافت اطلاعات نتیجه ممکن نشد.");
  }
}
async function listDjangoResults(query: ResultQuery): Promise<ResultList> {
  const params = new URLSearchParams({
    page: String(query.page),
    status: query.status,
    sort: query.sort,
  });
  for (const [key, value] of [
    ["search", query.search],
    ["assessment", query.assessment],
    ["patient", query.patient],
    ["from", query.from],
    ["to", query.to],
  ] as const) {
    if (value) params.set(key, value);
  }
  try {
    return resultListSchema.parse(await djangoRequest(`/api/v1/results/?${params}`));
  } catch (error) {
    const kind =
      error instanceof DjangoHttpError && error.status === 403
        ? "denied"
        : error instanceof DjangoHttpError && error.status === 404
          ? "notFound"
          : "unavailable";
    throw new WorkspaceApiError(
      kind,
      kind === "denied" ? "دسترسی به نتایج در این حساب فعال نیست." : "دریافت فهرست نتایج ممکن نشد.",
    );
  }
}
export const djangoResultsApi: ResultsApi = {
  ...unconnectedResultsApi,
  listResults: listDjangoResults,
  getReport: async (id) => {
    const row = await resultRequest(`/api/v1/results/${encodeURIComponent(id)}/`, resultDetailSchema);
    return {
      id: row.id,
      assessmentId: row.assessmentId,
      assessment: { id: row.assessmentId, name: row.assessmentName, code: row.assessmentCode,
        versionId: row.versionId, versionNumber: row.versionNumber, versionLabel: row.versionLabel,
        questionCount: row.questionCount },
      assignment: row.assignment,
      submission: row.submission,
      patient: row.patient,
      completedAt: row.completedAt,
      generatedAt: row.generatedAt,
      analysisStatus: row.analysisStatus,
      capabilities: row.capabilities,
      restriction: row.restriction,
      analysis: row.analysis,
    };
  },
  listAnswers: (id, query) => {
    const params = new URLSearchParams({ page: String(query.page), search: query.search });
    return resultRequest(`/api/v1/results/${encodeURIComponent(id)}/answers/?${params}`, answerPageSchema);
  },
  getComparison: (patientId) => resultRequest(`/api/v1/patients/${encodeURIComponent(patientId)}/results/comparison/`, comparisonSchema),
};
export async function resultsApi(preview = dashboardConfig.preview): Promise<ResultsApi> {
  if (!import.meta.env.DEV || !preview) return djangoResultsApi;
  const { previewResultsApi } = await import("@/mocks/results");
  return previewResultsApi;
}
// Reports stay in memory only (short gcTime, never persisted).
const base = { retry: false, gcTime: 2 * 60_000 } as const;
export const resultQueries = {
  list: (q: ResultQuery) =>
    queryOptions({
      ...base,
      queryKey: ["results", "list", q],
      queryFn: async () => (await resultsApi()).listResults(q),
      placeholderData: keepPreviousData,
    }),
  report: (id: string) =>
    queryOptions({
      ...base,
      queryKey: ["results", "report", id],
      queryFn: async () => (await resultsApi()).getReport(id),
    }),
  answers: (id: string, q: { search: string; page: number }) =>
    queryOptions({
      ...base,
      queryKey: ["results", "answers", id, q],
      queryFn: async () => (await resultsApi()).listAnswers(id, q),
      placeholderData: keepPreviousData,
    }),
  comparison: (patientId: string) =>
    queryOptions({
      ...base,
      queryKey: ["results", "comparison", patientId],
      queryFn: async () => (await resultsApi()).getComparison(patientId),
    }),
};
