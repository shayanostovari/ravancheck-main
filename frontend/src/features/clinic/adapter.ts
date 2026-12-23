import { parseEach, safeMedia, visibleSorted } from "@/features/content/adapter";
import {
  announcementSchema,
  contentItemSchema,
  type Announcement,
  type ContentItem,
} from "@/types/content";
import {
  clinicActivitySchema,
  clinicMetricSchema,
  clinicOverviewSchema,
  type ClinicActivity,
  type ClinicCapabilities,
  type ClinicCharts,
  type ClinicDashboardStatistics,
  type ClinicIdentity,
  type ClinicManagerProfile,
  type ClinicSubscription,
} from "@/types/clinic";
import { WorkspaceApiError } from "@/types/workspace";
import type { AccountRole } from "@/features/shell/role";
import type { MediaAsset } from "@/types/content";

/** Fixed keys for optional Django-managed page descriptions. */
export type ClinicPageKey =
  "overview" | "psychologists" | "patients" | "assignments" | "results" | "subscription";
export interface ClinicDashboardContent {
  welcomeText: string | null;
  helpText: string | null;
  announcements: Announcement[];
  pageDescriptions: Partial<Record<ClinicPageKey, string>>;
  sections: (ContentItem & { image: MediaAsset | null })[];
}
export interface ClinicOverview {
  role: AccountRole;
  clinic: Omit<ClinicIdentity, "logo"> & { logo: MediaAsset | null };
  manager: Omit<ClinicManagerProfile, "photo"> & { photo: MediaAsset | null };
  capabilities: ClinicCapabilities;
  subscription: ClinicSubscription;
  statistics: ClinicDashboardStatistics;
  charts: ClinicCharts;
  activity: ClinicActivity[];
  content: ClinicDashboardContent;
}
const PAGE_KEYS: ClinicPageKey[] = [
  "overview",
  "psychologists",
  "patients",
  "assignments",
  "results",
  "subscription",
];

/**
 * Single place where the raw clinic overview becomes a presentation model: validates shape,
 * applies ordering/visibility to editable collections, drops malformed items and unsafe media.
 * It never computes statistics, capabilities or seat numbers.
 */
export function normalizeClinicOverview(raw: unknown): ClinicOverview {
  const parsed = clinicOverviewSchema.safeParse(raw);
  if (!parsed.success)
    throw new WorkspaceApiError("unavailable", "اطلاعات دریافتی کلینیک قابل نمایش نیست.");
  const d = parsed.data;
  const content = d.content;
  return {
    role: d.account.role,
    clinic: { ...d.clinic, logo: safeMedia(d.clinic.logo) },
    manager: { ...d.manager, photo: safeMedia(d.manager.photo) },
    capabilities: d.capabilities,
    subscription: d.subscription,
    statistics: {
      psychologists: d.statistics.psychologists,
      patients: d.statistics.patients,
      assigned: d.statistics.assigned,
      completed: d.statistics.completed,
      additional: visibleSorted(parseEach(clinicMetricSchema, d.statistics.additional)),
    },
    charts: d.charts,
    activity: parseEach(clinicActivitySchema, d.activity),
    content: {
      welcomeText: content?.welcomeText ?? null,
      helpText: content?.helpText ?? null,
      announcements: visibleSorted(parseEach(announcementSchema, content?.announcements ?? [])),
      pageDescriptions: Object.fromEntries(
        PAGE_KEYS.flatMap((key) => {
          const value = content?.pageDescriptions[key];
          return value ? [[key, value]] : [];
        }),
      ),
      sections: visibleSorted(parseEach(contentItemSchema, content?.sections ?? []))
        .filter((s) => s.title || s.text)
        .map((s) => ({ ...s, image: safeMedia(s.image) })),
    },
  };
}
