import { describe, expect, it, vi } from "vitest";
import { moneyLabel } from "@/features/subscriptions/components";
import { previewSubscriptionApi, subscriptionScenario } from "@/mocks/subscription";
import { djangoSubscriptionApi, subscriptionApi } from "@/services/subscription-api";
import type { TransactionQuery } from "@/types/subscription";

const baseQuery: TransactionQuery = {
  search: "",
  status: "all",
  plan: "",
  from: "",
  to: "",
  sort: "recent",
  page: 1,
};
describe("Phase 4 subscription boundaries", () => {
  it("production fails closed instead of loading financial preview fixtures", async () => {
    const api = await subscriptionApi(false);
    await expect(api.getOverview()).rejects.toMatchObject({ kind: "unavailable" });
    await expect(api.requestPaymentSession("quote-demo-3m")).rejects.toMatchObject({
      kind: "paymentUnavailable",
    });
  });
  it("provides exactly four individual plans and one clinic plan", async () => {
    const catalog = await previewSubscriptionApi.listPlans();
    expect(catalog.plans).toHaveLength(5);
    expect(catalog.plans.filter((plan) => plan.accountType === "individual")).toHaveLength(4);
    expect(catalog.plans.filter((plan) => plan.accountType === "clinic")).toHaveLength(1);
    expect(catalog.plans.map((plan) => plan.id)).toEqual([
      "individual-1m",
      "individual-2m",
      "individual-3m",
      "individual-6m",
      "clinic-1m",
    ]);
  });
  it("keeps a missing price unavailable rather than treating it as zero or free", async () => {
    const catalog = await previewSubscriptionApi.listPlans();
    const sixMonths = catalog.plans.find((plan) => plan.id === "individual-6m");
    expect(sixMonths?.price).toBeNull();
    expect(moneyLabel(sixMonths?.price ?? null, "قیمت به‌زودی اعلام می‌شود")).toBe(
      "قیمت به‌زودی اعلام می‌شود",
    );
    await expect(previewSubscriptionApi.getCheckoutQuote("individual-6m")).rejects.toMatchObject({
      kind: "quoteUnavailable",
    });
  });
  it("formats only the supplied currency unit without converting it", () => {
    expect(moneyLabel({ amount: 2_090_000, currency: "IRT" })).toBe("۲٬۰۹۰٬۰۰۰ تومان");
    expect(moneyLabel({ amount: 20_900_000, currency: "IRR" })).toBe("۲۰٬۹۰۰٬۰۰۰ ریال");
  });
  it("uses the complete backend-shaped discount quote instead of calculating a total", async () => {
    const response = await previewSubscriptionApi.applyDiscount("individual-3m", "DEMO-VALID");
    expect(response.status).toBe("applied");
    expect(response.quote).toMatchObject({
      baseAmount: { amount: 2_090_000, currency: "IRT" },
      discountAmount: { amount: 209_000, currency: "IRT" },
      payableAmount: { amount: 1_881_000, currency: "IRT" },
      discountCode: "DEMO-VALID",
    });
  });
  it("posts production discount checks to Django and accepts only its signed quote response", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            status: "applied",
            message: "کد اعمال شد",
            quote: {
              id: "signed-quote",
              planId: "17",
              baseAmount: { amount: 1000, currency: "IRT" },
              discountAmount: { amount: 100, currency: "IRT" },
              payableAmount: { amount: 900, currency: "IRT" },
              discountCode: "SAVE10",
              paymentAvailable: false,
              paymentUnavailableReason: "unavailable",
              notices: [],
            },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);
    try {
      const response = await djangoSubscriptionApi.applyDiscount("17", "save10");
      expect(response.status).toBe("applied");
      expect(response.quote?.id).toBe("signed-quote");
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/v1/subscriptions/discounts/apply/",
        expect.objectContaining({ method: "POST" }),
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("represents every confirmed discount response state without accepting unknown codes", async () => {
    const expectations = [
      ["DEMO-INVALID", "invalid"],
      ["DEMO-EXPIRED", "expired"],
      ["DEMO-LIMIT", "usageLimit"],
      ["DEMO-UNAVAILABLE", "unavailable"],
      ["DEMO-INAPPLICABLE", "notApplicable"],
      ["NOT-A-REAL-CODE", "invalid"],
    ] as const;
    for (const [code, status] of expectations) {
      const response = await previewSubscriptionApi.applyDiscount("individual-3m", code);
      expect(response.status).toBe(status);
      expect(response.quote).toBeNull();
    }
  });
  it("never exposes a working payment session in preview", async () => {
    await expect(
      previewSubscriptionApi.requestPaymentSession("quote-demo-3m"),
    ).rejects.toMatchObject({
      kind: "paymentUnavailable",
    });
  });
  it("does not equate pending payment with successful activation", async () => {
    const result = await previewSubscriptionApi.getPaymentResult("pending");
    expect(result.status).toBe("pending");
    expect(result.activationMessage).toContain("تغییر نمی‌کند");
  });
  it("uses supplied capabilities for expired, closed, clinic and no-subscription states", () => {
    const grace = subscriptionScenario("expiredGrace").capabilities;
    expect(grace.canCreateAssessment).toBe(false);
    expect(grace.canViewResults).toBe(true);
    expect(grace.canDownloadAnalysisPdf).toBe(true);
    const closed = subscriptionScenario("expiredClosed").capabilities;
    expect(closed.canViewResults).toBe(false);
    expect(closed.canDownloadAnalysisPdf).toBe(false);
    expect(closed.canRenewSubscription).toBe(true);
    const clinic = subscriptionScenario("clinic").capabilities;
    expect(clinic.canPurchaseSubscription).toBe(false);
    expect(clinic.canRenewSubscription).toBe(false);
    expect(subscriptionScenario("none").capabilities.canCreateAssessment).toBe(false);
  });
  it("filters transactions by status and plan", async () => {
    const result = await previewSubscriptionApi.listTransactions({
      ...baseQuery,
      status: "success",
      plan: "individual-3m",
    });
    expect(result.total).toBe(2);
    expect(
      result.items.every((item) => item.status === "success" && item.planId === "individual-3m"),
    ).toBe(true);
  });
  it("paginates twelve transaction fixtures into three pages", async () => {
    const first = await previewSubscriptionApi.listTransactions(baseQuery);
    const second = await previewSubscriptionApi.listTransactions({ ...baseQuery, page: 2 });
    const third = await previewSubscriptionApi.listTransactions({ ...baseQuery, page: 3 });
    expect(first.total).toBe(12);
    expect(first.items).toHaveLength(5);
    expect(second.items).toHaveLength(5);
    expect(third.items).toHaveLength(2);
  });
  it("searches by the exact demonstration payment reference", async () => {
    const result = await previewSubscriptionApi.listTransactions({
      ...baseQuery,
      search: "RC-DEMO-10001",
    });
    expect(result.total).toBe(1);
    expect(result.items[0]?.id).toBe("tx-2012");
  });
});
