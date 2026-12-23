import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { dashboardHead } from "@/features/dashboard/page-head";
import { AssessmentLibraryPage } from "@/features/workspace/assessments";
import { pageNumber, pick, text } from "@/features/workspace/search";

export const Route = createFileRoute("/dashboard/assessments/")({
  validateSearch: (
    s: {
      q?: string;
      category?: string;
      sort?: string;
      view?: string;
      page?: number;
    } & SearchSchemaInput,
  ) => ({
    q: text(s.q),
    category: text(s.category),
    sort: pick(s.sort, ["title", "questions", "duration"] as const, "title"),
    view: pick(s.view, ["grid", "list"] as const, "grid"),
    page: pageNumber(s.page),
  }),
  head: () => dashboardHead("بانک آزمون‌ها", "بانک آزمون‌های حساب حرفه‌ای روانچک."),
  component: AssessmentLibraryPage,
});
