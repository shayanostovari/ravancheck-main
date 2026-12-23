import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { dashboardHead } from "@/features/dashboard/page-head";
import { PatientProfilePage } from "@/features/workspace/patients";
import { pick } from "@/features/workspace/search";

export const Route = createFileRoute("/dashboard/patients/$id")({
  validateSearch: (s: { tab?: string } & SearchSchemaInput) => ({
    tab: pick(s.tab, ["info", "history", "documents", "compare"] as const, "info"),
  }),
  head: () => dashboardHead("پرونده مراجع", "پرونده خصوصی مراجع در حساب حرفه‌ای روانچک."),
  component: PatientProfilePage,
});
