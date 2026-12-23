import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { dashboardConfig } from "@/config/dashboard";
import { djangoRequest, DjangoHttpError } from "@/lib/django-api";
import type { DashboardPreviewState } from "@/types/dashboard";
import { z } from "zod";
import {
  SubscriptionApiError,
  type SubscriptionApi,
  type TransactionQuery,
} from "@/types/subscription";

const notConnected = () =>
  Promise.reject(
    new SubscriptionApiError(
      "unavailable",
      "سرویس اشتراک و پرداخت هنوز متصل نشده است. اطلاعات واقعی پس از اتصال سرویس روانچک نمایش داده می‌شود.",
    ),
  );
// Production fails closed. Preview fixtures are never imported on this path.
export const unconnectedSubscriptionApi: SubscriptionApi = {
  getOverview: notConnected,
  listPlans: notConnected,
  getCheckoutQuote: notConnected,
  applyDiscount: notConnected,
  requestPaymentSession: notConnected,
  completeDevelopmentPayment: notConnected,
  getPaymentResult: notConnected,
  listTransactions: notConnected,
  getTransaction: notConnected,
};
const money = z.object({
  amount: z.number().int().nonnegative(),
  currency: z.enum(["IRT", "IRR"]),
});
const capabilities = z.object({
  canCreateAssessment: z.boolean(),
  canRegisterPatient: z.boolean(),
  canEditPatient: z.boolean(),
  canUploadDocuments: z.boolean(),
  canViewResults: z.boolean(),
  canDownloadAnalysisPdf: z.boolean(),
  canCompareResults: z.boolean(),
  canPurchaseSubscription: z.boolean(),
  canRenewSubscription: z.boolean(),
  canAccessSupport: z.boolean(),
});
const plan = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  durationLabel: z.string(),
  accountType: z.enum(["individual", "clinic", "clinicMember"]),
  price: money.nullable(),
  originalPrice: money.nullable(),
  promotionalLabel: z.string().nullable(),
  features: z.array(z.string()),
  available: z.boolean(),
  displayOrder: z.number(),
  recommended: z.boolean(),
  current: z.boolean(),
  discountEligible: z.boolean(),
});
const overview = z.object({
  current: z.object({
    plan: plan.nullable(),
    accountType: z.enum(["individual", "clinic", "clinicMember"]),
    accountTypeLabel: z.string(),
    status: z.enum(["active", "none", "expired", "expiredGrace", "expiredClosed"]),
    activatedAt: z.string().nullable(),
    expiresAt: z.string().nullable(),
    resultAccessEndsAt: z.string().nullable(),
    remainingDays: z.number().nullable(),
    progressPercent: z.number().nullable(),
    accessMessage: z.string().nullable(),
    features: z.array(z.string()),
    capabilities,
  }),
  history: z.array(
    z.object({
      id: z.string(),
      planName: z.string(),
      activatedAt: z.string(),
      expiresAt: z.string(),
      status: z.enum(["expired", "active"]),
      transactionReference: z.string().nullable(),
    }),
  ),
});
const catalog = z.object({
  plans: z.array(plan),
  individualFeatures: z.array(z.string()),
  clinicFeatures: z.array(z.string()),
  comparison: z.array(
    z.object({ label: z.string(), individual: z.boolean(), clinic: z.boolean() }),
  ),
});
const quote = z.object({
  id: z.string(),
  planId: z.string(),
  baseAmount: money,
  discountAmount: money.nullable(),
  payableAmount: money,
  discountCode: z.string().nullable(),
  paymentAvailable: z.boolean(),
  paymentUnavailableReason: z.string().nullable(),
  notices: z.array(z.string()),
});
const discountResponse = z.object({
  status: z.enum(["applied", "invalid", "expired", "notApplicable", "usageLimit", "unavailable"]),
  message: z.string(),
  quote: quote.nullable(),
});
const transactionSchema = z.object({
  id: z.string(),
  planId: z.string(),
  planName: z.string(),
  paidAt: z.string().nullable(),
  originalAmount: money,
  discountAmount: money.nullable(),
  finalAmount: money.nullable(),
  status: z.enum(["success", "failed", "pending", "cancelled"]),
  paymentReference: z.string().nullable(),
});
const transactionPage = z.object({
  items: z.array(transactionSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
  filters: z.object({ plans: z.array(z.object({ id: z.string(), name: z.string() })) }),
});
async function request<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  try {
    return schema.parse(await djangoRequest(path, init));
  } catch (error) {
    const kind =
      error instanceof DjangoHttpError && error.status === 403
        ? "denied"
        : error instanceof DjangoHttpError && error.status === 404
          ? "notFound"
          : error instanceof DjangoHttpError && error.status === 503
            ? "paymentUnavailable"
            : "unavailable";
    throw new SubscriptionApiError(
      kind,
      kind === "paymentUnavailable"
        ? "درگاه پرداخت در دسترس نیست."
        : "دریافت اطلاعات اشتراک ممکن نشد.",
    );
  }
}
export const djangoSubscriptionApi: SubscriptionApi = {
  getOverview: () => request("/api/v1/subscriptions/overview/", overview),
  listPlans: () => request("/api/v1/subscriptions/plans/", catalog),
  getCheckoutQuote: (planId) =>
    request("/api/v1/subscriptions/quotes/" + encodeURIComponent(planId) + "/", quote),
  applyDiscount: (planId, code) =>
    request("/api/v1/subscriptions/discounts/apply/", discountResponse, {
      method: "POST",
      body: JSON.stringify({ planId, code }),
    }),
  requestPaymentSession: async (quoteId) => {
    try {
      return await request(
        "/api/v1/subscriptions/payments/session/",
        z.object({
          orderId: z.string(),
          status: z.enum(["ready", "unavailable"]),
          destination: z.string().nullable(),
          message: z.string().nullable(),
        }),
        { method: "POST", body: JSON.stringify({ quoteId }) },
      );
    } catch (error) {
      if (error instanceof SubscriptionApiError && error.kind === "unavailable") {
        throw new SubscriptionApiError("paymentUnavailable", "درگاه پرداخت در دسترس نیست.");
      }
      throw error;
    }
  },
  completeDevelopmentPayment: (reference, outcome) =>
    request(
      "/api/v1/subscriptions/payments/development/" + encodeURIComponent(reference) + "/complete/",
      z.object({
        reference: z.string(),
        status: z.enum(["success", "failed", "pending", "cancelled"]),
        amount: money.nullable(),
        planName: z.string().nullable(),
        paidAt: z.string().nullable(),
        activationMessage: z.string().nullable(),
        reason: z.string().nullable(),
        developmentSimulationAvailable: z.boolean(),
      }),
      { method: "POST", body: JSON.stringify({ outcome }) },
    ),
  getPaymentResult: (reference) =>
    request(
      "/api/v1/subscriptions/payments/results/" + encodeURIComponent(reference) + "/",
      z.object({
        reference: z.string(),
        status: z.enum(["success", "failed", "pending", "cancelled"]),
        amount: money.nullable(),
        planName: z.string().nullable(),
        paidAt: z.string().nullable(),
        activationMessage: z.string().nullable(),
        reason: z.string().nullable(),
        developmentSimulationAvailable: z.boolean(),
      }),
    ),
  listTransactions: (query) => {
    const params = new URLSearchParams({
      page: String(query.page),
      status: query.status,
      sort: query.sort,
    });
    for (const [key, value] of [
      ["search", query.search],
      ["plan", query.plan],
      ["from", query.from],
      ["to", query.to],
    ] as const)
      if (value) params.set(key, value);
    return request("/api/v1/transactions/?" + params, transactionPage);
  },
  getTransaction: (id) =>
    request(
      "/api/v1/transactions/" + encodeURIComponent(id) + "/",
      transactionSchema.extend({
        orderId: z.string(),
        trackingNumber: z.string().nullable(),
        verificationStatus: z.enum(["verified", "pending", "failed", "cancelled"]),
      }),
    ),
};
export async function subscriptionApi(preview = dashboardConfig.preview): Promise<SubscriptionApi> {
  if (!import.meta.env.DEV || !preview) return djangoSubscriptionApi;
  const { previewSubscriptionApi } = await import("@/mocks/subscription");
  return previewSubscriptionApi;
}
const base = { retry: false, gcTime: 5 * 60_000 } as const;
export const subscriptionQueries = {
  overview: (previewState: DashboardPreviewState = "populated") =>
    queryOptions({
      ...base,
      queryKey: ["subscription", "overview", dashboardConfig.preview ? previewState : "live"],
      queryFn: async () => {
        const data = await (await subscriptionApi()).getOverview();
        if (!dashboardConfig.preview) return data;
        const scenario =
          previewState === "clinic"
            ? "clinic"
            : previewState === "noSubscription"
              ? "none"
              : previewState === "expired"
                ? "expiredGrace"
                : previewState === "expiredClosed"
                  ? "expiredClosed"
                  : "active";
        if (!import.meta.env.DEV || scenario === "active") return data;
        const { subscriptionScenario } = await import("@/mocks/subscription");
        return { ...data, current: subscriptionScenario(scenario) };
      },
    }),
  plans: () =>
    queryOptions({
      ...base,
      queryKey: ["subscription", "plans"],
      queryFn: async () => (await subscriptionApi()).listPlans(),
    }),
  quote: (planId: string) =>
    queryOptions({
      ...base,
      queryKey: ["subscription", "quote", planId],
      queryFn: async () => (await subscriptionApi()).getCheckoutQuote(planId),
    }),
  paymentResult: (reference: string) =>
    queryOptions({
      ...base,
      queryKey: ["subscription", "payment-result", reference],
      queryFn: async () => (await subscriptionApi()).getPaymentResult(reference),
    }),
  transactions: (query: TransactionQuery) =>
    queryOptions({
      ...base,
      queryKey: ["subscription", "transactions", query],
      queryFn: async () => (await subscriptionApi()).listTransactions(query),
      placeholderData: keepPreviousData,
    }),
  transaction: (id: string) =>
    queryOptions({
      ...base,
      queryKey: ["subscription", "transaction", id],
      queryFn: async () => (await subscriptionApi()).getTransaction(id),
    }),
};
