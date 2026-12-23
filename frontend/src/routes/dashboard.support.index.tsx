import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { dashboardHead } from "@/features/dashboard/page-head";
import { SupportPage } from "@/features/support/directory";
import { isoDay, pageNumber, pick, text } from "@/features/workspace/search";

export const Route = createFileRoute("/dashboard/support/")({
  validateSearch: (
    s: { q?: string; status?: string; category?: string; from?: string; to?: string; sort?: string; page?: number } & SearchSchemaInput,
  ) => ({
    q: text(s.q),
    status: pick(s.status, ["all", "open", "awaitingSupport", "awaitingUser", "closed"] as const, "all"),
    category: text(s.category),
    from: isoDay(s.from),
    to: isoDay(s.to),
    sort: pick(s.sort, ["recent", "oldest", "updated"] as const, "recent"),
    page: pageNumber(s.page),
  }),
  head: () => dashboardHead("پشتیبانی", "تیکت‌های پشتیبانی حساب روانچک."),
  component: SupportPage,
});
