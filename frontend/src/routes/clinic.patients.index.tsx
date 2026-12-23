import { createFileRoute } from "@tanstack/react-router";
import { ClinicPatientsPage } from "@/features/clinic/patients";
import { patientSearch, type SearchInput } from "@/features/clinic/search";
import { dashboardHead } from "@/features/dashboard/page-head";
import type { ClinicPatientQuery } from "@/types/clinic";

export const Route = createFileRoute("/clinic/patients/")({
  validateSearch: (s: SearchInput<ClinicPatientQuery>) => patientSearch(s),
  head: () => dashboardHead("مراجعین کلینیک", "فهرست خصوصی و فقط‌خواندنی مراجعین کلینیک."),
  component: ClinicPatientsPage,
});
