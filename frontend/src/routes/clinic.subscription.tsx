import { createFileRoute } from "@tanstack/react-router";
import { ClinicSubscriptionPage } from "@/features/clinic/subscription";
import { dashboardHead } from "@/features/dashboard/page-head";

export const Route = createFileRoute("/clinic/subscription")({
  head: () => dashboardHead("اشتراک کلینیک", "وضعیت خصوصی اشتراک کلینیک در روانچک."),
  component: ClinicSubscriptionPage,
});
