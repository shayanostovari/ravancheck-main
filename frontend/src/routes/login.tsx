import { createFileRoute } from "@tanstack/react-router";
import { LoginScreen } from "@/features/auth/login";
import { authHead } from "@/lib/auth-head";

export const Route = createFileRoute("/login")({
  // `redirect` is only a request: it is validated against the Django-confirmed role after sign-in.
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => {
    const redirect = search["redirect"];
    return typeof redirect === "string" ? { redirect } : {};
  },
  head: () => authHead("ورود به حساب کاربری", "ورود روان‌شناسان و مدیران کلینیک به حساب روانچک."),
  component: LoginPage,
});
function LoginPage() {
  const { redirect } = Route.useSearch();
  return <LoginScreen redirect={redirect} />;
}
