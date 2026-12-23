import { createFileRoute } from "@tanstack/react-router";
import { dashboardHead } from "@/features/dashboard/page-head";
import { AssessmentDetailPage } from "@/features/workspace/assessments";

export const Route = createFileRoute("/dashboard/assessments/$id")({
  head: () => dashboardHead("جزئیات آزمون", "جزئیات آزمون در حساب حرفه‌ای روانچک."),
  component: AssessmentDetailPage,
});
