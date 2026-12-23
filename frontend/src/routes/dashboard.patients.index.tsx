import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { dashboardHead } from "@/features/dashboard/page-head";
import { PatientsPage } from "@/features/workspace/patients";
import { pageNumber, pick, text } from "@/features/workspace/search";

export const Route = createFileRoute("/dashboard/patients/")({
  validateSearch: (s: { q?: string; sort?: string; page?: number } & SearchSchemaInput) => ({
    q: text(s.q),
    sort: pick(s.sort, ["recent", "name", "activity"] as const, "recent"),
    page: pageNumber(s.page),
  }),
  head: () => dashboardHead("مراجعین", "فهرست خصوصی مراجعین در حساب حرفه‌ای روانچک."),
  component: PatientsPage,
});
