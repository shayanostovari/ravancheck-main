import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import {
  ArrowUpLeft,
  Ban,
  CheckCircle2,
  Clock3,
  CreditCard,
  LifeBuoy,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { dashboardConfig } from "@/config/dashboard";
import { useDashboard } from "@/features/dashboard/context";
import { PageSkeleton, ScenarioGate } from "@/features/workspace/ui";
import { subscriptionQueries } from "@/services/subscription-api";
import { subscriptionApi } from "@/services/subscription-api";
import type { PaymentResult, PaymentStatus } from "@/types/subscription";
import { FinancialErrorState, MoneyText, PersianDateTime } from "./components";

const route = getRouteApi("/dashboard/payment/result");
const titles: Record<PaymentStatus, string> = {
  success: "پرداخت با موفقیت انجام شد",
  failed: "پرداخت ناموفق بود",
  pending: "پرداخت در انتظار تأیید است",
  cancelled: "پرداخت لغو شد",
};
const descriptions: Record<PaymentStatus, string> = {
  success: "این وضعیت و اطلاعات زیر از پاسخ تأییدشده سرویس دریافت شده‌اند.",
  failed: "پرداخت تأیید نشده است؛ برای بررسی بیشتر می‌توانید با پشتیبانی در تماس باشید.",
  pending: "تا دریافت تأیید نهایی سرویس، این پرداخت موفق یا اشتراک فعال محسوب نمی‌شود.",
  cancelled: "فرایند پرداخت کامل نشده و اشتراکی از سمت این صفحه فعال نشده است.",
};
const scenarioLabels: Record<PaymentStatus, string> = {
  success: "موفق",
  failed: "ناموفق",
  pending: "در انتظار",
  cancelled: "لغوشده",
};
export function PaymentResultPage() {
  return (
    <ScenarioGate label="نتیجه پرداخت">
      <Result />
    </ScenarioGate>
  );
}
function Result() {
  const { scenario, reference } = route.useSearch();
  // Preview asks for a synthetic scenario; otherwise only Django's own reference is used.
  const key = dashboardConfig.preview ? scenario : reference;
  const query = useQuery({
    ...subscriptionQueries.paymentResult(key ?? ""),
    enabled: Boolean(key),
  });
  if (!key)
    return (
      <section className="ws-card sub-payment-result" role="alert">
        <div className="sub-result-body">
          <h1>نتیجه پرداختی برای نمایش مشخص نشده است</h1>
          <p className="sub-result-description">
            وضعیت پرداخت‌های خود را می‌توانید در تاریخچه تراکنش‌ها ببینید.
          </p>
          <Button asChild variant="outline">
            <Link to="/dashboard/transactions">تاریخچه تراکنش‌ها</Link>
          </Button>
        </div>
      </section>
    );
  if (query.isPending) return <PageSkeleton label="نتیجه پرداخت" />;
  return (
    <>
      {dashboardConfig.preview && (
        <nav className="sub-result-scenarios" aria-label="حالت‌های نمایشی نتیجه پرداخت">
          <span>سناریوی نمایشی:</span>
          {(Object.keys(scenarioLabels) as PaymentStatus[]).map((status) => (
            <Button
              key={status}
              asChild
              variant={status === scenario ? "default" : "ghost"}
              size="sm"
            >
              <Link to="/dashboard/payment/result" search={{ scenario: status }}>
                {scenarioLabels[status]}
              </Link>
            </Button>
          ))}
        </nav>
      )}
      {query.isError || !query.data ? (
        <FinancialErrorState error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <PaymentResultView result={query.data} />
      )}
    </>
  );
}
export function PaymentResultView({ result }: { result: PaymentResult }) {
  const { openFeature } = useDashboard();
  const queryClient = useQueryClient();
  const simulator = useMutation({
    mutationFn: async (outcome: "success" | "failed" | "cancelled") =>
      (await subscriptionApi()).completeDevelopmentPayment(result.reference, outcome),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ["subscription", "payment-result", result.reference],
      });
      await queryClient.invalidateQueries({ queryKey: ["subscription", "overview"] });
      await queryClient.invalidateQueries({ queryKey: ["subscription", "transactions"] });
    },
  });
  const Icon =
    result.status === "success"
      ? CheckCircle2
      : result.status === "failed"
        ? XCircle
        : result.status === "pending"
          ? Clock3
          : Ban;
  return (
    <section
      className={`ws-card sub-payment-result sub-result-${result.status}`}
      aria-labelledby="payment-result-title"
    >
      {dashboardConfig.preview && (
        <div className="sub-preview-notice" role="note">
          نمای نمونه · این اطلاعات ساختگی است و تراکنش واقعی یا فعال‌سازی اشتراکی انجام نشده است.
        </div>
      )}
      <div className="sub-result-body">
        <span className="sub-result-icon">
          <Icon aria-hidden="true" />
        </span>
        <div className="dash-today">نتیجه اعلام‌شده سرویس</div>
        <h1 id="payment-result-title">{titles[result.status]}</h1>
        <p className="sub-result-description">{descriptions[result.status]}</p>
        <dl className="sub-result-facts">
          <div>
            <dt>وضعیت پرداخت</dt>
            <dd>{scenarioLabels[result.status]}</dd>
          </div>
          <div>
            <dt>مبلغ تراکنش</dt>
            <dd>
              <MoneyText value={result.amount} />
            </dd>
          </div>
          <div>
            <dt>نام اشتراک</dt>
            <dd>{result.planName ?? "—"}</dd>
          </div>
          <div>
            <dt>مرجع تراکنش</dt>
            <dd>
              <bdi dir="ltr" className="sub-identifier">
                {result.reference}
              </bdi>
            </dd>
          </div>
          <div>
            <dt>تاریخ پرداخت</dt>
            <dd>
              <PersianDateTime value={result.paidAt} />
            </dd>
          </div>
        </dl>
        {result.activationMessage && (
          <p className="sub-activation-message">
            <CreditCard />
            {result.activationMessage}
          </p>
        )}
        {result.reason && <p className="sub-result-reason">{result.reason}</p>}
        {import.meta.env.DEV &&
          !dashboardConfig.preview &&
          result.developmentSimulationAvailable &&
          result.status === "pending" && (
            <div className="sub-result-actions" aria-label="شبیه‌ساز محلی پرداخت">
              <p>شبیه‌ساز محلی توسعه: انتخاب نتیجه فقط دادهٔ آزمایشی Django را تغییر می‌دهد.</p>
              <Button disabled={simulator.isPending} onClick={() => simulator.mutate("success")}>
                ثبت موفق آزمایشی
              </Button>
              <Button
                variant="outline"
                disabled={simulator.isPending}
                onClick={() => simulator.mutate("failed")}
              >
                ثبت ناموفق
              </Button>
              <Button
                variant="outline"
                disabled={simulator.isPending}
                onClick={() => simulator.mutate("cancelled")}
              >
                لغو آزمایشی
              </Button>
              {simulator.isError && <p role="alert">نتیجهٔ شبیه‌سازی ثبت نشد؛ دوباره تلاش کنید.</p>}
            </div>
          )}
        <div className="sub-result-actions">
          {result.status === "success" && (
            <>
              <Button asChild>
                <Link to="/dashboard/subscription">
                  مشاهده اشتراک
                  <ArrowUpLeft />
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/dashboard">بازگشت به داشبورد</Link>
              </Button>
            </>
          )}
          {result.status === "failed" && (
            <>
              <Button asChild>
                <Link to="/dashboard/subscription/plans" search={{ plan: "" }}>
                  بازگشت به انتخاب اشتراک
                </Link>
              </Button>
              <Button variant="outline" onClick={() => openFeature("پشتیبانی")}>
                <LifeBuoy />
                مراجعه به پشتیبانی
              </Button>
            </>
          )}
          {result.status === "pending" && (
            <>
              <Button asChild>
                <Link
                  to="/dashboard/transactions"
                  search={{
                    q: "",
                    status: "pending",
                    plan: "",
                    from: "",
                    to: "",
                    sort: "recent",
                    page: 1,
                  }}
                >
                  مشاهده تراکنش‌ها
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/dashboard">بازگشت به داشبورد</Link>
              </Button>
            </>
          )}
          {result.status === "cancelled" && (
            <>
              <Button asChild>
                <Link to="/dashboard/subscription/plans" search={{ plan: "" }}>
                  انتخاب دوباره اشتراک
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/dashboard/subscription">مشاهده اشتراک</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
