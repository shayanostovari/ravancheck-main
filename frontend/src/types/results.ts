import type { Paged } from "@/types/workspace";

// Phase 3 presentation DTOs. Django owns every score, status, label and capability.
export type ResultStatus = "ready" | "processing" | "unavailable" | "failed";
export interface ResultRow {
  id: string;
  patientId: string;
  patientName: string;
  patientInitials: string;
  patientCode: string;
  assessmentId: string;
  assessmentName: string;
  assessmentCode: string;
  completedAt: string;
  analysisStatus: ResultStatus;
  resultTypeLabel: string | null;
  capabilities: { canViewReport: boolean; canViewPatient: boolean; canDownloadPdf: boolean };
  restrictionReason: string | null;
}
export interface ResultQuery {
  search: string;
  assessment: string;
  patient: string;
  status: "all" | ResultStatus;
  from: string;
  to: string;
  sort: "recent" | "oldest" | "patient";
  page: number;
}
export interface ResultSummary {
  completed: number | null;
  ready: number | null;
  processing: number | null;
  failed: number | null;
}
export interface ResultList extends Paged<ResultRow> {
  summary: ResultSummary;
  filters: {
    assessments: { id: string; name: string }[];
    patients: { id: string; name: string }[];
  };
}
/** Raw analysis JSON exactly as Django returns it; normalised only in features/results/adapter.ts. */
export type RawAnalysis = Record<string, unknown>;
export interface ReportEnvelope {
  id: string;
  assessmentId: string;
  assessment?: {
    id: string;
    name: string;
    code: string;
    versionId: string;
    versionNumber: number;
    versionLabel: string;
    questionCount: number;
  } | null;
  assignment?: {
    id: string;
    status: "completed";
    assignedAt: string;
    expiresAt: string;
    completedAt: string;
  } | null;
  submission?: {
    id: string;
    status: "submitted";
    submittedAt: string;
    answeredQuestionCount: number;
    questionCount: number;
  } | null;
  analysisStatus?: ResultStatus;
  patient: { id: string; name: string; code: string };
  /** Responsible psychologist, supplied by Django for clinic-scoped reports. */
  psychologist?: { id: string; name: string } | null;
  completedAt: string;
  generatedAt: string | null;
  capabilities: {
    canViewReport: boolean;
    canDownloadPdf: boolean;
    canViewAnswers: boolean;
    canViewPatient: boolean;
  };
  restriction: { kind: "subscription" | "permission"; message: string } | null;
  analysis: RawAnalysis | null;
}
export interface AnswerRow {
  number: number;
  questionId?: string;
  order?: number;
  sourcePosition?: number;
  required?: boolean;
  question: string;
  kind: "single" | "multiple" | "image";
  answers: string[];
  imageUrl: string | null;
  imageAlt?: string;
  selectedOptions?: { id: string; text: string; imageUrl: string | null; imageAlt: string }[];
}
export interface AnswerPage extends Paged<AnswerRow> {
  questionCount: number | null;
  answeredCount: number | null;
}
export interface ComparisonResult {
  resultId: string;
  completedAt: string;
  formVersion: string | null;
  compatible: boolean;
  incompatibilityReason: string | null;
  values: Record<string, number | null>;
}
export interface ComparisonInstrument {
  assessmentId: string;
  name: string;
  code: string;
  scoreKindLabel: string | null;
  comparable: boolean;
  unavailableReason: string | null;
  notes: string[];
  limitations: string[];
  scales: { code: string; name: string }[];
  results: ComparisonResult[];
}
export interface ComparisonData {
  patient: { id: string; name: string; code: string; initials: string };
  canCompare: boolean;
  restriction: string | null;
  instruments: ComparisonInstrument[];
}
// The owner implements this against the Django contract; no endpoint is assumed here.
export interface ResultsApi {
  listResults(query: ResultQuery): Promise<ResultList>;
  getReport(id: string): Promise<ReportEnvelope>;
  listAnswers(id: string, query: { search: string; page: number }): Promise<AnswerPage>;
  getComparison(patientId: string): Promise<ComparisonData>;
  /** Returns the Django-generated PDF; the frontend never builds one. */
  downloadPdf(id: string): Promise<{ blob: Blob; filename: string }>;
}
