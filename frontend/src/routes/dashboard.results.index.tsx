import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { dashboardHead } from "@/features/dashboard/page-head";
import { ResultsDirectoryPage } from "@/features/results/directory";
import { isoDay, pageNumber, pick, text } from "@/features/workspace/search";

export const Route = createFileRoute("/dashboard/results/")({
  validateSearch: (
    s: {
      q?: string;
      assessment?: string;
      patient?: string;
      status?: string;
      from?: string;
      to?: string;
      sort?: string;
      page?: number;
    } & SearchSchemaInput,
  ) => ({
    q: text(s.q),
    assessment: text(s.assessment),
    patient: text(s.patient),
    status: pick(s.status, ["all", "ready", "processing", "unavailable", "failed"] as const, "all"),
    from: isoDay(s.from),
    to: isoDay(s.to),
    sort: pick(s.sort, ["recent", "oldest", "patient"] as const, "recent"),
    page: pageNumber(s.page),
  }),
  head: () =>
    dashboardHead("نتایج و تحلیل‌ها", "نتایج آزمون‌های تکمیل‌شده در حساب حرفه‌ای روانچک."),
  component: ResultsDirectoryPage,
});
