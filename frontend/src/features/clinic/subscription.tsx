import { Link } from "@tanstack/react-router";
import { CalendarDays, Check, Clock3, CreditCard, ShieldCheck, UserCog, Users } from "lucide-react";
import { number, Section } from "@/features/dashboard/shared";
import {
  PermissionRestrictedAction,
  PersianDate,
  SubscriptionStatusIndicator,
} from "@/features/subscriptions/components";
import { Crumbs, PageHeading } from "@/features/workspace/ui";
import type { ClinicOverview } from "./adapter";
import { useClinic } from "./context";
import { ClinicGate, MembershipStatusIndicator, ReadOnlyBadge } from "./ui";

export function ClinicSubscriptionPage() {
  return (
    <ClinicGate label="اشتراک کلینیک" requires="canViewSubscription">
      <Subscription />
    </ClinicGate>
  );
}
/** Renders only Django-supplied values; no seat count, duration or grace rule is assumed. */
export function ClinicSubscriptionCard({
  overview,
  action,
}: {
  overview: ClinicOverview;
  action?: React.ReactNode;
}) {
  const s = overview.subscription;
  return (
    <section className="ws-card sub-current-card" aria-labelledby="clinic-subscription-title">
      <header className="sub-current-head">
        <div>
          <span className="sub-current-icon" aria-hidden="true">
            <CreditCard />
          </span>
          <div className="min-w-0">
            <div className="dash-today">اشتراک کنونی</div>
            <h2 id="clinic-subscription-title">
              {s.planName ?? "اشتراکی برای این کلینیک ثبت نشده است"}
            </h2>
            <p className="break-words">{overview.clinic.name}</p>
          </div>
        </div>
        <SubscriptionStatusIndicator status={s.status} />
      </header>
      {s.planName && (
        <>
          <dl className="sub-current-facts cl-sub-facts">
            <div>
              <dt>
                <CalendarDays /> تاریخ فعال‌سازی
              </dt>
              <dd>
                <PersianDate value={s.activatedAt ?? null} />
              </dd>
            </div>
            <div>
              <dt>
                <CalendarDays /> تاریخ پایان
              </dt>
              <dd>
                <PersianDate value={s.expiresAt ?? null} />
              </dd>
            </div>
            <div>
              <dt>
                <Clock3 /> اعتبار باقی‌مانده
              </dt>
              <dd>{s.remainingDays === null ? "—" : `${number(s.remainingDays)} روز`}</dd>
            </div>
            {s.durationLabel && (
              <div>
                <dt>
                  <Clock3 /> مدت اشتراک
                </dt>
                <dd>{s.durationLabel}</dd>
              </div>
            )}
            <div>
              <dt>
                <Users /> ظرفیت روان‌شناسان
              </dt>
              <dd>{s.includedSeats === null ? "—" : `${number(s.includedSeats)} حساب`}</dd>
            </div>
            <div>
              <dt>
                <Users /> ظرفیت اختصاص‌یافته
              </dt>
              <dd>{s.assignedSeats === null ? "—" : `${number(s.assignedSeats)} حساب`}</dd>
            </div>
            <div>
              <dt>
                <UserCog /> حساب مدیر کلینیک
              </dt>
              <dd>
                {s.managerAccountIncluded === null
                  ? "—"
                  : s.managerAccountIncluded
                    ? "در اشتراک گنجانده شده"
                    : "در اشتراک نیست"}
              </dd>
            </div>
          </dl>
          {s.progressPercent !== null && (
            <div className="sub-progress">
              <div>
                <span>پیشرفت دوره اشتراک</span>
                <strong>{number(s.progressPercent)}٪</strong>
              </div>
              <progress max={100} value={s.progressPercent} aria-label="پیشرفت دوره اشتراک" />
            </div>
          )}
        </>
      )}
      {action}
    </section>
  );
}
/**
 * Clinic subscriptions are activated and renewed only by RavanCheck administration in Django
 * Admin. This page is information only: it never offers purchase, payment or renewal.
 */
export const CLINIC_SUBSCRIPTION_ADMIN_NOTE =
  "فعال‌سازی، تمدید و هر تغییر در اشتراک کلینیک فقط توسط مدیریت روانچک انجام می‌شود و از این حساب قابل انجام نیست.";
function Subscription() {
  const { overview } = useClinic();
  const s = overview.subscription;
  const inactiveTitle =
    s.status === "active"
      ? null
      : s.status === "none"
        ? "برای این کلینیک اشتراک فعالی ثبت نشده است"
        : "اعتبار اشتراک کلینیک به پایان رسیده است";
  return (
    <>
      <Crumbs items={[{ label: "داشبورد کلینیک", to: "/clinic" }, { label: "اشتراک کلینیک" }]} />
      <PageHeading
        eyebrow="مدیریت کلینیک"
        title="اشتراک کلینیک"
        description={
          overview.content.pageDescriptions.subscription ??
          "وضعیت اشتراک، اعتبار و حساب‌های کلینیک."
        }
        actions={<ReadOnlyBadge />}
      />
      {inactiveTitle && (
        <div className="ws-card cl-sub-admin-notice" role="status">
          <ShieldCheck aria-hidden="true" />
          <div className="min-w-0">
            <strong>{inactiveTitle}</strong>
            <p>
              {CLINIC_SUBSCRIPTION_ADMIN_NOTE} خرید، پرداخت یا تمدید آنلاین برای اشتراک کلینیک
              وجود ندارد.
            </p>
            {overview.capabilities.canAccessSupport && (
              <Link to="/clinic/support" className="cl-sub-admin-link">
                پیگیری از بخش پشتیبانی
              </Link>
            )}
          </div>
        </div>
      )}
      {s.accessMessage && (
        <p className="ws-restricted mb-4" role="status">
          {s.accessMessage}
        </p>
      )}
      <ClinicSubscriptionCard
        overview={overview}
        action={
          inactiveTitle ? undefined : (
            <PermissionRestrictedAction
              allowed={false}
              label="مدیریت اشتراک توسط روانچک"
              reason={CLINIC_SUBSCRIPTION_ADMIN_NOTE}
            />
          )
        }
      />
      <div className="sub-overview-grid">
        <Section title="حساب‌های روان‌شناس اختصاص‌یافته" action={<ReadOnlyBadge />}>
          {s.assignedPsychologists.length ? (
            <ul className="cl-sub-accounts">
              {s.assignedPsychologists.map((p) => (
                <li key={p.id}>
                  <span className="min-w-0 break-words">{p.name}</span>
                  {p.membershipStatus ? (
                    <MembershipStatusIndicator
                      status={p.membershipStatus}
                      label={p.membershipLabel}
                    />
                  ) : (
                    p.membershipLabel && <small>{p.membershipLabel}</small>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <div className="dash-empty">
              <p>حساب روان‌شناسی برای این کلینیک از سرویس روانچک دریافت نشده است.</p>
            </div>
          )}
        </Section>
        <section className="ws-card sub-subscription-help">
          <UserCog aria-hidden="true" />
          <h2>مدیر کلینیک</h2>
          <dl className="cl-sub-manager">
            <div>
              <dt>نام</dt>
              <dd className="break-words">{overview.manager.displayName}</dd>
            </div>
            <div>
              <dt>نوع حساب</dt>
              <dd>{overview.manager.accountLabel}</dd>
            </div>
          </dl>
          <p>حساب مدیر کلینیک فقط‌خواندنی است و توسط مدیریت روانچک تعیین می‌شود.</p>
        </section>
      </div>
      <div className="sub-overview-grid">
        <Section title="مزیت‌های اشتراک">
          {s.benefits.length ? (
            <ul className="sub-benefits">
              {s.benefits.map((b) => (
                <li key={b}>
                  <Check aria-hidden="true" />
                  {b}
                </li>
              ))}
            </ul>
          ) : (
            <div className="dash-empty">
              <p>مزیت‌های اشتراک از سرویس روانچک دریافت نشده است.</p>
            </div>
          )}
        </Section>
        <section className="ws-card sub-subscription-help">
          <Users aria-hidden="true" />
          <h2>اعضا و دسترسی‌ها</h2>
          {s.notices.length ? (
            s.notices.map((n) => <p key={n}>{n}</p>)
          ) : (
            <p>عضویت روان‌شناسان و دسترسی‌های کلینیک از سوی مدیریت روانچک تعیین می‌شود.</p>
          )}
        </section>
      </div>
    </>
  );
}
