import { createFileRoute } from "@tanstack/react-router";
import { dashboardHead } from "@/features/dashboard/page-head";
import { SettingsShell } from "@/features/settings/page";
import { ProfileSettings } from "@/features/settings/profile";

export const Route = createFileRoute("/dashboard/settings/profile")({
  head: () => dashboardHead("اطلاعات حساب کاربری", "تنظیمات خصوصی حساب روانچک."),
  component: Page,
});
function Page() {
  return (
    <SettingsShell title="اطلاعات حساب کاربری" description="نام، نام خانوادگی، شماره نظام و تصویر پروفایل خود را مدیریت کنید.">
      <ProfileSettings />
    </SettingsShell>
  );
}
