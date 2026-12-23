import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { dashboardHead } from "@/features/dashboard/page-head";
import { TransactionsPage } from "@/features/subscriptions/transactions";
import { isoDay, pageNumber, pick, text } from "@/features/workspace/search";

export const Route = createFileRoute("/dashboard/transactions/")({
  validateSearch: (
    s: {
      q?: string;
      status?: string;
      plan?: string;
      from?: string;
      to?: string;
      sort?: string;
      page?: number;
    } & SearchSchemaInput,
  ) => ({
    q: text(s.q),
    status: pick(s.status, ["all", "success", "failed", "pending", "cancelled"] as const, "all"),
    plan: text(s.plan),
    from: isoDay(s.from),
    to: isoDay(s.to),
    sort: pick(s.sort, ["recent", "oldest", "amountAsc", "amountDesc"] as const, "recent"),
    page: pageNumber(s.page),
  }),
  head: () => dashboardHead("تاریخچه تراکنش‌ها", "سوابق خرید و وضعیت پرداخت‌های حساب روانچک."),
  component: TransactionsPage,
});
