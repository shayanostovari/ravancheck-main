import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpLeft,
  BadgeCheck,
  Building2,
  Check,
  ChevronLeft,
  CircleAlert,
  CreditCard,
  Minus,
  ShieldCheck,
  Tag,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dashboardConfig } from "@/config/dashboard";
import { useDashboard } from "@/features/dashboard/context";
import { Section } from "@/features/dashboard/shared";
import { Crumbs, PageHeading, PageSkeleton, ScenarioGate } from "@/features/workspace/ui";
import { subscriptionApi, subscriptionQueries } from "@/services/subscription-api";
import type { CheckoutQuote, DiscountCodeResponse, SubscriptionPlan } from "@/types/subscription";
import {
  FinancialErrorState,
  MoneyText,
  moneyLabel,
  PermissionRestrictedAction,
} from "./components";

const route = getRouteApi("/dashboard/subscription/plans");
const demoCodes = [
  "DEMO-VALID",
  "DEMO-INVALID",
  "DEMO-EXPIRED",
  "DEMO-LIMIT",
  "DEMO-UNAVAILABLE",
  "DEMO-INAPPLICABLE",
];
export function SubscriptionPlansPage() {
  return (
    <ScenarioGate label="اشتراک‌های قابل انتخاب">
      <Plans />
    </ScenarioGate>
  );
}
function Plans() {
  const search = route.useSearch();
  const query = useQuery(subscriptionQueries.plans());
  const { subscription, state } = useDashboard();
  if (query.isPending) return <PageSkeleton label="اشتراک‌ها" />;
  if (query.isError)
    return <FinancialErrorState error={query.error} onRetry={() => query.refetch()} />;
  const selected = query.data.plans.find((plan) => plan.id === search.plan);
  if (search.plan && selected) return <Checkout key={selected.id} plan={selected} />;
  // Presentation order comes from Django's displayOrder; plan count is never fixed.
  const ordered = [...query.data.plans].sort((a, b) => a.displayOrder - b.displayOrder);
  const individual = ordered.filter((plan) => plan.accountType === "individual");
  const clinics = ordered.filter((plan) => plan.accountType === "clinic");
  const canChoose =
    subscription.current.capabilities.canPurchaseSubscription ||
    subscription.current.capabilities.canRenewSubscription;
  const noPlans = state === "noPlans" || query.data.plans.length === 0;
  return (
    <>
      <Crumbs
        items={[{ label: "اشتراک من", to: "/dashboard/subscription" }, { label: "انتخاب اشتراک" }]}
      />
      <PageHeading
        eyebrow="خرید و تمدید"
        title="انتخاب اشتراک"
        description="پلن مناسب فعالیت حرفه‌ای خود را انتخاب کنید و به تمامی آزمون‌های روانچک دسترسی داشته باشید."
        actions={
          <Button asChild variant="outline">
            <Link to="/dashboard/subscription">
              اشتراک کنونی
              <ArrowUpLeft />
            </Link>
          </Button>
        }
      />
      {!canChoose && (
        <PermissionRestrictedAction
          allowed={false}
          label="امکان انتخاب اشتراک در این حساب فعال نیست"
          reason="وضعیت خرید یا تمدید باید از سرویس حساب تأیید شود؛ این محدودیت نمایشی جایگزین کنترل دسترسی سرویس نیست."
        />
      )}
      {noPlans ? (
        <section className="ws-card dash-empty">
          <CreditCard className="size-8 text-primary" />
          <h2>اشتراکی برای انتخاب موجود نیست</h2>
          <p>فهرست پلن‌ها در پاسخ سرویس خالی است. لطفاً بعداً دوباره بررسی کنید.</p>
          <Button asChild variant="outline">
            <Link to="/dashboard/subscription">بازگشت به اشتراک من</Link>
          </Button>
        </section>
      ) : (
        <>
          <section aria-labelledby="individual-plans-title" className="sub-plans-section">
            <div className="sub-section-title">
              <div>
                <span>برای روان‌شناسان</span>
                <h2 id="individual-plans-title">اشتراک‌های فردی</h2>
              </div>
              <p>همه پلن‌های فردی، دسترسی یکسان به امکانات اصلی دارند.</p>
            </div>
            <div className="sub-plan-grid">
              {individual.map((plan) => (
                <PlanCard
                  key={plan.id}
                  plan={plan}
                  canChoose={canChoose}
                  currentPlanId={subscription.current.plan?.id ?? null}
                />
              ))}
            </div>
          </section>
          {clinics.map((clinic) => (
            <ClinicPlanCard
              key={clinic.id}
              plan={clinic}
              canChoose={canChoose}
              currentPlanId={subscription.current.plan?.id ?? null}
            />
          ))}
          <Section title="مقایسه امکانات اشتراک">
            <div className="sub-table-scroll">
              <table className="sub-comparison-table">
                <thead>
                  <tr>
                    <th>امکانات</th>
                    <th>اشتراک‌های فردی</th>
                    <th>اشتراک کلینیک</th>
                  </tr>
                </thead>
                <tbody>
                  {query.data.comparison.map((row) => (
                    <tr key={row.label}>
                      <th>{row.label}</th>
                      <td>
                        {row.individual ? (
                          <Check aria-label="دارد" />
                        ) : (
                          <Minus aria-label="ندارد" />
                        )}
                      </td>
                      <td>
                        {row.clinic ? <Check aria-label="دارد" /> : <Minus aria-label="ندارد" />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="sub-table-note">
              تفاوت پلن‌های فردی فقط در مدت و قیمت اعلام‌شده سرویس است؛ دسترسی به امکانات اصلی بین
              آن‌ها تفکیک نمی‌شود.
            </p>
          </Section>
        </>
      )}
    </>
  );
}
function PlanCard({
  plan,
  canChoose,
  currentPlanId,
}: {
  plan: SubscriptionPlan;
  canChoose: boolean;
  currentPlanId: string | null;
}) {
  const isCurrent = currentPlanId === plan.id;
  const selectLabel = isCurrent ? "تمدید این اشتراک" : "انتخاب اشتراک";
  return (
    <article className={`ws-card sub-plan-card ${plan.recommended ? "sub-plan-recommended" : ""}`}>
      <div className="sub-plan-labels">
        <span>{plan.durationLabel}</span>
        {plan.recommended && (
          <span className="sub-plan-recommendation">
            <BadgeCheck /> پیشنهاد سرویس
          </span>
        )}
        {isCurrent && <span className="sub-current-label">اشتراک کنونی</span>}
      </div>
      <h3>{plan.name}</h3>
      <p className="sub-plan-description">{plan.description}</p>
      <div className="sub-plan-price">
        <MoneyText value={plan.price} missing="قیمت به‌زودی اعلام می‌شود" />
        {plan.originalPrice && (
          <del>
            <MoneyText value={plan.originalPrice} />
          </del>
        )}
        {plan.promotionalLabel && <small>{plan.promotionalLabel}</small>}
      </div>
      <ul className="sub-plan-features">
        {plan.features.slice(0, 4).map((feature) => (
          <li key={feature}>
            <Check />
            {feature}
          </li>
        ))}
      </ul>
      {plan.available && plan.price && canChoose ? (
        <Button asChild className="w-full" variant={isCurrent ? "outline" : "default"}>
          <Link to="/dashboard/subscription/plans" search={{ plan: plan.id }}>
            {selectLabel}
            <ChevronLeft />
          </Link>
        </Button>
      ) : (
        <Button className="w-full" variant="outline" disabled>
          {!plan.available
            ? "ناموجود"
            : !plan.price
              ? "قیمت به‌زودی اعلام می‌شود"
              : "انتخاب برای این حساب مجاز نیست"}
        </Button>
      )}
    </article>
  );
}
function ClinicPlanCard({
  plan,
  canChoose,
  currentPlanId,
}: {
  plan: SubscriptionPlan;
  canChoose: boolean;
  currentPlanId: string | null;
}) {
  const isCurrent = currentPlanId === plan.id;
  return (
    <section className="ws-card sub-clinic-card" aria-labelledby="clinic-plan-title">
      <div className="sub-clinic-intro">
        <span className="sub-clinic-icon">
          <Building2 />
        </span>
        <span className="dash-today">اشتراک ویژه کلینیک‌ها</span>
        <h2 id="clinic-plan-title">{plan.name}</h2>
        <p>{plan.description}</p>
        <div className="sub-plan-price">
          <MoneyText value={plan.price} missing="قیمت به‌زودی اعلام می‌شود" />
          {plan.originalPrice && (
            <del>
              <MoneyText value={plan.originalPrice} />
            </del>
          )}
        </div>
        {plan.available && plan.price && canChoose ? (
          <Button asChild>
            <Link to="/dashboard/subscription/plans" search={{ plan: plan.id }}>
              {isCurrent ? "تمدید این اشتراک" : "انتخاب اشتراک"}
              <ChevronLeft />
            </Link>
          </Button>
        ) : (
          <Button disabled variant="outline">
            انتخاب برای این حساب مجاز نیست
          </Button>
        )}
      </div>
      <div className="sub-clinic-benefits">
        <ul className="sub-plan-features">
          {plan.features.map((feature) => (
            <li key={feature}>
              <Check />
              {feature}
            </li>
          ))}
        </ul>
        <p>
          <ShieldCheck />
          اعضای کلینیک فقط از طریق مدیریت سرویس تخصیص می‌یابند؛ در خرید، امکان دعوت یا تغییر اعضا
          وجود ندارد.
        </p>
      </div>
    </section>
  );
}
function Checkout({ plan }: { plan: SubscriptionPlan }) {
  const quoteQuery = useQuery(subscriptionQueries.quote(plan.id));
  const { subscription } = useDashboard();
  const [code, setCode] = useState("");
  const [discount, setDiscount] = useState<DiscountCodeResponse | null>(null);
  const [validating, setValidating] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState<string | null>(null);
  const [paymentBusy, setPaymentBusy] = useState(false);
  async function applyCode(event: FormEvent) {
    event.preventDefault();
    if (!code.trim()) return;
    setValidating(true);
    try {
      const response = await (await subscriptionApi()).applyDiscount(plan.id, code);
      setDiscount(response);
    } catch (error) {
      setDiscount({
        status: "unavailable",
        message: error instanceof Error ? error.message : "سرویس بررسی کد تخفیف در دسترس نیست.",
        quote: null,
      });
    } finally {
      setValidating(false);
    }
  }
  async function continuePayment(quote: CheckoutQuote) {
    if (!quote.paymentAvailable) return;
    setPaymentBusy(true);
    setPaymentMessage(null);
    try {
      const session = await (await subscriptionApi()).requestPaymentSession(quote.id);
      if (session.status === "ready" && session.destination) {
        window.location.assign(session.destination);
      } else {
        setPaymentMessage(session.message ?? "در حال حاضر امکان ادامه پرداخت نیست.");
      }
    } catch (error) {
      setPaymentMessage(error instanceof Error ? error.message : "ایجاد جلسه پرداخت ممکن نشد.");
    } finally {
      setPaymentBusy(false);
    }
  }
  const quote = discount?.quote ?? quoteQuery.data;
  return (
    <>
      <Crumbs
        items={[
          { label: "اشتراک من", to: "/dashboard/subscription" },
          { label: "انتخاب اشتراک", to: "/dashboard/subscription/plans" },
          { label: "بازبینی و پرداخت" },
        ]}
      />
      <PageHeading
        eyebrow="بازبینی سفارش"
        title="تکمیل اشتراک"
        description="اطلاعات اشتراک و مبالغ اعلام‌شده سرویس را بررسی کنید."
        actions={
          <Button asChild variant="outline">
            <Link to="/dashboard/subscription/plans" search={{ plan: "" }}>
              <ArrowRight />
              بازگشت به انتخاب اشتراک
            </Link>
          </Button>
        }
      />
      {quoteQuery.isPending ? (
        <PageSkeleton label="پیش‌فاکتور" />
      ) : quoteQuery.isError || !quoteQuery.data ? (
        <FinancialErrorState error={quoteQuery.error} onRetry={() => quoteQuery.refetch()}>
          <Button asChild variant="outline">
            <Link to="/dashboard/subscription/plans" search={{ plan: "" }}>
              انتخاب اشتراک دیگر
            </Link>
          </Button>
        </FinancialErrorState>
      ) : !quote ? (
        <FinancialErrorState error={new Error("پاسخ قیمت‌گذاری دریافت نشد.")} />
      ) : (
        <div className="sub-checkout-grid">
          <div className="sub-checkout-main">
            <section className="ws-card sub-selected-plan">
              <span className="sub-current-icon">
                <CreditCard />
              </span>
              <div>
                <span>اشتراک انتخاب‌شده</span>
                <h2>{plan.name}</h2>
                <p>{plan.description}</p>
              </div>
              <dl>
                <div>
                  <dt>مدت اشتراک</dt>
                  <dd>{plan.durationLabel}</dd>
                </div>
                <div>
                  <dt>نوع حساب</dt>
                  <dd>{plan.accountType === "clinic" ? "کلینیک" : "فردی"}</dd>
                </div>
              </dl>
            </section>
            <section className="ws-card sub-discount-card" aria-labelledby="discount-title">
              <div className="sub-card-heading">
                <Tag aria-hidden="true" />
                <div>
                  <h2 id="discount-title">کد تخفیف</h2>
                  <p>نتیجه بررسی و مبلغ تخفیف فقط از پاسخ سرویس نمایش داده می‌شود.</p>
                </div>
              </div>
              <form onSubmit={applyCode} className="sub-discount-form">
                <label htmlFor="discount-code">کد تخفیف</label>
                <div>
                  <Input
                    id="discount-code"
                    dir="ltr"
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    placeholder="کد تخفیف خود را وارد کنید"
                    autoComplete="off"
                    maxLength={40}
                    disabled={validating}
                  />
                  <Button type="submit" variant="outline" disabled={validating || !code.trim()}>
                    {validating ? "در حال بررسی…" : "اعمال کد"}
                  </Button>
                </div>
              </form>
              {import.meta.env.DEV && dashboardConfig.preview && (
                <div className="sub-preview-codes">
                  <span>کدهای نمایشی؛ تخفیف واقعی نیستند:</span>
                  <div>
                    {demoCodes.map((item) => (
                      <button key={item} type="button" dir="ltr" onClick={() => setCode(item)}>
                        {item}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {discount && (
                <div
                  className={`sub-discount-result sub-discount-${discount.status}`}
                  role="status"
                >
                  {discount.status === "applied" ? <BadgeCheck /> : <CircleAlert />}
                  <span>{discount.message}</span>
                  {discount.status === "applied" && (
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      onClick={() => {
                        setDiscount(null);
                        setCode("");
                      }}
                    >
                      حذف کد
                    </Button>
                  )}
                </div>
              )}
            </section>
          </div>
          <aside className="ws-card sub-checkout-summary" aria-labelledby="checkout-summary-title">
            <h2 id="checkout-summary-title">خلاصه سفارش</h2>
            <dl>
              <div>
                <dt>اشتراک</dt>
                <dd>{plan.name}</dd>
              </div>
              <div>
                <dt>مبلغ پایه</dt>
                <dd>
                  <MoneyText value={quote.baseAmount} />
                </dd>
              </div>
              <div>
                <dt>مبلغ تخفیف</dt>
                <dd>
                  <MoneyText value={quote.discountAmount} />
                </dd>
              </div>
              <div className="sub-payable">
                <dt>مبلغ قابل پرداخت</dt>
                <dd>
                  <MoneyText value={quote.payableAmount} />
                </dd>
              </div>
            </dl>
            <ul className="sub-quote-notices">
              {quote.notices.map((notice) => (
                <li key={notice}>{notice}</li>
              ))}
            </ul>
            <Button
              className="w-full"
              size="lg"
              disabled={!quote.paymentAvailable || paymentBusy}
              title={quote.paymentUnavailableReason ?? undefined}
              onClick={() => continuePayment(quote)}
            >
              <CreditCard />
              {paymentBusy ? "در حال اتصال…" : "ادامه و پرداخت"}
            </Button>
            {!quote.paymentAvailable && (
              <p className="sub-payment-note">{quote.paymentUnavailableReason}</p>
            )}
            {paymentMessage && (
              <p className="sub-payment-note" role="alert">
                {paymentMessage}
              </p>
            )}
            {dashboardConfig.preview && (
              <div className="sub-payment-previews">
                <span>بازبینی حالت‌های نمایشی نتیجه پرداخت</span>
                {(["success", "failed", "pending", "cancelled"] as const).map((scenario) => (
                  <Link key={scenario} to="/dashboard/payment/result" search={{ scenario }}>
                    {
                      {
                        success: "موفق",
                        failed: "ناموفق",
                        pending: "در انتظار تأیید",
                        cancelled: "لغوشده",
                      }[scenario]
                    }
                  </Link>
                ))}
              </div>
            )}
            {!subscription.current.capabilities.canPurchaseSubscription &&
              !subscription.current.capabilities.canRenewSubscription && (
                <p className="sub-payment-note">
                  خرید یا تمدید برای این حساب توسط سرویس مجاز اعلام نشده است.
                </p>
              )}
          </aside>
        </div>
      )}
      <p className="sub-checkout-footnote">
        مبالغ این پیش‌نمایش به تومان هستند. در اتصال واقعی، واحد پول و همه مبالغ از پاسخ Django
        خوانده می‌شوند و در مرورگر محاسبه نمی‌شوند.
      </p>
    </>
  );
}
