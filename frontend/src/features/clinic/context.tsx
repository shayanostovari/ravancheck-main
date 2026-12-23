import { createContext, useContext } from "react";
import type { ClinicPreviewScenario } from "@/types/clinic";
import type { ClinicOverview } from "./adapter";

export interface ClinicContextValue {
  /** Clinic identity, manager, capabilities and subscription exactly as Django scoped them. */
  overview: ClinicOverview;
  /** Development preview scenario only; never an authorization input. */
  scenario: ClinicPreviewScenario;
  resetPreview: () => void;
  notify: (title: string, detail: string) => void;
}
export const ClinicContext = createContext<ClinicContextValue | null>(null);
export function useClinic() {
  const context = useContext(ClinicContext);
  if (!context) throw new Error("Clinic context is required");
  return context;
}
