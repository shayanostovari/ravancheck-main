import { createFileRoute } from "@tanstack/react-router";
import { dashboardHead } from "@/features/dashboard/page-head";
import { TicketPage } from "@/features/support/ticket";

export const Route = createFileRoute("/clinic/support/$id")({
  head: () => dashboardHead("تیکت پشتیبانی", "گفتگوی خصوصی پشتیبانی در حساب مدیر کلینیک."),
  component: TicketPage,
});
