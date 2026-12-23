import { queryOptions } from "@tanstack/react-query";
import { dashboardConfig, type DashboardConfig } from "@/config/dashboard";
import { djangoRequest } from "@/lib/django-api";
import {
  dashboardOverviewSchema,
  type DashboardApi,
  type DashboardOverview,
} from "@/types/dashboard";

export async function requestDashboardOverview(
  config: DashboardConfig,
  signal?: AbortSignal,
  transport: typeof fetch = fetch,
): Promise<DashboardOverview> {
  if (!config.baseUrl || !config.overviewPath)
    throw new Error(
      "سرویس حساب حرفه‌ای هنوز متصل نشده است. دسترسی واقعی پس از اتصال سرویس ورود فراهم می‌شود.",
    );
  const base = new URL(config.baseUrl);
  const url = new URL(config.overviewPath, base);
  if (!["https:", "http:"].includes(base.protocol) || url.origin !== base.origin)
    throw new Error("نشانی سرویس حساب معتبر نیست.");
  const response = await transport(url, {
    headers: { Accept: "application/json" },
    ...(signal ? { signal } : {}),
  });
  if (response.status === 401) throw new Error("برای مشاهده حساب، ورود معتبر لازم است.");
  if (response.status === 403) throw new Error("اجازه مشاهده این اطلاعات را ندارید.");
  if (!response.ok) throw new Error("دریافت اطلاعات حساب ممکن نشد. دوباره تلاش کنید.");
  const result = dashboardOverviewSchema.safeParse(await response.json());
  if (!result.success) throw new Error("اطلاعات دریافتی حساب قابل نمایش نیست.");
  return result.data;
}
export const dashboardApi: DashboardApi = {
  async getOverview(signal) {
    if (import.meta.env.DEV && dashboardConfig.preview) {
      const { dashboardPreview } = await import("@/mocks/dashboard");
      return dashboardOverviewSchema.parse(dashboardPreview);
    }
    const body = await djangoRequest("/api/v1/dashboard/overview/", signal ? { signal } : undefined);
    const result = dashboardOverviewSchema.safeParse(body);
    if (!result.success) throw new Error("اطلاعات دریافتی حساب قابل نمایش نیست.");
    return result.data;
  },
};
export const dashboardOverviewOptions = () =>
  queryOptions({
    queryKey: ["dashboard", "overview"],
    queryFn: ({ signal }) => dashboardApi.getOverview(signal),
    retry: false,
    staleTime: 60_000,
  });
