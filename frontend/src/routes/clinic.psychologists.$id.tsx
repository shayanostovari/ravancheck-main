import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { ClinicPsychologistPage } from "@/features/clinic/psychologists";
import { dashboardHead } from "@/features/dashboard/page-head";
import { pick } from "@/features/workspace/search";

export const Route = createFileRoute("/clinic/psychologists/$id")({
  validateSearch: (s: { tab?: string } & SearchSchemaInput) => ({
    tab: pick(s.tab, ["overview", "patients", "assignments", "results"] as const, "overview"),
  }),
  head: () => dashboardHead("جزئیات روان‌شناس", "نمای فقط‌خواندنی فعالیت روان‌شناس عضو کلینیک."),
  component: ClinicPsychologistPage,
});
