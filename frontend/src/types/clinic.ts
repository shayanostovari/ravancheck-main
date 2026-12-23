import { z } from "zod";
import { mediaAssetSchema } from "@/types/content";
import type { MediaAsset } from "@/types/content";
import type {
  AnswerPage,
  ComparisonData,
  ReportEnvelope,
  ResultRow,
  ResultSummary,
} from "@/types/results";
import type { SubscriptionStatus } from "@/types/subscription";
import type { Assignment, AssignmentSummary, Paged, PatientDocument } from "@/types/workspace";

/*
 * Phase 6 provisional presentation models for the clinic manager application.
 * They are not Django database models or a final transport contract. Django supplies every
 * record already scoped to the authenticated manager's clinic; the browser never widens it.
 */
const text = z.string().nullish();
const count = z.number().nullable();

/**
 * Each optional access is its own explicit capability; nothing is inferred from the role.
 * There is deliberately no purchase, renewal or transaction capability: clinic subscriptions are
 * activated and renewed only by RavanCheck administration in Django Admin, and unknown keys are
 * stripped on parse, so no such flag can ever reach the clinic screens.
 */
export const clinicCapabilitiesSchema = z.object({
  canViewPsychologists: z.boolean(),
  canViewPatients: z.boolean(),
  canViewPatientContact: z.boolean(),
  canViewAssignments: z.boolean(),
  canViewResults: z.boolean(),
  canViewReports: z.boolean(),
  canViewAnswers: z.boolean(),
  canDownloadPdf: z.boolean(),
  canViewDocuments: z.boolean(),
  canDownloadDocuments: z.boolean(),
  canCompareResults: z.boolean(),
  canViewSubscription: z.boolean(),
  canAccessSupport: z.boolean(),
  canManageClinicLogo: z.boolean(),
});
export type ClinicCapabilities = z.infer<typeof clinicCapabilitiesSchema>;

export const clinicIdentitySchema = z.object({
  id: z.string(),
  name: z.string(),
  logo: mediaAssetSchema.nullish(),
  contact: z
    .object({
      phones: z.array(z.string()).default([]),
      emails: z.array(z.string()).default([]),
      address: text,
    })
    .nullish(),
});
export type ClinicIdentity = z.infer<typeof clinicIdentitySchema>;

export const clinicManagerProfileSchema = z.object({
  displayName: z.string(),
  initials: z.string(),
  accountLabel: z.string(),
  photo: mediaAssetSchema.nullish(),
});
export type ClinicManagerProfile = z.infer<typeof clinicManagerProfileSchema>;

export const clinicSubscriptionSchema = z.object({
  planName: text,
  status: z.enum(["active", "none", "expired", "expiredGrace", "expiredClosed"]),
  durationLabel: text,
  activatedAt: text,
  expiresAt: text,
  remainingDays: count,
  progressPercent: z.number().min(0).max(100).nullable(),
  /** Seat numbers always come from Django; no plan size is assumed. */
  includedSeats: count,
  assignedSeats: count,
  managerAccountIncluded: z.boolean().nullable(),
  benefits: z.array(z.string()).default([]),
  notices: z.array(z.string()).default([]),
  accessMessage: text,
  /** Psychologist accounts Django Admin assigned to this clinic; read-only for the manager. */
  assignedPsychologists: z
    .array(
      z.object({
        id: z.string(),
        name: z.string().min(1),
        membershipStatus: z.enum(["active", "inactive", "pending"]).nullish(),
        membershipLabel: text,
      }),
    )
    .default([]),
});
export type ClinicSubscription = z.infer<typeof clinicSubscriptionSchema> & {
  status: SubscriptionStatus;
};

export const clinicStatisticsSchema = z.object({
  psychologists: count,
  patients: count,
  assigned: count,
  completed: count,
  /** Extra Django-defined metrics (label + value); loosely typed and parsed per item. */
  additional: z.array(z.unknown()).default([]),
});
export const clinicMetricSchema = z.object({
  id: z.string(),
  label: z.string().min(1),
  value: count,
  caption: text,
  order: z.number().default(0),
  visible: z.boolean().default(true),
});
export type ClinicMetric = z.infer<typeof clinicMetricSchema>;
export interface ClinicDashboardStatistics {
  psychologists: number | null;
  patients: number | null;
  assigned: number | null;
  completed: number | null;
  additional: ClinicMetric[];
}

export const clinicActivitySchema = z.object({
  id: z.string(),
  type: z.enum(["patientRegistered", "assignmentCreated", "assessmentCompleted", "reportReady"]),
  psychologistId: z.string(),
  psychologistName: z.string(),
  assessmentName: text,
  occurredAt: z.string(),
  /** Optional authorized destination. Never a patient runner URL or token. */
  target: z
    .object({ kind: z.enum(["result", "patient", "psychologist"]), id: z.string() })
    .nullish(),
});
export type ClinicActivity = z.infer<typeof clinicActivitySchema>;

export const clinicChartsSchema = z.object({
  periodLabel: text,
  activity: z.array(z.object({ label: z.string(), assigned: count, completed: count })).default([]),
  categories: z
    .array(z.object({ id: z.string(), name: z.string(), count: z.number() }))
    .default([]),
  /** Operational activity only, in backend order. Never a ranking or a quality measure. */
  psychologists: z
    .array(z.object({ id: z.string(), name: z.string(), assigned: count, completed: count }))
    .default([]),
});
export type ClinicCharts = z.infer<typeof clinicChartsSchema>;

export const clinicContentSchema = z.object({
  welcomeText: text,
  helpText: text,
  announcements: z.array(z.unknown()).default([]),
  /** Optional per-page intro descriptions keyed by a fixed page key. */
  pageDescriptions: z.record(z.string(), z.string()).default({}),
  /** Optional informational blocks ({id,title?,text?,image?,order,visible}). */
  sections: z.array(z.unknown()).default([]),
});

export const clinicOverviewSchema = z.object({
  /** Authenticated role from Django; the clinic shell renders only for clinicManager. */
  account: z.object({ role: z.enum(["psychologist", "clinicManager"]) }),
  clinic: clinicIdentitySchema,
  manager: clinicManagerProfileSchema,
  capabilities: clinicCapabilitiesSchema,
  subscription: clinicSubscriptionSchema,
  statistics: clinicStatisticsSchema,
  charts: clinicChartsSchema.default({ activity: [], categories: [], psychologists: [] }),
  activity: z.array(z.unknown()).default([]),
  content: clinicContentSchema.nullish(),
});
export type ClinicOverviewInput = z.infer<typeof clinicOverviewSchema>;

export type MembershipStatus = "active" | "inactive" | "pending";
export interface ClinicMembership {
  status: MembershipStatus;
  /** Optional Django label overriding the default status wording. */
  statusLabel: string | null;
  roleLabel: string | null;
  joinedAt: string | null;
  endedAt: string | null;
}
export interface ClinicPsychologistSummary {
  id: string;
  firstName: string;
  lastName: string;
  initials: string;
  photo: MediaAsset | null;
  /** Null unless Django authorizes showing it. */
  licenseNumber: string | null;
  membership: ClinicMembership;
  patientCount: number | null;
  assignedCount: number | null;
  completedCount: number | null;
  lastActivityAt: string | null;
}
export interface ClinicPsychologistDetail extends ClinicPsychologistSummary {
  recentActivity: ClinicActivity[];
}
export interface PersonRef {
  id: string;
  name: string;
}
/** A patient record always keeps its own backend id and owner; records are never merged. */
export interface ClinicPatientRecord {
  id: string;
  firstName: string;
  lastName: string;
  initials: string;
  code: string;
  psychologist: PersonRef;
  registeredAt: string;
  assessmentCount: number | null;
  completedCount: number | null;
  lastActivityAt: string | null;
  /** Null unless Django explicitly authorizes contact details. */
  mobile: string | null;
  /** Authorized demographic fields, already labelled by Django. */
  details: { label: string; value: string }[];
  capabilities: { canViewDocuments: boolean; canCompareResults: boolean };
}
/** Read-only assignment. Deliberately has no access link, token or copy capability. */
export interface ClinicAssessmentAssignment {
  id: string;
  patientId: string;
  patientName: string;
  patientInitials: string;
  psychologist: PersonRef;
  assessmentId: string;
  assessmentName: string;
  assessmentCode: string;
  assignedAt: string;
  expiresAt: string;
  completedAt: string | null;
  status: Assignment["status"];
  analysisStatus: Assignment["analysisStatus"];
  /** Result to open when the report is authorized. */
  resultId: string | null;
  capabilities: { canViewPatient: boolean; canViewReport: boolean };
}
export interface ClinicAssessmentResult extends ResultRow {
  psychologist: PersonRef;
}
/** Read-only document metadata; files are opened only through Django-authorized access. */
export type ClinicPatientDocument = PatientDocument;

export interface ClinicPsychologistQuery {
  search: string;
  status: "all" | MembershipStatus;
  page: number;
}
export interface ClinicPatientQuery {
  search: string;
  psychologist: string;
  from: string;
  to: string;
  sort: "recent" | "name" | "activity";
  page: number;
}
export interface ClinicAssignmentQuery {
  search: string;
  psychologist: string;
  assessment: string;
  patient: string;
  status: "all" | Assignment["status"];
  from: string;
  to: string;
  sort: "recent" | "oldest" | "expires";
  page: number;
}
export interface ClinicResultQuery {
  search: string;
  psychologist: string;
  patient: string;
  assessment: string;
  status: "all" | ResultRow["analysisStatus"];
  from: string;
  to: string;
  sort: "recent" | "oldest" | "patient";
  page: number;
}
/** Filter options are supplied with each list so Django decides which filters exist. */
export interface ClinicFilters {
  psychologists: PersonRef[];
  assessments: PersonRef[];
  patients: PersonRef[];
}
export interface ClinicPsychologistList extends Paged<ClinicPsychologistSummary> {
  /** Statuses Django supports filtering by; empty hides the filter. */
  statuses: MembershipStatus[];
}
export interface ClinicPatientList extends Paged<ClinicPatientRecord> {
  filters: Pick<ClinicFilters, "psychologists">;
}
export interface ClinicAssignmentList extends Paged<ClinicAssessmentAssignment> {
  summary: AssignmentSummary;
  filters: ClinicFilters;
}
export interface ClinicResultList extends Paged<ClinicAssessmentResult> {
  summary: ResultSummary;
  filters: ClinicFilters;
}

// The owner implements this against the Django contract; no endpoint is assumed here.
// There are intentionally no mutation methods: the clinic manager is read-only.
export interface ClinicApi {
  /** Raw overview, validated and normalized by features/clinic/adapter.ts. */
  getOverview(): Promise<unknown>;
  listPsychologists(query: ClinicPsychologistQuery): Promise<ClinicPsychologistList>;
  getPsychologist(id: string): Promise<ClinicPsychologistDetail>;
  listPatients(query: ClinicPatientQuery): Promise<ClinicPatientList>;
  getPatient(id: string): Promise<ClinicPatientRecord>;
  listDocuments(patientId: string): Promise<ClinicPatientDocument[]>;
  listAssignments(query: ClinicAssignmentQuery): Promise<ClinicAssignmentList>;
  listResults(query: ClinicResultQuery): Promise<ClinicResultList>;
  getReport(id: string): Promise<ReportEnvelope>;
  listAnswers(id: string, query: { search: string; page: number }): Promise<AnswerPage>;
  getComparison(patientId: string): Promise<ComparisonData>;
  /** Returns the Django-generated PDF; the frontend never builds one. */
  downloadPdf(id: string): Promise<{ blob: Blob; filename: string }>;
}

/** Design-review scenarios; development preview only, never an authorization input. */
export const CLINIC_PREVIEW_SCENARIOS = [
  ["populated", "اشتراک فعال (چهار روان‌شناس)"],
  ["fewerMembers", "کمتر از چهار روان‌شناس"],
  ["moreMembers", "اعضای بیشتر (پلن فرضی آینده)"],
  ["noPsychologists", "بدون روان‌شناس"],
  ["noPatients", "بدون مراجع"],
  ["noResults", "بدون نتیجه تکمیل‌شده"],
  ["longNameNoLogo", "نام طولانی و بدون لوگو"],
  ["expired", "اشتراک منقضی"],
  ["noSubscription", "بدون اشتراک ثبت‌شده"],
  ["restrictedReports", "گزارش‌ها محدود"],
  ["pdfUnavailable", "دانلود PDF غیرفعال"],
  ["missingStatistics", "بدون آمار اختیاری"],
  ["denied", "دسترسی غیرمجاز"],
  ["error", "خطای دریافت"],
  ["loading", "در حال بارگذاری"],
] as const;
export type ClinicPreviewScenario = (typeof CLINIC_PREVIEW_SCENARIOS)[number][0];
