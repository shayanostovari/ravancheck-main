import type { DashboardOverview, DashboardPreviewState } from "@/types/dashboard";
// These scenarios are explicit development fixtures, never date-based permissions.
export function previewOverview(
  data: DashboardOverview,
  state: DashboardPreviewState,
): DashboardOverview {
  if (state === "empty")
    return {
      ...data,
      statistics: { patients: 0, completed: 0, pending: 0 },
      activity: [],
      assignments: [],
      patients: [],
    };
  if (state === "expired")
    return {
      ...data,
      capabilities: {
        ...data.capabilities,
        canAssign: false,
        canRegisterPatient: false,
        canEditPatient: false,
        canUploadDocuments: false,
      },
      subscription: {
        ...data.subscription,
        status: "expired",
        remainingDays: 0,
        accessMessage:
          "اعتبار اشتراک شما به پایان رسیده است. برای ایجاد آزمون جدید، اشتراک خود را تمدید کنید. مهلت مشاهده نتایج قبلی: تا ۱۷ فروردین ۱۴۰۶ (داده نمونه).",
      },
    };
  return data;
}
