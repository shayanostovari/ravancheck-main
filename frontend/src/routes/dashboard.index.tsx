import { createFileRoute } from "@tanstack/react-router";
import { DashboardOverviewPage } from "@/features/dashboard/overview";
import { dashboardHead } from "@/features/dashboard/page-head";
export const Route = createFileRoute("/dashboard/")({
  head: () =>
    dashboardHead(
      "داشبورد روان‌شناس",
      "فضای خصوصی روان‌شناس برای مشاهده وضعیت ارزیابی‌ها، مراجعین و اشتراک روانچک.",
    ),
  component: DashboardOverviewPage,
});
