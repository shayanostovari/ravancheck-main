import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  ArrowUpLeft,
  ChevronDown,
  CreditCard,
  FileChartColumn,
  FlaskConical,
  LayoutDashboard,
  LifeBuoy,
  Send,
  Settings2,
  Stethoscope,
  Users,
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
import { DashboardModal } from "@/features/dashboard/modal";
import { number } from "@/features/dashboard/shared";
import { ResultsHostContext, type ResultsHost } from "@/features/results/host";
import { LogoutDialog } from "@/features/auth/session";
import { AppShell, type ShellNavGroup, type ShellNavItem } from "@/features/shell/app-shell";
import { roleAllowsShell } from "@/features/shell/role";
import { AppScopeContext, type AppScope } from "@/features/shell/scope";
import { SUBSCRIPTION_STATUS_LABELS } from "@/features/subscriptions/components";
import {
  CLINIC_QUERY_ROOT,
  clinicAccountApi,
  clinicAccountQueries,
  clinicApi,
  clinicQueries,
  clinicSupportApi,
  clinicSupportQueries,
} from "@/services/clinic-api";
import {
  CLINIC_PREVIEW_SCENARIOS,
  type ClinicCapabilities,
  type ClinicPreviewScenario,
} from "@/types/clinic";
import { ClinicContext } from "./context";
import { ClinicGate, ClinicPermissionState, PersonAvatar, ReadOnlyBadge } from "./ui";

type GatedItem = ShellNavItem & { requires?: keyof ClinicCapabilities };
// Fixed, supported routes only. Visibility follows backend capabilities; CMS content never
// adds private destinations.
export const CLINIC_NAVIGATION: { label: string; items: GatedItem[] }[] = [
  {
    label: "کلینیک",
    items: [
      { title: "داشبورد کلینیک", icon: LayoutDashboard, to: "/clinic" },
      {
        title: "روان‌شناسان",
        icon: Stethoscope,
        to: "/clinic/psychologists",
        requires: "canViewPsychologists",
      },
      { title: "مراجعین کلینیک", icon: Users, to: "/clinic/patients", requires: "canViewPatients" },
      {
        title: "آزمون‌های کلینیک",
        icon: Send,
        to: "/clinic/assignments",
        requires: "canViewAssignments",
      },
      {
        title: "نتایج و تحلیل‌ها",
        icon: FileChartColumn,
        to: "/clinic/results",
        requires: "canViewResults",
      },
    ],
  },
  {
    label: "اشتراک",
    items: [
      {
        title: "اشتراک کلینیک",
        icon: CreditCard,
        to: "/clinic/subscription",
        requires: "canViewSubscription",
      },
    ],
  },
  {
    label: "حساب کاربری",
    items: [
      { title: "پشتیبانی", icon: LifeBuoy, to: "/clinic/support", requires: "canAccessSupport" },
      { title: "تنظیمات حساب", icon: Settings2, to: "/clinic/settings" },
    ],
  },
];
export function clinicNavigation(capabilities: ClinicCapabilities): ShellNavGroup[] {
  return CLINIC_NAVIGATION.map((group) => ({
    label: group.label,
    items: group.items.filter((item) => !item.requires || capabilities[item.requires]),
  })).filter((group) => group.items.length > 0);
}
export const clinicScope: AppScope = {
  role: "clinicManager",
  home: { label: "داشبورد کلینیک", to: "/clinic" },
  Gate: ClinicGate,
  previewEmpty: false,
  account: { api: () => clinicAccountApi(), queries: clinicAccountQueries, scenarioSwitch: false },
  support: { api: () => clinicSupportApi(), queries: clinicSupportQueries },
  paths: {
    settingsProfile: "/clinic/settings/profile",
    settingsSecurity: "/clinic/settings/security",
    settingsBranding: null,
    support: "/clinic/support",
    supportNew: "/clinic/support/new",
    supportTicket: "/clinic/support/$id",
  },
};
export const clinicResultsHost: ResultsHost = {
  role: "clinicManager",
  key: ["clinic", "results"],
  api: () => clinicApi(),
  links: {
    results: "/clinic/results",
    resultsLabel: "نتایج و تحلیل‌های کلینیک",
    result: "/clinic/results/$id",
    patient: "/clinic/patients/$id",
    renew: null,
  },
};

export function ClinicLayout({ children }: { children: ReactNode }) {
  const { data: overview } = useSuspenseQuery(clinicQueries.overview());
  const [scenario, setScenario] = useState<ClinicPreviewScenario>("populated");
  const [notice, setNotice] = useState<{ title: string; detail: string } | null>(null);
  const queryClient = useQueryClient();
  async function choose(next: ClinicPreviewScenario) {
    if (!import.meta.env.DEV || !clinicConfig.preview) return;
    const { setClinicPreviewScenario } = await import("@/mocks/clinic");
    setClinicPreviewScenario(next);
    setScenario(next);
    await queryClient.invalidateQueries({ queryKey: CLINIC_QUERY_ROOT });
  }
  // Leaving the clinic shell drops its preview scenario; clinic caches expire on their own
  // short retention and are cleared outright on logout.
  useEffect(
    () => () => {
      if (import.meta.env.DEV && clinicConfig.preview)
        void import("@/mocks/clinic").then((m) => m.setClinicPreviewScenario("populated"));
    },
    [],
  );
  const notify = (title: string, detail: string) => setNotice({ title, detail });
  const [logoutOpen, setLogoutOpen] = useState(false);
  const logout = () => setLogoutOpen(true);
  // Presentation check on the backend-supplied role; Django enforces the real boundary.
  if (!roleAllowsShell("clinicManager", overview.role))
    return (
      <ClinicPermissionState
        title="این بخش برای حساب شما در دسترس نیست"
        message="داشبورد مدیریت کلینیک فقط برای حساب مدیر کلینیک نمایش داده می‌شود."
      >
        <Button asChild variant="outline">
          <Link to="/">وب‌سایت روانچک</Link>
        </Button>
      </ClinicPermissionState>
    );
  const sub = overview.subscription;
  return (
    <ClinicContext.Provider
      value={{ overview, scenario, resetPreview: () => void choose("populated"), notify }}
    >
      <AppScopeContext.Provider value={clinicScope}>
        <ResultsHostContext.Provider value={clinicResultsHost}>
          <AppShell
            home="/clinic"
            brandCaption="مدیریت کلینیک"
            footerCaption="روانچک · همراه مسیر شناخت"
            navGroups={clinicNavigation(overview.capabilities)}
            rootLabel="مدیریت کلینیک"
            defaultTitle="داشبورد کلینیک"
            drawerDescription="حساب مدیر کلینیک"
            mainId="clinic-content"
            onLogout={logout}
            sidebarExtra={
              <div className="dash-subscription-mini">
                <div className="flex items-center gap-2 text-primary">
                  <span className="dash-dot" />
                  <span>{SUBSCRIPTION_STATUS_LABELS[sub.status]}</span>
                </div>
                <strong className="cl-clamp">{overview.clinic.name}</strong>
                {sub.remainingDays !== null && (
                  <small>{number(sub.remainingDays)} روز باقی‌مانده</small>
                )}
                {overview.capabilities.canViewSubscription && (
                  <Button asChild variant="link" size="sm" className="p-0 h-auto">
                    <Link to="/clinic/subscription">
                      اشتراک کلینیک <ArrowUpLeft />
                    </Link>
                  </Button>
                )}
              </div>
            }
            headerActions={<ReadOnlyBadge className="cl-readonly-header" />}
            account={
              <DropdownMenu dir="rtl">
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="dash-profile" aria-label="منوی حساب کاربری">
                    <PersonAvatar
                      photo={overview.manager.photo}
                      initials={overview.manager.initials}
                      small
                    />
                    <span className="dash-profile-copy">
                      <strong>{overview.manager.displayName}</strong>
                      <small>{overview.manager.accountLabel}</small>
                    </span>
                    <ChevronDown className="size-3" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem asChild>
                    <Link to="/clinic/settings/profile">تنظیمات حساب</Link>
                  </DropdownMenuItem>
                  {overview.capabilities.canViewSubscription && (
                    <DropdownMenuItem asChild>
                      <Link to="/clinic/subscription">اشتراک کلینیک</Link>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onSelect={logout}>خروج از حساب</DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/">وب‌سایت روانچک</Link>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            }
            previewBar={
              clinicConfig.preview && (
                <div className="dash-preview-bar">
                  <span>
                    <FlaskConical className="size-3.5" />
                    نسخه نمایشی مدیر کلینیک · همه اطلاعات، ساختگی است
                  </span>
                  <div className="flex items-center gap-1">
                    {/* Design-review shortcut only: both flags require development mode. */}
                    {dashboardConfig.preview && (
                      <Button asChild variant="ghost" size="sm">
                        <Link to="/dashboard">نمای روان‌شناس (نمایشی)</Link>
                      </Button>
                    )}
                    <DropdownMenu dir="rtl">
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm">
                          حالت نمایش <ChevronDown />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {CLINIC_PREVIEW_SCENARIOS.map(([key, label]) => (
                          <DropdownMenuItem key={key} onSelect={() => void choose(key)}>
                            {label}
                            {scenario === key ? " ✓" : ""}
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
        </ResultsHostContext.Provider>
      </AppScopeContext.Provider>
    </ClinicContext.Provider>
  );
}
