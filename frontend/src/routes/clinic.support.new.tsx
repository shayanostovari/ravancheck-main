import { createFileRoute } from "@tanstack/react-router";
import { dashboardHead } from "@/features/dashboard/page-head";
import { NewTicketPage } from "@/features/support/new-ticket";

export const Route = createFileRoute("/clinic/support/new")({
  head: () => dashboardHead("ثبت تیکت جدید", "ثبت درخواست پشتیبانی در حساب مدیر کلینیک."),
  component: NewTicketPage,
});
