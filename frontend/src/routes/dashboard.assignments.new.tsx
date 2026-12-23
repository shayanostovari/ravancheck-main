import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { dashboardHead } from "@/features/dashboard/page-head";
import { NewAssignmentPage } from "@/features/workspace/assignments";
import { pick, text } from "@/features/workspace/search";

export const Route = createFileRoute("/dashboard/assignments/new")({
  validateSearch: (
    s: { assessment?: string; patient?: string; step?: string } & SearchSchemaInput,
  ) => ({
    assessment: text(s.assessment),
    patient: text(s.patient),
    step: pick(s.step, ["", "patient"] as const, ""),
  }),
  head: () => dashboardHead("ایجاد آزمون", "ایجاد آزمون برای مراجع در حساب حرفه‌ای روانچک."),
  component: NewAssignmentPage,
});
