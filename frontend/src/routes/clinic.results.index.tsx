import { createFileRoute } from "@tanstack/react-router";
import { ClinicResultsPage } from "@/features/clinic/results";
import { resultSearch, type SearchInput } from "@/features/clinic/search";
import { dashboardHead } from "@/features/dashboard/page-head";
import type { ClinicResultQuery } from "@/types/clinic";

export const Route = createFileRoute("/clinic/results/")({
  validateSearch: (s: SearchInput<ClinicResultQuery>) => resultSearch(s),
  head: () => dashboardHead("نتایج و تحلیل‌های کلینیک", "نتایج خصوصی آزمون‌های تکمیل‌شده کلینیک."),
  component: ClinicResultsPage,
});
