import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { dashboardHead } from "@/features/dashboard/page-head";
import { ComparePage } from "@/features/results/compare";
import { text } from "@/features/workspace/search";

export const Route = createFileRoute("/dashboard/patients/$id_/compare")({
  validateSearch: (s: { test?: string; dates?: string } & SearchSchemaInput) => ({
    test: text(s.test),
    dates: typeof s.dates === "string" ? s.dates.slice(0, 200) : "",
  }),
  head: () =>
    dashboardHead("مقایسه نتایج آزمون‌ها", "مقایسه خصوصی نتایج مراجع در حساب حرفه‌ای روانچک."),
  component: ComparePage,
});
