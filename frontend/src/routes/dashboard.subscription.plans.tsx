import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { dashboardHead } from "@/features/dashboard/page-head";
import { SubscriptionPlansPage } from "@/features/subscriptions/plans";
import { text } from "@/features/workspace/search";

export const Route = createFileRoute("/dashboard/subscription/plans")({
  validateSearch: (s: { plan?: string } & SearchSchemaInput) => ({ plan: text(s.plan) }),
  head: () =>
    dashboardHead("انتخاب اشتراک", "انتخاب و تمدید اشتراک فردی یا کلینیک در حساب حرفه‌ای روانچک."),
  component: SubscriptionPlansPage,
});
