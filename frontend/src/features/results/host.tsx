import { createContext, useContext } from "react";
import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import type { AccountRole } from "@/features/shell/role";
import { resultsApi } from "@/services/results-api";
import type { ResultsApi } from "@/types/results";

/**
 * Where the shared report renderer, answers list, PDF action and comparison view get their
 * data and links. One host per role shell keeps a single clinical report system while each
 * role reads only what Django scoped for it. Presentation wiring only, never authorization.
 */
export interface ResultsHost {
  role: AccountRole;
  /** Cache prefix; role scopes never share cached clinical data. */
  key: readonly string[];
  api: () => Promise<
    Pick<ResultsApi, "getReport" | "listAnswers" | "getComparison" | "downloadPdf">
  >;
  links: {
    results: string;
    resultsLabel: string;
    result: string;
    patient: string;
    /** Subscription renewal destination, or null when this role has no purchase flow. */
    renew: string | null;
  };
}
export const psychologistResultsHost: ResultsHost = {
  role: "psychologist",
  key: ["results"],
  api: () => resultsApi(),
  links: {
    results: "/dashboard/results",
    resultsLabel: "نتایج و تحلیل‌ها",
    result: "/dashboard/results/$id",
    patient: "/dashboard/patients/$id",
    renew: "/dashboard/subscription/plans",
  },
};
export const ResultsHostContext = createContext<ResultsHost>(psychologistResultsHost);
export const useResultsHost = () => useContext(ResultsHostContext);

// Reports stay in memory only (short gcTime, never persisted).
const base = { retry: false, gcTime: 2 * 60_000 } as const;
export const hostQueries = (host: ResultsHost) => ({
  report: (id: string) =>
    queryOptions({
      ...base,
      queryKey: [...host.key, "report", id],
      queryFn: async () => (await host.api()).getReport(id),
    }),
  answers: (id: string, q: { search: string; page: number }) =>
    queryOptions({
      ...base,
      queryKey: [...host.key, "answers", id, q],
      queryFn: async () => (await host.api()).listAnswers(id, q),
      placeholderData: keepPreviousData,
    }),
  comparison: (patientId: string) =>
    queryOptions({
      ...base,
      queryKey: [...host.key, "comparison", patientId],
      queryFn: async () => (await host.api()).getComparison(patientId),
    }),
});
