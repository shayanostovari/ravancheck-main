import { createFileRoute } from "@tanstack/react-router";
import { dashboardHead } from "@/features/dashboard/page-head";
import { SettingsShell } from "@/features/settings/page";
import { SecuritySettings } from "@/features/settings/security";

export const Route = createFileRoute("/dashboard/settings/security")({
  head: () => dashboardHead("امنیت حساب", "تنظیمات خصوصی حساب روانچک."),
  component: Page,
});
function Page() {
  return (
    <SettingsShell title="امنیت حساب" description="رمز عبور ورود با شماره موبایل را تعیین یا تغییر دهید.">
      <SecuritySettings />
    </SettingsShell>
  );
}
