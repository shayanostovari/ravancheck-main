import type { ReactNode } from "react";
import {
  CircleAlert,
  Eye,
  Inbox,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ContentImage } from "@/features/content/media";
import { number } from "@/features/dashboard/shared";
import { PageSkeleton } from "@/features/workspace/ui";
import type { ClinicCapabilities, MembershipStatus, PersonRef } from "@/types/clinic";
import type { MediaAsset } from "@/types/content";
import { useClinic } from "./context";

export const MEMBERSHIP_LABELS: Record<MembershipStatus, string> = {
  active: "عضو فعال",
  inactive: "غیرفعال",
  pending: "در انتظار فعال‌سازی",
};
export function MembershipStatusIndicator({
  status,
  label,
}: {
  status: MembershipStatus;
  label?: string | null | undefined;
}) {
  return (
    <span className={`cl-member-status cl-member-status-${status}`}>
      <span aria-hidden="true" />
      {label ?? MEMBERSHIP_LABELS[status]}
    </span>
  );
}
/** Permission-restricted state. Presentation of a backend decision, not the decision itself. */
export function ClinicPermissionState({
  title,
  message,
  children,
}: {
  title: string;
  message: string;
  children?: ReactNode;
}) {
  return (
    <div className="dash-exception" role="alert">
      <ShieldCheck className="size-10 text-primary" />
      <h1>{title}</h1>
      <p>{message}</p>
      {children && <div className="flex flex-wrap justify-center gap-3">{children}</div>}
    </div>
  );
}
export function ClinicEmptyState({
  icon: Icon = Inbox,
  children,
  action,
}: {
  icon?: LucideIcon;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="dash-empty">
      <Icon className="size-7 text-primary" />
      <p>{children}</p>
      {action}
    </div>
  );
}
export function ClinicDashboardSkeleton({ label }: { label: string }) {
  return <PageSkeleton label={label} />;
}
/**
 * Renders preview scenarios and backend-supplied capability visibility for a clinic page.
 * `requires` names the explicit Django capability a route depends on.
 */
export function ClinicGate({
  label,
  requires,
  children,
}: {
  label: string;
  requires?: keyof ClinicCapabilities | "support";
  children: ReactNode;
}) {
  const { overview, scenario, resetPreview } = useClinic();
  if (scenario === "loading") return <ClinicDashboardSkeleton label={label} />;
  if (scenario === "error")
    return (
      <div className="dash-exception" role="alert">
        <CircleAlert className="size-10 text-primary" />
        <h1>{label} دریافت نشد</h1>
        <p>ارتباط با سرویس برقرار نشد. لطفاً دوباره تلاش کنید.</p>
        <Button variant="outline" onClick={resetPreview}>
          <RefreshCw />
          تلاش دوباره
        </Button>
      </div>
    );
  if (scenario === "denied")
    return (
      <ClinicPermissionState
        title="دسترسی به این بخش مجاز نیست"
        message="اجازه مشاهده این اطلاعات برای حساب شما فراهم نشده است."
      />
    );
  const capability = requires === "support" ? "canAccessSupport" : requires;
  if (capability && !overview.capabilities[capability])
    return (
      <ClinicPermissionState
        title={`دسترسی به ${label} فعال نیست`}
        message="این بخش مطابق دسترسی‌های اعلام‌شده از سوی سرویس روانچک برای حساب مدیر کلینیک فعال نشده است."
      />
    );
  return <>{children}</>;
}
export function ReadOnlyBadge({ className = "" }: { className?: string }) {
  return (
    <span className={`cl-readonly ${className}`}>
      <Eye className="size-3.5" aria-hidden="true" />
      فقط مشاهده
    </span>
  );
}
/** Backend image with an initials fallback; a missing or failed image never breaks the layout. */
export function PersonAvatar({
  photo,
  initials,
  large = false,
  small = false,
}: {
  photo: MediaAsset | null;
  initials: string;
  large?: boolean;
  small?: boolean;
}) {
  const size = large ? "ws-avatar-large" : small ? "dash-avatar-small" : "";
  return (
    <span className={`dash-avatar cl-avatar ${size}`} aria-hidden="true">
      <ContentImage media={photo} fallback={initials} />
    </span>
  );
}
export function StatCard({
  label,
  value,
  icon: Icon,
  caption,
}: {
  label: string;
  value: number | null;
  icon: LucideIcon;
  caption?: string | null | undefined;
}) {
  return (
    <div className="dash-stat">
      <div className="flex items-center justify-between gap-3">
        <span>{label}</span>
        <span className="dash-stat-icon">
          <Icon className="size-5" />
        </span>
      </div>
      <div className="dash-stat-value">{number(value)}</div>
      {caption && <p>{caption}</p>}
    </div>
  );
}
export function SearchBox({
  value,
  onChange,
  label,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
}) {
  return (
    <div className="dash-search ws-search">
      <Search className="size-4" />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        placeholder={placeholder}
      />
    </div>
  );
}
export function SelectFilter({
  label,
  value,
  onChange,
  options,
  all,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly (readonly [string, string])[];
  /** Label of the "no filter" option; omit for required selects such as sorting. */
  all?: string;
}) {
  return (
    <label className="ws-inline-label">
      <span>{label}</span>
      <select className="ws-select" value={value} onChange={(e) => onChange(e.target.value)}>
        {all && <option value="">{all}</option>}
        {options.map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
/** Psychologist filter; options come from Django with the list, so it adapts to any member count. */
export function PsychologistFilter({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  options: PersonRef[];
}) {
  if (!options.length) return null;
  return (
    <SelectFilter
      label="روان‌شناس"
      value={value}
      onChange={onChange}
      all="همه روان‌شناسان"
      options={options.map((o) => [o.id, o.name] as const)}
    />
  );
}
export function DateRange({
  from,
  to,
  onChange,
}: {
  from: string;
  to: string;
  onChange: (next: { from?: string; to?: string }) => void;
}) {
  return (
    <>
      <label className="ws-inline-label">
        <span>از تاریخ</span>
        <input
          type="date"
          className="ws-select"
          value={from}
          onChange={(e) => onChange({ from: e.target.value })}
        />
      </label>
      <label className="ws-inline-label">
        <span>تا تاریخ</span>
        <input
          type="date"
          className="ws-select"
          value={to}
          onChange={(e) => onChange({ to: e.target.value })}
        />
      </label>
    </>
  );
}
export function ClearFilters({ onClear }: { onClear: () => void }) {
  return (
    <Button variant="ghost" size="sm" onClick={onClear}>
      <X />
      پاک کردن فیلترها
    </Button>
  );
}
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  prefix,
}: {
  tabs: readonly (readonly [T, string])[];
  value: T;
  onChange: (tab: T) => void;
  label: string;
  prefix: string;
}) {
  return (
    <div role="tablist" aria-label={label} className="ws-tabs">
      {tabs.map(([key, text], i) => (
        <button
          key={key}
          role="tab"
          id={`${prefix}-tab-${key}`}
          aria-selected={value === key}
          aria-controls={`${prefix}-panel-${key}`}
          tabIndex={value === key ? 0 : -1}
          onClick={() => onChange(key)}
          onKeyDown={(e) => {
            const dir = e.key === "ArrowLeft" ? 1 : e.key === "ArrowRight" ? -1 : 0;
            const next = tabs[(i + dir + tabs.length) % tabs.length];
            if (dir && next) {
              onChange(next[0]);
              document.getElementById(`${prefix}-tab-${next[0]}`)?.focus();
            }
          }}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
export function TabPanel({
  prefix,
  tab,
  children,
}: {
  prefix: string;
  tab: string;
  children: ReactNode;
}) {
  return (
    <div
      role="tabpanel"
      id={`${prefix}-panel-${tab}`}
      aria-labelledby={`${prefix}-tab-${tab}`}
      className="ws-tab-panel"
    >
      {children}
    </div>
  );
}
