import { createContext, useContext, type ComponentType, type ReactNode } from "react";
import { ScenarioGate } from "@/features/workspace/ui";
import { accountApi, accountQueries, type AccountQueries } from "@/services/account-api";
import { supportApi, supportQueries, type SupportQueries } from "@/services/support-api";
import type { AccountApi } from "@/types/account";
import type { SupportApi } from "@/types/support";
import type { AccountRole } from "./role";

/**
 * Role-aware presentation scope for shared account pages (settings, support).
 * It only selects which shell, paths and data provider a shared screen uses; it is never
 * authorization. Django decides the real role and rejects every out-of-scope request.
 */
export interface AppScope {
  role: AccountRole;
  home: { label: string; to: string };
  Gate: ComponentType<{ label: string; requires?: "support"; children: ReactNode }>;
  /** Preview-only "first use" scenario flag; always false in production. */
  previewEmpty: boolean;
  account: { api: () => Promise<AccountApi>; queries: AccountQueries; scenarioSwitch: boolean };
  support: { api: () => Promise<SupportApi>; queries: SupportQueries };
  paths: {
    settingsProfile: string;
    settingsSecurity: string;
    /** Personal report branding is psychologist-only; null hides the tab. */
    settingsBranding: string | null;
    support: string;
    supportNew: string;
    supportTicket: string;
  };
}
export const psychologistScope: AppScope = {
  role: "psychologist",
  home: { label: "داشبورد", to: "/dashboard" },
  Gate: ScenarioGate,
  previewEmpty: false,
  account: { api: () => accountApi(), queries: accountQueries, scenarioSwitch: true },
  support: { api: () => supportApi(), queries: supportQueries },
  paths: {
    settingsProfile: "/dashboard/settings/profile",
    settingsSecurity: "/dashboard/settings/security",
    settingsBranding: "/dashboard/settings/branding",
    support: "/dashboard/support",
    supportNew: "/dashboard/support/new",
    supportTicket: "/dashboard/support/$id",
  },
};
export const AppScopeContext = createContext<AppScope>(psychologistScope);
export const useAppScope = () => useContext(AppScopeContext);
