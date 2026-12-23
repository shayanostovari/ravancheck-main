import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpLeft, CircleAlert, Lock, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { number } from "@/features/dashboard/shared";
import type {
  CurrentSubscription,
  Money,
  SubscriptionStatus,
  TransactionStatus,
} from "@/types/subscription";

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  active: "اشتراک فعال",
  none: "بدون اشتراک",
  expired: "اشتراک منقضی‌شده",
  expiredGrace: "مهلت مشاهده نتایج قبلی",
  expiredClosed: "پایان مهلت مشاهده نتایج",
};
export const TRANSACTION_STATUS_LABELS: Record<TransactionStatus, string> = {
  success: "موفق",
  failed: "ناموفق",
  pending: "در انتظار تأیید",
  cancelled: "لغوشده",
};
export function moneyLabel(value: Money | null, missing = "—") {
  if (!value) return missing;
  return `${number(value.amount)} ${value.currency === "IRT" ? "تومان" : "ریال"}`;
}
export function MoneyText({ value, missing }: { value: Money | null; missing?: string }) {
  return <span className="sub-money">{moneyLabel(value, missing)}</span>;
}
export function SubscriptionStatusIndicator({ status }: { status: SubscriptionStatus }) {
  return (
    <span className={`sub-status sub-status-${status}`}>
      <span aria-hidden="true" />
      {SUBSCRIPTION_STATUS_LABELS[status]}
    </span>
  );
}
export function TransactionStatusIndicator({ status }: { status: TransactionStatus }) {
  return (
    <span className={`sub-status sub-status-${status}`}>
      <span aria-hidden="true" />
      {TRANSACTION_STATUS_LABELS[status]}
    </span>
  );
}
export function SubscriptionExpirationBanner({
  subscription,
  compact = false,
}: {
  subscription: CurrentSubscription;
  compact?: boolean;
}) {
  if (!subscription.accessMessage) return null;
  const action = subscription.capabilities.canRenewSubscription
    ? "تمدید اشتراک"
    : subscription.capabilities.canPurchaseSubscription
      ? "خرید اشتراک"
      : null;
  return (
    <div className={`sub-expiration ${compact ? "sub-expiration-compact" : ""}`} role="status">
      <CircleAlert aria-hidden="true" />
      <div>
        <p>{subscription.accessMessage}</p>
        {subscription.resultAccessEndsAt && (
          <small>
            پایان مهلت دسترسی به نتایج: <PersianDate value={subscription.resultAccessEndsAt} />
          </small>
        )}
      </div>
      {action && (
        <Button asChild variant="outline" size={compact ? "sm" : "default"}>
          <Link to="/dashboard/subscription/plans" search={{ plan: "" }}>
            {action}
            <ArrowUpLeft />
          </Link>
        </Button>
      )}
    </div>
  );
}
export function PermissionRestrictedAction({
  allowed,
  label,
  reason,
}: {
  allowed: boolean;
  label: string;
  reason: string;
}) {
  return allowed ? null : (
    <p className="sub-restricted-action" role="note">
      <Lock aria-hidden="true" />
      <span>
        <strong>{label}</strong>
        {reason}
      </span>
    </p>
  );
}
export function PersianDate({ value }: { value: string | null }) {
  if (!value) return <>—</>;
  return (
    <time dateTime={value}>
      {new Intl.DateTimeFormat("fa-IR", {
        calendar: "persian",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date(value))}
    </time>
  );
}
export function PersianDateTime({ value }: { value: string | null }) {
  if (!value) return <>—</>;
  return (
    <time dateTime={value}>
      {new Intl.DateTimeFormat("fa-IR", {
        calendar: "persian",
        day: "numeric",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(value))}
    </time>
  );
}
export function FinancialErrorState({
  error,
  onRetry,
  children,
}: {
  error: unknown;
  onRetry?: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="dash-empty sub-financial-error" role="alert">
      <CircleAlert className="size-7 text-primary" />
      <p>{error instanceof Error ? error.message : "دریافت اطلاعات مالی ممکن نشد."}</p>
      {children}
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw />
          تلاش دوباره
        </Button>
      )}
    </div>
  );
}
