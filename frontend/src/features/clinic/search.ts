import type { SearchSchemaInput } from "@tanstack/react-router";
import { isoDay, pageNumber, pick, text } from "@/features/workspace/search";
import type {
  ClinicAssignmentQuery,
  ClinicPatientQuery,
  ClinicPsychologistQuery,
  ClinicResultQuery,
} from "@/types/clinic";

// Tolerant URL search parsers for clinic lists; unknown values fall back to defaults.
export type SearchInput<T> = {
  [K in keyof T]?: T[K] extends number ? number : string;
} & SearchSchemaInput;
type Raw = Record<string, unknown>;

export const psychologistSearch = (s: Raw): ClinicPsychologistQuery => ({
  search: text(s["search"]),
  status: pick(s["status"], ["all", "active", "inactive", "pending"] as const, "all"),
  page: pageNumber(s["page"]),
});
export const patientSearch = (s: Raw): ClinicPatientQuery => ({
  search: text(s["search"]),
  psychologist: text(s["psychologist"]),
  from: isoDay(s["from"]),
  to: isoDay(s["to"]),
  sort: pick(s["sort"], ["recent", "name", "activity"] as const, "recent"),
  page: pageNumber(s["page"]),
});
export const assignmentSearch = (s: Raw): ClinicAssignmentQuery => ({
  search: text(s["search"]),
  psychologist: text(s["psychologist"]),
  assessment: text(s["assessment"]),
  patient: text(s["patient"]),
  status: pick(s["status"], ["all", "pending", "completed", "expired"] as const, "all"),
  from: isoDay(s["from"]),
  to: isoDay(s["to"]),
  sort: pick(s["sort"], ["recent", "oldest", "expires"] as const, "recent"),
  page: pageNumber(s["page"]),
});
export const resultSearch = (s: Raw): ClinicResultQuery => ({
  search: text(s["search"]),
  psychologist: text(s["psychologist"]),
  patient: text(s["patient"]),
  assessment: text(s["assessment"]),
  status: pick(
    s["status"],
    ["all", "ready", "processing", "unavailable", "failed"] as const,
    "all",
  ),
  from: isoDay(s["from"]),
  to: isoDay(s["to"]),
  sort: pick(s["sort"], ["recent", "oldest", "patient"] as const, "recent"),
  page: pageNumber(s["page"]),
});
