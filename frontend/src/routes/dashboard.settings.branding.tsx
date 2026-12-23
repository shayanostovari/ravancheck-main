import { createFileRoute } from "@tanstack/react-router";
import { dashboardHead } from "@/features/dashboard/page-head";
import { SettingsShell } from "@/features/settings/page";
import { BrandingSettings } from "@/features/settings/branding";

export const Route = createFileRoute("/dashboard/settings/branding")({
  head: () => dashboardHead("لوگوی اختصاصی", "تنظیمات خصوصی حساب روانچک."),
  component: Page,
});
function Page() {
  return (
    <SettingsShell title="لوگوی اختصاصی" description="لوگوی حرفه‌ای خود را برای گزارش‌های تحلیلی بارگذاری کنید.">
      <BrandingSettings />
    </SettingsShell>
  );
}
