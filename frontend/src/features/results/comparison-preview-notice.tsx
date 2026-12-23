import { dashboardConfig } from "@/config/dashboard";

export function ComparisonPreviewNotice({
  preview = dashboardConfig.preview,
}: {
  preview?: boolean;
}) {
  if (!preview) return null;
  return <span className="rp-demo">داده‌های نمودار و جدول، نمونه نمایشی هستند</span>;
}
