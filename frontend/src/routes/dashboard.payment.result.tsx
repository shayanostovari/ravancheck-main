import { createFileRoute, type SearchSchemaInput } from "@tanstack/react-router";
import { dashboardHead } from "@/features/dashboard/page-head";
import { PaymentResultPage } from "@/features/subscriptions/payment-result";
import { pick } from "@/features/workspace/search";

export const Route = createFileRoute("/dashboard/payment/result")({
  // `reference` is Django's opaque result key. It only says which result to ask Django for:
  // the payment status itself always comes from the service answer, never from the address.
  // `scenario` selects a synthetic result in the development preview and is ignored otherwise.
  validateSearch: (s: { scenario?: string; reference?: string } & SearchSchemaInput) => ({
    scenario: pick(s.scenario, ["success", "failed", "pending", "cancelled"] as const, "success"),
    ...(typeof s.reference === "string" && s.reference
      ? { reference: s.reference.slice(0, 200) }
      : {}),
  }),
  head: () => dashboardHead("نتیجه پرداخت", "نمایش نتیجه تأییدشده پرداخت اشتراک در حساب روانچک."),
  component: PaymentResultPage,
});
