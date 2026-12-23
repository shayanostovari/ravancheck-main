import { createContext, useContext } from "react";
import type { DashboardOverview, DashboardPreviewState } from "@/types/dashboard";
import type { SubscriptionOverview } from "@/types/subscription";
export interface DashboardContextValue {
  data: DashboardOverview;
  subscription: SubscriptionOverview;
  state: DashboardPreviewState;
  openFeature: (name: string, detail?: string) => void;
  resetPreview: () => void;
}
export const DashboardContext = createContext<DashboardContextValue | null>(null);
export function useDashboard() {
  const context = useContext(DashboardContext);
  if (!context) throw new Error("Dashboard context is required");
  return context;
}
