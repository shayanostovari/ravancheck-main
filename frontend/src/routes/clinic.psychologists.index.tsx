import { createFileRoute } from "@tanstack/react-router";
import { ClinicPsychologistsPage } from "@/features/clinic/psychologists";
import { psychologistSearch, type SearchInput } from "@/features/clinic/search";
import { dashboardHead } from "@/features/dashboard/page-head";
import type { ClinicPsychologistQuery } from "@/types/clinic";

export const Route = createFileRoute("/clinic/psychologists/")({
  validateSearch: (s: SearchInput<ClinicPsychologistQuery>) => psychologistSearch(s),
  head: () => dashboardHead("روان‌شناسان کلینیک", "فهرست خصوصی روان‌شناسان عضو کلینیک."),
  component: ClinicPsychologistsPage,
});
