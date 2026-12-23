import { createFileRoute } from "@tanstack/react-router";
import { dashboardHead } from "@/features/dashboard/page-head";
import { SettingsShell } from "@/features/settings/page";
import { SecuritySettings } from "@/features/settings/security";

export const Route = createFileRoute("/clinic/settings/security")({
  head: () => dashboardHead("امنیت حساب", "تنظیمات خصوصی امنیت حساب مدیر کلینیک."),
  component: Page,
});
function Page() {
  return (
    <SettingsShell title="امنیت حساب" description="رمز عبور حساب خود را تعیین یا تغییر دهید.">
      <SecuritySettings />
    </SettingsShell>
  );
}
