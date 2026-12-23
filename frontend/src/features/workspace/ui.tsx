import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock3,
  Copy,
  ExternalLink,
  ImageIcon,
  ListChecks,
  Lock,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { dashboardConfig } from "@/config/dashboard";
import { runnerConfig } from "@/config/runner";
import { previewRunnerToken } from "@/features/runner/preview-link";
import { useDashboard } from "@/features/dashboard/context";
import { number } from "@/features/dashboard/shared";
import { WorkspaceApiError, type AssessmentSummary, type Assignment } from "@/types/workspace";

export const dateTime = (value: string) =>
  new Intl.DateTimeFormat("fa-IR", {
    calendar: "persian",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
export const fullDate = (value: string) =>
  new Intl.DateTimeFormat("fa-IR", {
    calendar: "persian",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(value));
export const fileSize = (bytes: number | null) =>
  bytes === null
    ? "—"
    : bytes < 1_000_000
      ? `${number(Math.max(1, Math.round(bytes / 1000)))} کیلوبایت`
      : `${new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 }).format(bytes / 1_000_000)} مگابایت`;

export function PageHeading({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="dash-page-heading ws-heading">
      <div className="min-w-0">
        <div className="dash-today">{eyebrow}</div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="ws-heading-actions">{actions}</div>}
    </div>
  );
}
export function Crumbs({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav aria-label="مسیر صفحه" className="ws-crumbs">
      <ol>
        {items.map((item, i) => (
          <li key={item.label}>
            {item.to ? (
              // Paths come from this file's typed callers only.
              <Link to={item.to as "/dashboard"}>{item.label}</Link>
            ) : (
              <span aria-current="page">{item.label}</span>
            )}
            {i < items.length - 1 && <ChevronLeft aria-hidden="true" className="size-3" />}
          </li>
        ))}
      </ol>
    </nav>
  );
}
/** Presents explicit scenarios and backend-supplied visibility, never real authorization. */
export function ScenarioGate({
  children,
  label,
  requires,
}: {
  children: ReactNode;
  label: string;
  requires?: "results" | "comparison" | "support";
}) {
  const { state, subscription, resetPreview, openFeature } = useDashboard();
  if (state === "loading") return <PageSkeleton label={label} />;
  if (state === "error" || state === "denied")
    return (
      <div className="dash-exception">
        <CircleAlert className="size-10 text-primary" />
        <h1>{state === "denied" ? "دسترسی به این بخش مجاز نیست" : `${label} دریافت نشد`}</h1>
        <p>
          {state === "denied"
            ? "اجازه مشاهده این اطلاعات برای حساب شما فراهم نشده است."
            : "ارتباط با سرویس برقرار نشد. لطفاً دوباره تلاش کنید."}
        </p>
        <Button
          variant="outline"
          onClick={() => (state === "error" ? resetPreview() : openFeature("پشتیبانی", "برای پیگیری دسترسی، از بخش پشتیبانی یا راه‌های ارتباطی اعلام‌شده روانچک استفاده کنید."))}
        >
          {state === "denied" ? <ShieldCheck /> : <RefreshCw />}
          {state === "denied" ? "تماس با پشتیبانی" : "تلاش دوباره"}
        </Button>
      </div>
    );
  const capabilityDenied =
    (requires === "results" && !subscription.current.capabilities.canViewResults) ||
    (requires === "comparison" && !subscription.current.capabilities.canCompareResults);
  if (requires === "support" && !subscription.current.capabilities.canAccessSupport)
    return (
      <div className="dash-exception">
        <ShieldCheck className="size-10 text-primary" />
        <h1>دسترسی به پشتیبانی فعلاً فعال نیست</h1>
        <p>دسترسی به بخش پشتیبانی مطابق اعلام سرویس روانچک برای این حساب فراهم نشده است.</p>
      </div>
    );
  if (capabilityDenied)
    return (
      <div className="dash-exception">
        <ShieldCheck className="size-10 text-primary" />
        <h1>دسترسی به {label} فعلاً فعال نیست</h1>
        <p>
          مهلت دسترسی اعلام‌شده برای این حساب پایان یافته است. با تمدید اشتراک، دسترسی مطابق اطلاعات
          سرویس دوباره فعال می‌شود.
        </p>
        <Button asChild>
          <Link to="/dashboard/subscription/plans" search={{ plan: "" }}>
            تمدید اشتراک
          </Link>
        </Button>
      </div>
    );
  return <>{children}</>;
}
export function PageSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="dash-loading">
      <div className="dash-skeleton h-16" />
      <div className="ws-grid">
        {[1, 2, 3].map((n) => (
          <div key={n} className="dash-skeleton h-56" />
        ))}
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        در حال دریافت {label}…
      </p>
    </div>
  );
}
export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-busy="true" className="grid gap-3 p-5">
      {Array.from({ length: rows }, (_, n) => (
        <div key={n} className="dash-skeleton h-12" />
      ))}
      <span className="sr-only" role="status">
        در حال بارگذاری
      </span>
    </div>
  );
}
export function QueryError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const kind = error instanceof WorkspaceApiError ? error.kind : "unavailable";
  return (
    <div className="dash-empty" role="alert">
      <CircleAlert className="size-7 text-primary" />
      <p>
        {error instanceof WorkspaceApiError
          ? error.message
          : "دریافت اطلاعات ممکن نشد. لطفاً دوباره تلاش کنید."}
      </p>
      {kind !== "denied" && kind !== "notFound" && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw />
          تلاش دوباره
        </Button>
      )}
    </div>
  );
}
export function Pagination({
  page,
  pageSize,
  total,
  onChange,
  noun,
}: {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
  noun: string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <nav className="ws-pagination" aria-label={`صفحه‌بندی ${noun}`}>
      <span>
        {number(total)} {noun} · صفحه {number(page)} از {number(pages)}
      </span>
      <div>
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          <ChevronRight />
          قبلی
        </Button>
        {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
          <Button
            key={n}
            size="sm"
            variant={n === page ? "default" : "ghost"}
            aria-current={n === page ? "page" : undefined}
            aria-label={`صفحه ${number(n)}`}
            onClick={() => onChange(n)}
          >
            {number(n)}
          </Button>
        ))}
        <Button
          variant="outline"
          size="sm"
          disabled={page >= pages}
          onClick={() => onChange(page + 1)}
        >
          بعدی
          <ChevronLeft />
        </Button>
      </div>
    </nav>
  );
}
export function MediaPlaceholder({
  src,
  label,
  compact = false,
}: {
  src: string | null;
  label: string;
  compact?: boolean;
}) {
  return (
    <div className={`ws-media ${compact ? "ws-media-compact" : ""}`}>
      {src ? (
        <img src={src} alt={label} loading="lazy" />
      ) : (
        <span aria-hidden="true">
          <ImageIcon className="size-5" />
        </span>
      )}
    </div>
  );
}
export function AssessmentFacts({ assessment }: { assessment: AssessmentSummary }) {
  return (
    <dl className="ws-facts">
      <div>
        <dt>
          <ListChecks />
          پرسش
        </dt>
        <dd>{assessment.questionCount === null ? "—" : number(assessment.questionCount)}</dd>
      </div>
      <div>
        <dt>
          <Clock3 />
          زمان
        </dt>
        <dd>
          {assessment.durationMinutes === null
            ? "—"
            : `حدود ${number(assessment.durationMinutes)} دقیقه`}
        </dd>
      </div>
      {assessment.targetPopulation && (
        <div>
          <dt>
            <Users />
            گروه هدف
          </dt>
          <dd>{assessment.targetPopulation}</dd>
        </div>
      )}
    </dl>
  );
}
export function RestrictedNote({ children }: { children: ReactNode }) {
  return (
    <p className="ws-restricted" role="note">
      <Lock className="size-3.5 shrink-0" />
      {children}
    </p>
  );
}
/** Preview-only shortcut to the example patient page; never rendered against real Django links. */
export function PreviewRunnerLink({ assignment }: { assignment: Assignment }) {
  if (!dashboardConfig.preview || !runnerConfig.preview) return null;
  const token = previewRunnerToken(assignment.url);
  if (!token) return null;
  return (
    <Button asChild variant="ghost" size="sm">
      <Link to="/assessment/$token" params={{ token }} target="_blank" rel="noopener">
        <ExternalLink />
        صفحه نمونه مراجع
      </Link>
    </Button>
  );
}
export const EXPIRED_REASON =
  "به دلیل پایان اعتبار اشتراک، این امکان فعلاً در دسترس نیست. با تمدید اشتراک دوباره فعال می‌شود.";
export function CopyAssignmentLink({
  assignment,
  label = "کپی لینک",
  primary = false,
}: {
  assignment: Assignment;
  label?: string;
  primary?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  if (!assignment.capabilities.canCopy || !assignment.url) return null;
  async function copy() {
    if (!assignment.url) return;
    try {
      await navigator.clipboard.writeText(assignment.url);
      setCopied(true);
      toast.success("لینک آزمون کپی شد", {
        description: "اکنون می‌توانید آن را برای مراجع ارسال کنید.",
      });
    } catch {
      toast.error("کپی ممکن نشد؛ دسترسی مرورگر به کلیپ‌بورد را بررسی کنید.");
    }
  }
  return (
    <Button
      variant={primary ? "default" : "ghost"}
      size={primary ? "default" : "sm"}
      onClick={copy}
    >
      {copied ? <Check /> : <Copy />}
      {copied ? "کپی شد" : label}
    </Button>
  );
}
