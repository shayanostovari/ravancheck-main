import { createFileRoute } from "@tanstack/react-router";
import { dashboardHead } from "@/features/dashboard/page-head";
import { SettingsShell } from "@/features/settings/page";
import { ProfileSettings } from "@/features/settings/profile";

export const Route = createFileRoute("/clinic/settings/profile")({
  head: () => dashboardHead("اطلاعات حساب کاربری", "تنظیمات خصوصی حساب مدیر کلینیک."),
  component: Page,
});
function Page() {
  return (
    <SettingsShell
      title="اطلاعات حساب کاربری"
      description="نام، نام خانوادگی و تصویر پروفایل خود را مدیریت کنید."
    >
      <ProfileSettings />
    </SettingsShell>
  );
}
