import { createFileRoute } from "@tanstack/react-router";
import { ClinicOverviewPage } from "@/features/clinic/overview";
import { dashboardHead } from "@/features/dashboard/page-head";

export const Route = createFileRoute("/clinic/")({
  head: () => dashboardHead("داشبورد مدیریت کلینیک", "نمای کلی خصوصی فعالیت‌های کلینیک در روانچک."),
  component: ClinicOverviewPage,
});
