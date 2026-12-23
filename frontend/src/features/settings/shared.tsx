import { useEffect, useState, type ReactNode } from "react";
import { Link, useBlocker } from "@tanstack/react-router";
import { CircleAlert, CircleCheck, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DashboardModal } from "@/features/dashboard/modal";
import { dashboardConfig } from "@/config/dashboard";
import { useQueryClient } from "@tanstack/react-query";
import { useAppScope } from "@/features/shell/scope";

export const SETTINGS_TABS = [
  { to: "/dashboard/settings/profile", label: "اطلاعات حساب کاربری" },
  { to: "/dashboard/settings/security", label: "امنیت حساب" },
  { to: "/dashboard/settings/branding", label: "لوگوی اختصاصی" },
] as const;

export function SettingsNav() {
  const { paths } = useAppScope();
  // Shared labels; destinations come from the role scope. A null path hides its tab.
  const tabs = [
    { to: paths.settingsProfile, label: SETTINGS_TABS[0].label },
    { to: paths.settingsSecurity, label: SETTINGS_TABS[1].label },
    ...(paths.settingsBranding ? [{ to: paths.settingsBranding, label: SETTINGS_TABS[2].label }] : []),
  ];
  return (
    <nav aria-label="بخش‌های تنظیمات" className="set-tabs">
      {tabs.map((tab) => (
        <Link key={tab.to} to={tab.to as "/dashboard/settings/profile"} className="set-tab" activeProps={{ "aria-current": "page", className: "set-tab-active" }}>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

/** Preview-only account scenario switcher; production never renders or imports it. */
export function AccountScenarioSwitch() {
  const queryClient = useQueryClient();
  const [value, setValue] = useState("complete");
  if (!dashboardConfig.preview) return null;
  return (
    <label className="ws-inline-label set-scenario">
      <span>سناریوی نمایشی حساب</span>
      <select
        className="ws-select"
        value={value}
        onChange={async (event) => {
          const next = event.target.value as "complete" | "minimal" | "restricted";
          setValue(next);
          if (!import.meta.env.DEV) return;
          const { setAccountPreviewScenario } = await import("@/mocks/account");
          setAccountPreviewScenario(next);
          await queryClient.invalidateQueries({ queryKey: ["account"] });
        }}
      >
        <option value="complete">حساب کامل (رمز، تصویر و لوگو)</option>
        <option value="minimal">بدون شماره نظام، تصویر، رمز و لوگو</option>
        <option value="restricted">ویرایش غیرمجاز</option>
      </select>
    </label>
  );
}

/** Warns before leaving a form with unsaved changes (in-app navigation and tab close). */
export function UnsavedChangesGuard({ when }: { when: boolean }) {
  const blocker = useBlocker({ shouldBlockFn: () => when, enableBeforeUnload: when, withResolver: true });
  return (
    <DashboardModal
      open={blocker.status === "blocked"}
      onOpenChange={(open) => !open && blocker.status === "blocked" && blocker.reset()}
      title="تغییرات ذخیره نشده‌اند"
      description="اگر از این صفحه خارج شوید، تغییرات ذخیره‌نشده از بین می‌رود."
    >
      <div className="ws-form-actions mt-5">
        <Button variant="outline" onClick={() => blocker.status === "blocked" && blocker.reset()}>
          ماندن در صفحه
        </Button>
        <Button onClick={() => blocker.status === "blocked" && blocker.proceed()}>خروج بدون ذخیره</Button>
      </div>
    </DashboardModal>
  );
}

export function FormNotice({ tone, children }: { tone: "error" | "success" | "info"; children: ReactNode }) {
  const Icon = tone === "error" ? CircleAlert : tone === "success" ? CircleCheck : ShieldCheck;
  return (
    <div className={`set-notice set-notice-${tone}`} role={tone === "error" ? "alert" : "status"}>
      <Icon className="size-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Temporary browser preview for a locally selected image; the object URL is always released. */
export function useObjectUrl(file: File | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

export function UploadProgressBar({ value }: { value: number | null }) {
  if (value === null) return null;
  const percent = Math.round(value * 100);
  return (
    <div className="set-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="پیشرفت ارسال فایل">
      <span style={{ width: `${percent}%` }} />
    </div>
  );
}
