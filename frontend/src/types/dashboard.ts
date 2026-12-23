import { z } from "zod";
import { dashboardContentSchema } from "@/types/content";

export const dashboardOverviewSchema = z.object({
  // Optional editorial content (welcome, help, announcements). Never permissions or statistics.
  content: dashboardContentSchema.nullish(),
  profile: z.object({
    name: z.string(),
    initials: z.string(),
    accountLabel: z.string(),
    // Authenticated account role from Django; optional until the contract is final.
    role: z.enum(["psychologist", "clinicManager"]).optional(),
  }),
  capabilities: z.object({
    canAssign: z.boolean(),
    canViewPatients: z.boolean(),
    canViewResults: z.boolean(),
    canViewReports: z.boolean(),
    canRegisterPatient: z.boolean(),
    canEditPatient: z.boolean(),
    canUploadDocuments: z.boolean(),
  }),
  statistics: z.object({
    patients: z.number().nullable(),
    completed: z.number().nullable(),
    pending: z.number().nullable(),
  }),
  subscription: z.object({
    name: z.string(),
    status: z.enum(["active", "expired", "none", "expiredGrace", "expiredClosed"]),
    remainingDays: z.number().nullable(),
    startsAt: z.string().nullable(),
    expiresAt: z.string().nullable(),
    progressPercent: z.number().min(0).max(100).nullable(),
    accessMessage: z.string().nullable(),
  }),
  activity: z.array(z.object({ label: z.string(), assigned: z.number(), completed: z.number() })),
  assignments: z.array(
    z.object({
      id: z.string(),
      patientId: z.string(),
      patientName: z.string(),
      patientInitials: z.string(),
      assessmentName: z.string(),
      assessmentCode: z.string(),
      assignedAt: z.string(),
      completedAt: z.string().nullable(),
      status: z.enum(["pending", "completed", "expired", "revoked"]),
      analysisStatus: z.enum(["ready", "processing", "unavailable"]),
      capabilities: z.object({
        canCopy: z.boolean(),
        canViewPatient: z.boolean(),
        canViewReport: z.boolean(),
      }),
      url: z.string().url().nullable(),
    }),
  ),
  patients: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      initials: z.string(),
      code: z.string(),
      registeredAt: z.string(),
      assessmentCount: z.number(),
    }),
  ),
});
export type DashboardOverview = z.infer<typeof dashboardOverviewSchema>;
export type DashboardAssignment = DashboardOverview["assignments"][number];
export type DashboardPreviewState =
  | "populated"
  | "empty"
  | "expired"
  | "denied"
  | "error"
  | "loading"
  | "clinic"
  | "noSubscription"
  | "expiredClosed"
  | "noPlans";
// The owner supplies the authenticated browser transport after defining the Django contract.
export interface DashboardApi {
  getOverview(signal?: AbortSignal): Promise<DashboardOverview>;
}
