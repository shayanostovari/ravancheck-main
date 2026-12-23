import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  LayoutDashboard,
  LibraryBig,
  Users,
  Send,
  FileChartColumn,
  CreditCard,
  ReceiptText,
  LifeBuoy,
  Settings2,
  Plus,
  ChevronDown,
  ArrowUpLeft,
  FlaskConical,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { clinicConfig } from "@/config/clinic";
import { dashboardConfig } from "@/config/dashboard";
import { AppShell, type ShellNavGroup } from "@/features/shell/app-shell";
import { roleAllowsShell } from "@/features/shell/role";
import { AppScopeContext, psychologistScope } from "@/features/shell/scope";
import { dashboardOverviewOptions } from "@/services/dashboard-api";
import { subscriptionQueries } from "@/services/subscription-api";
import type { DashboardPreviewState } from "@/types/dashboard";
import { SUBSCRIPTION_STATUS_LABELS } from "@/features/subscriptions/components";
import { LogoutDialog } from "@/features/auth/session";
import { DashboardContext } from "./context";
import { previewOverview } from "./preview-state";
import { DashboardModal } from "./modal";
import { InitialAvatar, number } from "./shared";

const navigation: ShellNavGroup[] = [
  {
    label: "ارزیابی و مراجعین",
    items: [
      { title: "داشبورد", icon: LayoutDashboard, to: "/dashboard" },
      { title: "بانک آزمون‌ها", icon: LibraryBig, to: "/dashboard/assessments" },
      { title: "مراجعین", icon: Users, to: "/dashboard/patients" },
      { title: "آزمون‌های ارسالی", icon: Send, to: "/dashboard/assignments" },
      { title: "نتایج و تحلیل‌ها", icon: FileChartColumn, to: "/dashboard/results" },
    ],
  },
  {
    label: "امور مالی",
    items: [
      { title: "اشتراک من", icon: CreditCard, to: "/dashboard/subscription" },
      { title: "تراکنش‌ها", icon: ReceiptText, to: "/dashboard/transactions" },
    ],
  },
  {
    label: "حساب کاربری",
    items: [
      { title: "پشتیبانی", icon: LifeBuoy, to: "/dashboard/support" },
      { title: "تنظیمات", icon: Settings2, to: "/dashboard/settings" },
    ],
  },
];
const PREVIEW_STATES = [
  ["populated", "اطلاعات نمونه"],
  ["empty", "اولین استفاده"],
  ["expired", "منقضی با مهلت نتایج"],
  ["expiredClosed", "پایان مهلت نتایج"],
  ["clinic", "عضویت کلینیک"],
  ["noSubscription", "بدون اشتراک"],
  ["noPlans", "بدون پلن قابل انتخاب"],
  ["denied", "دسترسی غیرمجاز"],
  ["error", "خطای دریافت"],
  ["loading", "در حال بارگذاری"],
] as const;
export function DashboardLayout({ children }: { children: ReactNode }) {
  const { data: source } = useSuspenseQuery(dashboardOverviewOptions());
  const [state, setState] = useState<DashboardPreviewState>("populated");
  const [notice, setNotice] = useState<{ title: string; detail: string } | null>(null);
  const { data: subscription } = useSuspenseQuery(subscriptionQueries.overview(state));
  const baseData = dashboardConfig.preview ? previewOverview(source, state) : source;
  const data = {
    ...baseData,
    capabilities: {
      ...baseData.capabilities,
      canAssign: subscription.current.capabilities.canCreateAssessment,
      canRegisterPatient: subscription.current.capabilities.canRegisterPatient,
      canEditPatient: subscription.current.capabilities.canEditPatient,
      canUploadDocuments: subscription.current.capabilities.canUploadDocuments,
      canViewResults: subscription.current.capabilities.canViewResults,
      canViewReports: false,
    },
  };
  function openFeature(title: string, detail?: string) {
    setNotice({
      title,
      detail:
        detail ??
        "این بخش در مرحله بعد تکمیل می‌شود. در این مرحله، فقط نمای کلی داشبورد آماده است؛ هیچ اطلاعاتی ثبت یا ارسال نشده است.",
    });
  }
  const [logoutOpen, setLogoutOpen] = useState(false);
  const logout = () => setLogoutOpen(true);
  // Presentation check on the backend-supplied role; Django enforces the real boundary.
  if (!roleAllowsShell("psychologist", source.profile.role))
    return (
      <div className="dash-exception" role="alert">
        <ShieldCheck className="size-10 text-primary" />
        <h1>این بخش برای حساب شما در دسترس نیست</h1>
        <p>فضای کاری روان‌شناس فقط برای حساب‌های روان‌شناس نمایش داده می‌شود.</p>
        <Button asChild variant="outline">
          <Link to="/">وب‌سایت روانچک</Link>
        </Button>
      </div>
    );
  return (
    <DashboardContext.Provider
      value={{ data, subscription, state, openFeature, resetPreview: () => setState("populated") }}
    >
      <AppScopeContext.Provider value={{ ...psychologistScope, previewEmpty: state === "empty" }}>
        <AppShell
          home="/dashboard"
          brandCaption="فضای حرفه‌ای شما"
          footerCaption="روانچک · همراه مسیر شناخت"
          navGroups={navigation}
          rootLabel="فضای کاری"
          defaultTitle="داشبورد"
          drawerDescription="حساب حرفه‌ای روان‌شناس"
          mainId="dashboard-content"
          onLogout={logout}
          sidebarExtra={
            <div className="dash-subscription-mini">
              <div className="flex items-center gap-2 text-primary">
                <span className="dash-dot" />
                <span>{SUBSCRIPTION_STATUS_LABELS[subscription.current.status]}</span>
              </div>
              <strong>
                {subscription.current.remainingDays === null
                  ? "وضعیت اشتراک را بررسی کنید"
                  : `${number(subscription.current.remainingDays)} روز باقی‌مانده`}
              </strong>
              <Button asChild variant="link" size="sm" className="p-0 h-auto">
                <Link to="/dashboard/subscription">
                  مدیریت اشتراک <ArrowUpLeft />
                </Link>
              </Button>
            </div>
          }
          headerActions={
            data.capabilities.canAssign ? (
              <Button asChild variant="default" className="dash-create-header">
                <Link to="/dashboard/assignments/new">
                  <Plus />
                  ایجاد آزمون جدید
                </Link>
              </Button>
            ) : (
              <Button variant="default" className="dash-create-header" disabled>
                <Plus />
                ایجاد آزمون جدید
              </Button>
            )
          }
          account={
            <DropdownMenu dir="rtl">
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="dash-profile" aria-label="منوی حساب کاربری">
                  <InitialAvatar initials={data.profile.initials} small />
                  <span className="dash-profile-copy">
                    <strong>{data.profile.name}</strong>
                    <small>{data.profile.accountLabel}</small>
                  </span>
                  <ChevronDown className="size-3" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <Link to="/dashboard/settings/profile">تنظیمات حساب</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/dashboard/subscription">اشتراک من</Link>
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={logout}>
                  خروج از حساب
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/">وب‌سایت روانچک</Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          }
          previewBar={
            dashboardConfig.preview && (
              <div className="dash-preview-bar">
                <span>
                  <FlaskConical className="size-3.5" />
                  نسخه نمایشی · همه اطلاعات، ساختگی است
                </span>
                <div className="flex items-center gap-1">
                  {/* Design-review shortcut only: both flags require development mode. */}
                  {clinicConfig.preview && (
                    <Button asChild variant="ghost" size="sm">
                      <Link to="/clinic">نمای مدیر کلینیک (نمایشی)</Link>
                    </Button>
                  )}
                  <DropdownMenu dir="rtl">
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="sm">
                        حالت نمایش <ChevronDown />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {PREVIEW_STATES.map(([key, label]) => (
                        <DropdownMenuItem key={key} onSelect={() => setState(key)}>
                          {label}
                          {state === key ? " ✓" : ""}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            )
          }
          overlays={
            <>
            <LogoutDialog open={logoutOpen} onOpenChange={setLogoutOpen} />
            <DashboardModal
              open={notice !== null}
              onOpenChange={(open) => {
                if (!open) setNotice(null);
              }}
              title={notice?.title ?? "روانچک"}
              description={notice?.detail ?? ""}
            >
              <div className="mt-6 flex justify-end gap-2">
                <Button variant="outline" onClick={() => setNotice(null)}>
                  بستن
                </Button>
              </div>
            </DashboardModal>
            </>
          }
        >
          {children}
        </AppShell>
      </AppScopeContext.Provider>
    </DashboardContext.Provider>
  );
}
