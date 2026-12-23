import { createFileRoute } from "@tanstack/react-router";
import { dashboardHead } from "@/features/dashboard/page-head";
import { SubscriptionOverviewPage } from "@/features/subscriptions/overview";

export const Route = createFileRoute("/dashboard/subscription/")({
  head: () =>
    dashboardHead("اشتراک من", "مدیریت اشتراک، بررسی اعتبار و تمدید دسترسی به خدمات روانچک."),
  component: SubscriptionOverviewPage,
});
