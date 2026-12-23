import {
  Outlet,
  createFileRoute,
  Link,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { DashboardLayout } from "@/features/dashboard/layout";
import { dashboardOverviewOptions } from "@/services/dashboard-api";
import { subscriptionQueries } from "@/services/subscription-api";
import { dashboardHead } from "@/features/dashboard/page-head";
import { AccessBlockedError, AccessState, requireAccess } from "@/features/auth/session";

export const Route = createFileRoute("/dashboard")({
  ssr: false,
  head: () => dashboardHead("حساب حرفه‌ای روان‌شناس", "فضای خصوصی حساب حرفه‌ای روانچک."),
  // Runs before any private data is requested: no dashboard screen renders until Django's
  // session answer is known. Django still checks every request.
  beforeLoad: ({ context, location }) =>
    requireAccess(context.queryClient, "psychologist", location.pathname),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(dashboardOverviewOptions()),
      context.queryClient.ensureQueryData(subscriptionQueries.overview()),
    ]),
  component: DashboardRoute,
  pendingComponent: DashboardPending,
  errorComponent: DashboardError,
});
function DashboardRoute() {
  return (
    <DashboardLayout>
      <Outlet />
    </DashboardLayout>
  );
}
function DashboardPending() {
  return (
    <div className="dash-exception" role="status">
      <h1>در حال بارگذاری حساب حرفه‌ای…</h1>
    </div>
  );
}
function DashboardError({ error }: ErrorComponentProps) {
  const router = useRouter();
  if (error instanceof AccessBlockedError) return <AccessState error={error} />;
  return (
    <div className="dash-exception">
      <h1>حساب حرفه‌ای در دسترس نیست</h1>
      <p>
        سرویس حساب متصل نیست یا دسترسی معتبر فراهم نشده است. ورود و دسترسی واقعی باید توسط سرویس
        روانچک تأیید شود.
      </p>
      <div className="flex gap-3">
        <Button onClick={() => router.invalidate()}>تلاش دوباره</Button>
        <Button variant="outline" asChild>
          <Link to="/login">صفحه ورود</Link>
        </Button>
        <Button variant="link" asChild>
          <Link to="/">وب‌سایت روانچک</Link>
        </Button>
      </div>
    </div>
  );
}
