import { z } from "zod";

// Presentation DTOs for Phase 2. Django owns every value, status and capability.
const safeMediaUrlSchema = z.string().min(1).refine((value) => {
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
});
export const categorySchema = z.object({ id: z.string(), name: z.string() });
export const assessmentSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  englishTitle: z.string().nullable(),
  code: z.string(),
  categoryId: z.string(),
  categoryName: z.string(),
  description: z.string(),
  featured: z.boolean(),
  questionCount: z.number().nullable(),
  durationMinutes: z.number().nullable(),
  targetPopulation: z.string().nullable(),
  imageUrl: safeMediaUrlSchema.nullable(),
  availability: z.enum(["available", "unavailable"]),
});
export const assessmentDetailSchema = assessmentSummarySchema.extend({
  details: z.string(),
  application: z.string().nullable(),
  instructions: z.string().nullable(),
  references: z.array(z.string()),
  limitations: z.array(z.string()),
});
export const patientSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  initials: z.string(),
  mobile: z.string(),
  code: z.string(),
  registeredAt: z.string(),
  assessmentCount: z.number().nullable(),
  completedCount: z.number().nullable(),
  lastActivityAt: z.string().nullable(),
  demographics: z.record(z.string(), z.string()),
});
export const patientFieldSchema = z.object({
  key: z.string(),
  label: z.string(),
  type: z.enum(["text", "date", "select"]),
  options: z.array(z.string()),
});
export const assignmentSchema = z.object({
  id: z.string(),
  patientId: z.string(),
  patientName: z.string(),
  patientInitials: z.string(),
  assessmentId: z.string(),
  assessmentName: z.string(),
  assessmentCode: z.string(),
  assignedAt: z.string(),
  expiresAt: z.string(),
  completedAt: z.string().nullable(),
  status: z.enum(["pending", "completed", "expired", "revoked"]),
  analysisStatus: z.enum(["ready", "processing", "unavailable"]),
  capabilities: z.object({
    canCopy: z.boolean(),
    canViewPatient: z.boolean(),
    canViewReport: z.boolean(),
  }),
  url: z.union([z.string().url(), z.string().regex(/^\/assessment\/[A-Za-z0-9_-]+$/)]).nullable(),
});
export const documentSchema = z.object({
  id: z.string(),
  name: z.string(),
  typeLabel: z.string(),
  sizeBytes: z.number().nullable(),
  uploadedAt: z.string(),
  canView: z.boolean(),
  canDownload: z.boolean(),
});
export const documentPolicySchema = z.object({
  accept: z.string(),
  acceptLabel: z.string(),
  maxSizeBytes: z.number().nullable(),
});
export const assignmentSummarySchema = z.object({
  total: z.number().nullable(),
  pending: z.number().nullable(),
  completed: z.number().nullable(),
  expired: z.number().nullable(),
});

export type Category = z.infer<typeof categorySchema>;
export type AssessmentSummary = z.infer<typeof assessmentSummarySchema>;
export type AssessmentDetail = z.infer<typeof assessmentDetailSchema>;
export type Patient = z.infer<typeof patientSchema>;
export type PatientField = z.infer<typeof patientFieldSchema>;
export type Assignment = z.infer<typeof assignmentSchema>;
export type PatientDocument = z.infer<typeof documentSchema>;
export type DocumentPolicy = z.infer<typeof documentPolicySchema>;
export type AssignmentSummary = z.infer<typeof assignmentSummarySchema>;
export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
export interface AssessmentQuery {
  search: string;
  category: string;
  sort: "title" | "questions" | "duration";
  page: number;
}
export interface PatientQuery {
  search: string;
  sort: "recent" | "name" | "activity";
  page: number;
}
export interface AssignmentQuery {
  search: string;
  status: "all" | Assignment["status"];
  assessment: string;
  from: string;
  to: string;
  sort: "recent" | "oldest" | "expires";
  page: number;
  patientId?: string;
}
export interface PatientInput {
  firstName: string;
  lastName: string;
  mobile: string;
  demographics: Record<string, string>;
}
export type ApiErrorKind = "unavailable" | "denied" | "notFound" | "duplicate" | "validation";
export class WorkspaceApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly fieldErrors: Record<string, string>;
  constructor(kind: ApiErrorKind, message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.kind = kind;
    this.fieldErrors = fieldErrors;
  }
}
// The owner implements this against the Django contract; no endpoint is assumed here.
export interface WorkspaceApi {
  listCategories(): Promise<Category[]>;
  listAssessments(query: AssessmentQuery): Promise<Paged<AssessmentSummary>>;
  getAssessment(id: string): Promise<AssessmentDetail>;
  listPatients(query: PatientQuery): Promise<Paged<Patient>>;
  getPatient(id: string): Promise<Patient>;
  getPatientFields(): Promise<PatientField[]>;
  createPatient(input: PatientInput): Promise<Patient>;
  updatePatient(id: string, input: PatientInput): Promise<Patient>;
  listAssignments(
    query: AssignmentQuery,
  ): Promise<Paged<Assignment> & { summary: AssignmentSummary }>;
  createAssignment(input: { assessmentId: string; patientId: string }): Promise<Assignment>;
  listDocuments(
    patientId: string,
  ): Promise<{ policy: DocumentPolicy; items: PatientDocument[] }>;
  uploadDocument(
    patientId: string,
    file: File,
    onProgress: (percent: number) => void,
  ): Promise<PatientDocument>;
}
