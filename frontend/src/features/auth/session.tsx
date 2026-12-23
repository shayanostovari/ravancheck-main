import { useState } from "react";
import { Link, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { Clock, ShieldAlert, ShieldCheck, Unplug, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { authConfig } from "@/config/auth";
import { DashboardModal } from "@/features/dashboard/modal";
import { FormNotice } from "@/features/settings/shared";
import { AUTH_QUERY_ROOT, authQueries, authService, type AuthService } from "@/services/auth-api";
import { AuthApiError, type AccountRole, type AccountSession } from "@/types/auth";
import { flowMemory } from "./flow-memory";
import { accessFor, destinationAfterSignIn, returnPathFor } from "./logic";

export type AccessBlock = "expired" | "denied" | "restricted" | "failure" | "unavailable";
/** Thrown before a private area loads anything, so no private screen or request starts. */
export class AccessBlockedError extends Error {
  readonly block: AccessBlock;
  readonly home: string | null;
  readonly returnTo: string | undefined;
  constructor(block: AccessBlock, home: string | null = null, returnTo?: string) {
    super(block);
    this.block = block;
    this.home = home;
    this.returnTo = returnTo;
  }
}
const isPrivate = (key: readonly unknown[]) => key[0] !== AUTH_QUERY_ROOT[0];
/** Drops every cached private response (dashboard, clinic, reports, patients, account). */
export function dropPrivateCaches(queryClient: QueryClient) {
  queryClient.removeQueries({ predicate: (query) => isPrivate(query.queryKey) });
}

/**
 * Presentation guard for the private areas, run before their data loads. It asks Django (through
 * the session service) who is signed in and only then lets the area render. It is not
 * authorization: Django must still check every request.
 */
export async function requireAccess(
  queryClient: QueryClient,
  shell: AccountRole,
  pathname: string,
  service: AuthService = authService,
) {
  if (import.meta.env.DEV && authConfig.preview) {
    const before = (await import("@/mocks/auth")).authPreviewState();
    const { openPreviewArea, authPreviewState } = await import("@/mocks/auth");
    openPreviewArea(shell);
    if (authPreviewState().openRole !== before.openRole)
      queryClient.removeQueries({ queryKey: authQueries.session().queryKey });
  }
  const returnTo = returnPathFor(pathname);
  let session: AccountSession;
  try {
    session = await queryClient.fetchQuery(authQueries.session(service));
  } catch (error) {
    // An outage is reported as an outage: it never signs the user out or shows private data.
    throw new AccessBlockedError(
      error instanceof AuthApiError && error.kind === "unavailable" ? "unavailable" : "failure",
      null,
      returnTo,
    );
  }
  const decision = accessFor(shell, session);
  if (decision.kind === "granted") return;
  dropPrivateCaches(queryClient);
  if (decision.kind === "login")
    throw redirect({ to: "/login", search: returnTo ? { redirect: returnTo } : {}, replace: true });
  throw new AccessBlockedError(decision.kind, decision.kind === "denied" ? decision.home : null, returnTo);
}

const STATES: Record<AccessBlock, { icon: LucideIcon; title: string; text: string }> = {
  expired: {
    icon: Clock,
    title: "نشست شما به پایان رسیده است",
    text: "برای ادامه، دوباره وارد حساب کاربری خود شوید.",
  },
  denied: {
    icon: ShieldCheck,
    title: "اجازه دسترسی به این بخش را ندارید",
    text: "این بخش برای نوع حساب شما در نظر گرفته نشده است.",
  },
  restricted: {
    icon: ShieldAlert,
    title: "دسترسی این حساب محدود شده است",
    text: "در حال حاضر امکان استفاده از این حساب فراهم نیست.",
  },
  failure: {
    icon: Unplug,
    title: "بررسی حساب کاربری ممکن نشد",
    text: "ارتباط با سرویس برقرار نشد. این به معنای پایان نشست شما نیست؛ کمی بعد دوباره تلاش کنید.",
  },
  unavailable: {
    icon: Unplug,
    title: "حساب کاربری در دسترس نیست",
    text: "سرویس حساب کاربری روانچک هنوز متصل نشده است. ورود و دسترسی واقعی باید توسط سرویس روانچک تأیید شود.",
  },
};
/** Session-expired, permission-denied, restricted and outage screens of the private areas. */
export function AccessState({ error }: { error: AccessBlockedError }) {
  const router = useRouter();
  const { icon: Icon, title, text } = STATES[error.block];
  const outage = error.block === "failure" || error.block === "unavailable";
  return (
    <div className="dash-exception" role="alert">
      <Icon className="size-10 text-primary" aria-hidden="true" />
      <h1>{title}</h1>
      <p>{text}</p>
      <div className="flex gap-3">
        {outage && <Button onClick={() => router.invalidate()}>تلاش دوباره</Button>}
        {(error.block === "expired" || error.block === "unavailable") && (
          <Button asChild variant={outage ? "outline" : "default"}>
            <Link to="/login" search={error.returnTo ? { redirect: error.returnTo } : {}}>
              {error.block === "expired" ? "ورود دوباره" : "صفحه ورود"}
            </Link>
          </Button>
        )}
        {error.block === "denied" && error.home && (
          <Button asChild>
            <Link to={error.home as "/dashboard"}>رفتن به فضای حساب من</Link>
          </Button>
        )}
        <Button variant="link" asChild>
          <Link to="/">وب‌سایت روانچک</Link>
        </Button>
      </div>
    </div>
  );
}

/**
 * Continues after Django confirmed a session: previous private data is dropped, the confirmed
 * session is remembered in memory, and the user goes to the role's own area.
 */
export function useCompleteSignIn() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return async (session: AccountSession, requested?: unknown) => {
    if (session.state !== "authenticated" || !session.account) return false;
    flowMemory.clear();
    dropPrivateCaches(queryClient);
    queryClient.setQueryData(authQueries.session().queryKey, session);
    await navigate({
      to: destinationAfterSignIn(session.account.role, requested) as "/dashboard",
      replace: true,
    });
    return true;
  };
}

/** Confirms logout with Django first; private data is cleared only after a confirmed answer. */
export function LogoutDialog({
  open,
  onOpenChange,
  service = authService,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  service?: AuthService;
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  async function logout() {
    if (pending) return;
    setPending(true);
    setFailed(false);
    try {
      await service.logout();
    } catch {
      // Unknown outcome: nothing is cleared and the user is told the session may still be open.
      setFailed(true);
      setPending(false);
      return;
    }
    flowMemory.clear();
    await queryClient.cancelQueries();
    queryClient.clear();
    queryClient.setQueryData(authQueries.session().queryKey, { state: "unauthenticated", account: null });
    await navigate({ to: "/login", replace: true });
  }
  return (
    <DashboardModal
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setFailed(false);
        onOpenChange(next);
      }}
      title="خروج از حساب"
      description={
        authConfig.preview
          ? "نسخه نمایشی: ورود واقعی انجام نشده است. با خروج، اطلاعات موقت نمایش پاک می‌شود و به صفحه ورود بازمی‌گردید."
          : "با خروج، اطلاعات این حساب از این مرورگر پاک می‌شود و به صفحه ورود بازمی‌گردید."
      }
    >
      {failed && (
        <div className="mt-4">
          <FormNotice tone="error">
            خروج از حساب تأیید نشد و ممکن است نشست شما هنوز فعال باشد. دوباره تلاش کنید.
          </FormNotice>
        </div>
      )}
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>
          انصراف
        </Button>
        <Button disabled={pending} onClick={() => void logout()}>
          {pending ? "در حال خروج…" : "خروج از حساب"}
        </Button>
      </div>
    </DashboardModal>
  );
}
