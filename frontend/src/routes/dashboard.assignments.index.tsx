import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { dashboardHead } from "@/features/dashboard/page-head";
import { AssignmentsPage } from "@/features/workspace/assignments";
import { isoDay, pageNumber, pick, text } from "@/features/workspace/search";

export const Route = createFileRoute("/dashboard/assignments/")({
  validateSearch: (
    s: {
      q?: string;
      status?: string;
      assessment?: string;
      from?: string;
      to?: string;
      sort?: string;
      page?: number;
    } & SearchSchemaInput,
  ) => ({
    q: text(s.q),
    status: pick(s.status, ["all", "pending", "completed", "expired"] as const, "all"),
    assessment: text(s.assessment),
    from: isoDay(s.from),
    to: isoDay(s.to),
    sort: pick(s.sort, ["recent", "oldest", "expires"] as const, "recent"),
    page: pageNumber(s.page),
  }),
  head: () => dashboardHead("آزمون‌های ارسالی", "آزمون‌های ارسالی حساب حرفه‌ای روانچک."),
  component: AssignmentsPage,
});
