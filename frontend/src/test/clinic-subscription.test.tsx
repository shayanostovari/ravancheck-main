import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { readdirSync, readFileSync } from "node:fs";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { normalizeClinicOverview } from "@/features/clinic/adapter";
import { ClinicContext } from "@/features/clinic/context";
import {
  CLINIC_SUBSCRIPTION_ADMIN_NOTE,
  ClinicSubscriptionPage,
} from "@/features/clinic/subscription";
import { previewClinicApi, setClinicPreviewScenario } from "@/mocks/clinic";
import type { ClinicPreviewScenario } from "@/types/clinic";

// Business rule: clinic subscriptions are activated and renewed only by RavanCheck
// administration in Django Admin; the manager's page is information only.
const load = async (scenario: ClinicPreviewScenario) => {
  setClinicPreviewScenario(scenario);
  return normalizeClinicOverview(await previewClinicApi.getOverview());
};
async function show(scenario: ClinicPreviewScenario) {
  const overview = await load(scenario);
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <ClinicContext.Provider
          value={{ overview, scenario, resetPreview: () => {}, notify: () => {} }}
        >
          <ClinicSubscriptionPage />
        </ClinicContext.Provider>
      ),
    }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(<RouterProvider router={router as never} />);
  await screen.findByRole("heading", { name: "اشتراک کلینیک", level: 1 });
  return overview;
}
const BILLING_WORDS = /خرید اشتراک|تمدید اشتراک کلینیک$|پرداخت آنلاین$|سوابق پرداخت|تراکنش/;
afterEach(() => {
  cleanup();
  setClinicPreviewScenario("populated");
});

describe("Clinic subscription is managed by RavanCheck administration", () => {
  it("never offers purchase, payment, renewal or transactions in any subscription state", async () => {
    for (const scenario of ["populated", "expired", "noSubscription", "fewerMembers"] as const) {
      await show(scenario);
      expect(screen.queryAllByRole("button")).toHaveLength(0);
      expect(screen.queryByText(BILLING_WORDS)).toBeNull();
      for (const link of screen.queryAllByRole("link")) {
        expect(link.getAttribute("href")).not.toMatch(/plans|payment|transactions|checkout/);
      }
      cleanup();
    }
  });

  it("drops purchase, renewal and transaction capabilities even if the backend sends them", async () => {
    setClinicPreviewScenario("expired");
    const raw = structuredClone(await previewClinicApi.getOverview()) as {
      capabilities: Record<string, unknown>;
    };
    Object.assign(raw.capabilities, {
      canPurchaseSubscription: true,
      canRenewSubscription: true,
      canViewTransactions: true,
    });
    const caps = normalizeClinicOverview(raw).capabilities as Record<string, unknown>;
    expect(caps["canPurchaseSubscription"]).toBeUndefined();
    expect(caps["canRenewSubscription"]).toBeUndefined();
    expect(caps["canViewTransactions"]).toBeUndefined();
  });

  it("shows the active subscription's name, dates, seats, four psychologists and the manager", async () => {
    const o = await show("populated");
    expect(o.subscription.status).toBe("active");
    expect(screen.getByRole("heading", { name: "اشتراک کلینیک", level: 2 })).toBeTruthy();
    expect(screen.getByText("اشتراک فعال")).toBeTruthy();
    expect(screen.getByText("تاریخ فعال‌سازی")).toBeTruthy();
    expect(screen.getByText("تاریخ پایان")).toBeTruthy();
    expect(screen.getAllByText("۴ حساب")).toHaveLength(2);
    expect(o.subscription.assignedPsychologists).toHaveLength(4);
    for (const p of o.subscription.assignedPsychologists)
      expect(screen.getByText(p.name)).toBeTruthy();
    expect(screen.getByText(o.manager.displayName)).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByText(CLINIC_SUBSCRIPTION_ADMIN_NOTE)).toBeTruthy();
  });

  it("explains on expiry that renewal is handled by RavanCheck administration", async () => {
    const o = await show("expired");
    expect(o.subscription.status).toBe("expired");
    expect(screen.getByText("اعتبار اشتراک کلینیک به پایان رسیده است")).toBeTruthy();
    expect(screen.getByText(new RegExp(CLINIC_SUBSCRIPTION_ADMIN_NOTE))).toBeTruthy();
  });

  it("explains a missing subscription the same way without inventing plan details", async () => {
    const o = await show("noSubscription");
    expect(o.subscription).toMatchObject({ status: "none", planName: null, includedSeats: null });
    expect(screen.getByText("برای این کلینیک اشتراک فعالی ثبت نشده است")).toBeTruthy();
    expect(screen.getByText(new RegExp(CLINIC_SUBSCRIPTION_ADMIN_NOTE))).toBeTruthy();
    expect(screen.queryByText("تاریخ پایان")).toBeNull();
  });

  it("lists fewer than four psychologists exactly as supplied", async () => {
    const o = await show("fewerMembers");
    expect(o.subscription.assignedPsychologists).toHaveLength(2);
    expect(o.subscription.includedSeats).toBe(4);
    expect(screen.getByText("۲ حساب")).toBeTruthy();
    expect(
      screen.getAllByRole("listitem").filter((li) => li.closest(".cl-sub-accounts")),
    ).toHaveLength(2);
  });

  it("has no clinic checkout, payment or transaction route", () => {
    const clinicRoutes = readdirSync("src/routes").filter((f) => f.startsWith("clinic."));
    expect(clinicRoutes.some((f) => /payment|transaction|checkout|plans/.test(f))).toBe(false);
    const source = readFileSync("src/features/clinic/subscription.tsx", "utf8");
    expect(source).not.toMatch(/subscriptionApi|notify\(|<Button/);
  });
});
