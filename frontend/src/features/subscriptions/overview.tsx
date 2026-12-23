import { Link } from "@tanstack/react-router";
import { ArrowUpLeft, CalendarDays, Check, Clock3, CreditCard, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDashboard } from "@/features/dashboard/context";
import { number, Section } from "@/features/dashboard/shared";
import { Crumbs, PageHeading, ScenarioGate } from "@/features/workspace/ui";
import type { CurrentSubscription } from "@/types/subscription";
import {
  PermissionRestrictedAction,
  PersianDate,
  SUBSCRIPTION_STATUS_LABELS,
  SubscriptionExpirationBanner,
  SubscriptionStatusIndicator,
} from "./components";

function SubscriptionAction({ current }: { current: CurrentSubscription }) {
  const renew = current.capabilities.canRenewSubscription;
  const purchase = current.capabilities.canPurchaseSubscription;
  if (!renew && !purchase) return null;
  return (
    <Button asChild>
      <Link to="/dashboard/subscription/plans" search={{ plan: "" }}>
        {renew ? "تمدید اشتراک" : "خرید اشتراک"}
        <ArrowUpLeft />
      </Link>
    </Button>
  );
}
export function SubscriptionOverviewPage() {
  return (
    <ScenarioGate label="اطلاعات اشتراک">
      <Overview />
    </ScenarioGate>
  );
}
function Overview() {
  const { subscription } = useDashboard();
  const { current } = subscription;
  const planName = current.plan?.name ?? "اشتراکی برای حساب شما ثبت نشده است";
  return (
    <>
      <Crumbs items={[{ label: "داشبورد", to: "/dashboard" }, { label: "اشتراک من" }]} />
      <PageHeading
        eyebrow="حساب حرفه‌ای"
        title="اشتراک من"
        description="مدیریت اشتراک، بررسی اعتبار و تمدید دسترسی به خدمات روانچک"
        actions={<SubscriptionAction current={current} />}
      />
      <SubscriptionExpirationBanner subscription={current} />
      <section className="ws-card sub-current-card" aria-labelledby="current-subscription-title">
        <header className="sub-current-head">
          <div>
            <span className="sub-current-icon" aria-hidden="true">
              <CreditCard />
            </span>
            <div>
              <div className="dash-today">اشتراک کنونی</div>
              <h2 id="current-subscription-title">{planName}</h2>
              <p>{current.accountTypeLabel}</p>
            </div>
          </div>
          <SubscriptionStatusIndicator status={current.status} />
        </header>
        {current.plan ? (
          <>
            <dl className="sub-current-facts">
              <div>
                <dt>
                  <CalendarDays /> تاریخ فعال‌سازی
                </dt>
                <dd>
                  <PersianDate value={current.activatedAt} />
                </dd>
              </div>
              <div>
                <dt>
                  <CalendarDays /> تاریخ پایان
                </dt>
                <dd>
                  <PersianDate value={current.expiresAt} />
                </dd>
              </div>
              <div>
                <dt>
                  <Clock3 /> اعتبار باقی‌مانده
                </dt>
                <dd>
                  {current.remainingDays === null ? "—" : `${number(current.remainingDays)} روز`}
                </dd>
              </div>
            </dl>
            {current.progressPercent !== null && (
              <div className="sub-progress">
                <div>
                  <span>پیشرفت دوره اشتراک</span>
                  <strong>{number(current.progressPercent)}٪</strong>
                </div>
                <progress
                  max={100}
                  value={current.progressPercent}
                  aria-label="پیشرفت دوره اشتراک"
                />
              </div>
            )}
          </>
        ) : (
          <div className="sub-no-plan">
            <CreditCard aria-hidden="true" />
            <p>
              برای دسترسی به آزمون‌ها و مدیریت ارزیابی‌ها، یکی از اشتراک‌های فردی یا کلینیک را
              انتخاب کنید.
            </p>
            <SubscriptionAction current={current} />
          </div>
        )}
        {current.accountType === "clinicMember" && (
          <PermissionRestrictedAction
            allowed={false}
            label="خرید و تمدید در این حساب فعال نیست"
            reason="مدیریت اعضای کلینیک و تمدید اشتراک آن بر عهده حساب روان‌شناس عضو نیست."
          />
        )}
      </section>
      <div className="sub-overview-grid">
        <Section title="مزیت‌های اشتراک">
          {current.features.length ? (
            <ul className="sub-benefits">
              {current.features.map((feature) => (
                <li key={feature}>
                  <Check aria-hidden="true" />
                  {feature}
                </li>
              ))}
            </ul>
          ) : (
            <div className="dash-empty">
              <p>پس از فعال‌سازی اشتراک، مزیت‌های اعلام‌شده سرویس در این بخش نمایش داده می‌شود.</p>
            </div>
          )}
        </Section>
        <section className="ws-card sub-subscription-help">
          <History aria-hidden="true" />
          <h2>سوابق و پرداخت‌ها</h2>
          <p>وضعیت خریدهای قبلی، تأیید پرداخت و جزئیات تراکنش‌ها را بررسی کنید.</p>
          <Button asChild variant="outline">
            <Link to="/dashboard/transactions">
              تاریخچه تراکنش‌ها
              <ArrowUpLeft />
            </Link>
          </Button>
        </section>
      </div>
      <Section title="تاریخچه اشتراک‌ها">
        {subscription.history.length ? (
          <>
            <div className="dash-table-wrap ws-desktop-only">
              <table className="dash-table ws-table" aria-label="تاریخچه اشتراک‌ها">
                <thead>
                  <tr>
                    <th>نام اشتراک</th>
                    <th>تاریخ فعال‌سازی</th>
                    <th>تاریخ پایان</th>
                    <th>وضعیت</th>
                    <th>مرجع تراکنش</th>
                  </tr>
                </thead>
                <tbody>
                  {subscription.history.map((item) => (
                    <tr key={item.id}>
                      <td>{item.planName}</td>
                      <td>
                        <PersianDate value={item.activatedAt} />
                      </td>
                      <td>
                        <PersianDate value={item.expiresAt} />
                      </td>
                      <td>{SUBSCRIPTION_STATUS_LABELS[item.status]}</td>
                      <td>
                        <bdi dir="ltr" className="sub-identifier">
                          {item.transactionReference ?? "—"}
                        </bdi>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="ws-mobile-list">
              {subscription.history.map((item) => (
                <article key={item.id} className="ws-mobile-card">
                  <strong>{item.planName}</strong>
                  <span className="text-xs text-muted-foreground">
                    <PersianDate value={item.activatedAt} /> تا{" "}
                    <PersianDate value={item.expiresAt} />
                  </span>
                  <span className="text-xs">{SUBSCRIPTION_STATUS_LABELS[item.status]}</span>
                  {item.transactionReference && (
                    <bdi dir="ltr" className="sub-identifier">
                      {item.transactionReference}
                    </bdi>
                  )}
                </article>
              ))}
            </div>
          </>
        ) : (
          <div className="dash-empty">
            <p>اشتراک قبلی برای این حساب ثبت نشده است.</p>
          </div>
        )}
      </Section>
    </>
  );
}
