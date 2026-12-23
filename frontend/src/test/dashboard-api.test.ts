import { afterEach, describe, expect, it, vi } from "vitest";
import { createDashboardConfig } from "@/config/dashboard";
import { dashboardOverviewOptions, requestDashboardOverview } from "@/services/dashboard-api";
import { dashboardPreview } from "@/mocks/dashboard";
import { dashboardOverviewSchema } from "@/types/dashboard";
import { previewOverview } from "@/features/dashboard/preview-state";

afterEach(() => vi.unstubAllGlobals());
describe("Dashboard privacy and API boundaries", () => {
  it("never enables synthetic dashboard data in production", () => {
    expect(createDashboardConfig(false, "true", "", "").preview).toBe(false);
  });
  it("requires the explicit development preview flag", () => {
    expect(createDashboardConfig(true, undefined, "", "").preview).toBe(false);
    expect(createDashboardConfig(true, "true", "", "").preview).toBe(true);
  });
  it("does not make requests to invented endpoints", async () => {
    const fetcher = vi.fn();
    await expect(
      requestDashboardOverview(
        { preview: false, baseUrl: "", overviewPath: "" },
        undefined,
        fetcher,
      ),
    ).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("propagates request failures without a fixture fallback", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response("", { status: 503 }));
    await expect(
      requestDashboardOverview(
        { preview: false, baseUrl: "https://api.example.test", overviewPath: "/owner-configured" },
        undefined,
        fetcher,
      ),
    ).rejects.toThrow();
  });
  it("retains loader data through hydration instead of immediately garbage-collecting it", () => {
    expect(dashboardOverviewOptions().gcTime).not.toBe(0);
    expect(dashboardOverviewOptions().staleTime).toBeGreaterThan(0);
  });
  it("rejects cross-origin content endpoints", async () => {
    const fetcher = vi.fn();
    await expect(
      requestDashboardOverview(
        {
          preview: false,
          baseUrl: "https://api.example.test",
          overviewPath: "https://another.example.test/private",
        },
        undefined,
        fetcher,
      ),
    ).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("preserves unknown values as null, not zero", () => {
    const parsed = dashboardOverviewSchema.parse({
      ...dashboardPreview,
      statistics: { ...dashboardPreview.statistics, completed: null },
    });
    expect(parsed.statistics.completed).toBeNull();
  });
  it("does not change backend capabilities or status from dates", () => {
    const oldDates = {
      ...dashboardPreview,
      subscription: { ...dashboardPreview.subscription, expiresAt: "2000-01-01T00:00:00Z" },
    };
    const result = previewOverview(oldDates, "populated");
    expect(result.capabilities.canAssign).toBe(true);
    expect(result.subscription.status).toBe("active");
  });
  it("does not expose completed or expired fixture links as reusable", () => {
    const inactive = dashboardPreview.assignments.filter((item) => item.status !== "pending");
    expect(inactive).toHaveLength(3);
    expect(inactive.every((item) => item.url === null && !item.capabilities.canCopy)).toBe(true);
  });
});
