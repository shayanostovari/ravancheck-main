import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { ClinicPatientProfilePage } from "@/features/clinic/patients";
import { dashboardHead } from "@/features/dashboard/page-head";
import { pick } from "@/features/workspace/search";

export const Route = createFileRoute("/clinic/patients/$id")({
  validateSearch: (s: { tab?: string } & SearchSchemaInput) => ({
    tab: pick(s.tab, ["info", "history", "documents", "compare"] as const, "info"),
  }),
  head: () => dashboardHead("پرونده مراجع", "پرونده خصوصی و فقط‌خواندنی مراجع کلینیک."),
  component: ClinicPatientProfilePage,
});
