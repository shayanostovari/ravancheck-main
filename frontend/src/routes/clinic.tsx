import {
  Outlet,
  createFileRoute,
  Link,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { ClinicLayout } from "@/features/clinic/layout";
import { dashboardHead } from "@/features/dashboard/page-head";
import { clinicQueries } from "@/services/clinic-api";
import { AccessBlockedError, AccessState, requireAccess } from "@/features/auth/session";

// Independent clinic-manager application. Client-only and noindex like every private area.
export const Route = createFileRoute("/clinic")({
  ssr: false,
  head: () => dashboardHead("مدیریت کلینیک", "فضای خصوصی حساب مدیر کلینیک روانچک."),
  // Session and role are confirmed before any clinic data is requested.
  beforeLoad: ({ context, location }) =>
    requireAccess(context.queryClient, "clinicManager", location.pathname),
  loader: ({ context }) => context.queryClient.ensureQueryData(clinicQueries.overview()),
  component: ClinicRoute,
  pendingComponent: ClinicPending,
  errorComponent: ClinicError,
});
function ClinicRoute() {
  return (
    <ClinicLayout>
      <Outlet />
    </ClinicLayout>
  );
}
function ClinicPending() {
  return (
    <div className="dash-exception" role="status">
      <h1>در حال بارگذاری داشبورد کلینیک…</h1>
    </div>
  );
}
function ClinicError({ error }: ErrorComponentProps) {
  const router = useRouter();
  if (error instanceof AccessBlockedError) return <AccessState error={error} />;
  return (
    <div className="dash-exception" role="alert">
      <h1>داشبورد کلینیک در دسترس نیست</h1>
      <p>
        سرویس مدیریت کلینیک متصل نیست یا دسترسی معتبر مدیر کلینیک فراهم نشده است. ورود و نقش حساب
        باید توسط سرویس روانچک تأیید شود.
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
