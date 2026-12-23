import { createFileRoute } from "@tanstack/react-router";
import { ClinicAssignmentsPage } from "@/features/clinic/assignments";
import { assignmentSearch, type SearchInput } from "@/features/clinic/search";
import { dashboardHead } from "@/features/dashboard/page-head";
import type { ClinicAssignmentQuery } from "@/types/clinic";

export const Route = createFileRoute("/clinic/assignments/")({
  validateSearch: (s: SearchInput<ClinicAssignmentQuery>) => assignmentSearch(s),
  head: () => dashboardHead("آزمون‌های کلینیک", "فهرست خصوصی و فقط‌خواندنی آزمون‌های کلینیک."),
  component: ClinicAssignmentsPage,
});
