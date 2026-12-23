import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { ClinicReportPage } from "@/features/clinic/results";
import { dashboardHead } from "@/features/dashboard/page-head";
import { pageNumber, pick, text } from "@/features/workspace/search";

export const Route = createFileRoute("/clinic/results/$id")({
  validateSearch: (s: { tab?: string; aq?: string; ap?: number } & SearchSchemaInput) => ({
    tab: pick(
      s.tab,
      ["summary", "scores", "interpretation", "answers", "science"] as const,
      "summary",
    ),
    aq: text(s.aq),
    ap: pageNumber(s.ap),
  }),
  head: () => dashboardHead("گزارش تحلیل", "گزارش خصوصی و فقط‌خواندنی تحلیل آزمون."),
  component: ClinicReportPage,
});
