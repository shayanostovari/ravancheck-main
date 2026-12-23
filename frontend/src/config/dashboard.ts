import { previewEnabled } from "@/config/preview";
export interface DashboardConfig {
  preview: boolean;
  baseUrl: string;
  overviewPath: string;
}
export function createDashboardConfig(
  development: boolean,
  previewFlag: unknown,
  baseUrl: unknown,
  overviewPath: unknown,
  previewMode?: unknown,
): DashboardConfig {
  return {
    preview: previewEnabled(development, previewFlag, previewMode),
    baseUrl: typeof baseUrl === "string" ? baseUrl : "",
    overviewPath: typeof overviewPath === "string" ? overviewPath : "",
  };
}
export const dashboardConfig = createDashboardConfig(
  import.meta.env.DEV,
  import.meta.env["VITE_DASHBOARD_PREVIEW"],
  import.meta.env["VITE_API_BASE_URL"],
  import.meta.env["VITE_DASHBOARD_OVERVIEW_PATH"],
  import.meta.env["VITE_PREVIEW_MODE"],
);
