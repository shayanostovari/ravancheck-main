import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { dashboardHead } from "@/features/dashboard/page-head";
import { ReportPage } from "@/features/results/report";
import { pageNumber, pick, text } from "@/features/workspace/search";

export const Route = createFileRoute("/dashboard/results/$id")({
  validateSearch: (s: { tab?: string; aq?: string; ap?: number } & SearchSchemaInput) => ({
    tab: pick(
      s.tab,
      ["summary", "scores", "interpretation", "answers", "science"] as const,
      "summary",
    ),
    aq: text(s.aq),
    ap: pageNumber(s.ap),
  }),
  head: () => dashboardHead("گزارش تحلیل", "گزارش خصوصی تحلیل آزمون در حساب حرفه‌ای روانچک."),
  component: ReportPage,
});
