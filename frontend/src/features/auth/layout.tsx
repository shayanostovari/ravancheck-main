import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, FlaskConical, Info, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PublicLayout } from "@/components/layouts/public-layout";
import { authConfig } from "@/config/auth";
import { ContentLink } from "@/features/content/links";
import { ContentImage } from "@/features/content/media";
import { AUTH_QUERY_ROOT, authQueries } from "@/services/auth-api";
import type { AccountRole, AuthPageKey, AuthenticationContext } from "@/types/auth";
import { EMPTY_AUTH_CONTEXT } from "./adapter";

// Fixed headings used until (or unless) Django supplies editorial titles.
const DEFAULT_TITLES: Record<AuthPageKey, string> = {
  login: "ورود به حساب کاربری",
  register: "ایجاد حساب کاربری",
  forgotPassword: "بازیابی رمز عبور",
  resetPassword: "تعیین رمز عبور جدید",
};

/** Editorial content for the sign-in pages. When it cannot be read the forms still work. */
export function useAuthContext(): AuthenticationContext {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const query = useQuery({ ...authQueries.context(), enabled: hydrated });
  return query.data ?? EMPTY_AUTH_CONTEXT;
}

export function AuthenticationHeader({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description: string | null;
}) {
  return (
    <header className="auth-header">
      <span className="auth-header-icon" aria-hidden="true">
        <Icon className="size-6" />
      </span>
      <h1 id="auth-title">{title}</h1>
      {description && <p>{description}</p>}
    </header>
  );
}

/** Shared frame of every sign-in page: public header and footer, form card, optional side panel. */
export function AuthenticationLayout({
  page,
  icon,
  context,
  children,
  footer,
}: {
  page: AuthPageKey;
  icon: LucideIcon;
  context: AuthenticationContext;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { content } = context;
  const copy = content.pages[page];
  const hasAside = Boolean(content.image) || content.sections.length > 0 || Boolean(content.contactNote);
  return (
    <PublicLayout>
      <div className="page-width">
        <div className={`auth-shell ${hasAside ? "auth-shell-split" : ""}`}>
          <section className="auth-card" aria-labelledby="auth-title">
            <AuthenticationHeader
              icon={icon}
              title={copy.title ?? DEFAULT_TITLES[page]}
              description={copy.description}
            />
            {copy.notices.map((notice) => (
              <div key={notice.id} className={`auth-notice auth-notice-${notice.tone}`} role="note">
                {notice.tone === "warning" ? <CircleAlert className="size-4 shrink-0" /> : <Info className="size-4 shrink-0" />}
                <div className="min-w-0">
                  {notice.title && <strong>{notice.title}</strong>}
                  <p>{notice.text}</p>
                </div>
              </div>
            ))}
            {children}
            {copy.helpText && <p className="auth-help">{copy.helpText}</p>}
            {footer && <div className="auth-footer">{footer}</div>}
            <nav className="auth-links" aria-label="پیوندهای راهنما">
              {/* Legal pages are fixed application routes; their content is Django-managed. */}
              <Link to="/terms">قوانین و مقررات</Link>
              <Link to="/privacy">حریم خصوصی</Link>
              {content.supportLinks.map((link) => (
                <ContentLink key={link.id} destination={link.destination}>
                  {link.label}
                </ContentLink>
              ))}
            </nav>
          </section>
          {hasAside && (
            <aside className="auth-aside" aria-label="اطلاعات تکمیلی">
              {/* Optional Django image only; nothing is drawn in its place when it is missing. */}
              <ContentImage media={content.image} fallback={null} className="auth-aside-image" />
              {content.sections.map((section) => (
                <div key={section.id} className="auth-aside-section">
                  {section.title && <h2>{section.title}</h2>}
                  <p>{section.text}</p>
                </div>
              ))}
              {content.contactNote && <p className="auth-aside-note">{content.contactNote}</p>}
            </aside>
          )}
        </div>
        <AuthPreviewPanel />
      </div>
    </PublicLayout>
  );
}

/** Development-only switcher for the synthetic sign-in scenarios; never rendered in production. */
export function AuthPreviewPanel() {
  const client = useQueryClient();
  const [mocks, setMocks] = useState<typeof import("@/mocks/auth") | null>(null);
  const [, refresh] = useState(0);
  useEffect(() => {
    if (import.meta.env.DEV && authConfig.preview) void import("@/mocks/auth").then(setMocks);
  }, []);
  if (!mocks) return null;
  const state = mocks.authPreviewState();
  const changed = () => {
    refresh((n) => n + 1);
    void client.invalidateQueries({ queryKey: AUTH_QUERY_ROOT });
  };
  return (
    <details className="ed-preview auth-preview">
      <summary>
        <FlaskConical className="inline size-3.5" /> نسخه نمایشی — سناریوهای ساختگی ورود
      </summary>
      <p>
        این بخش فقط در حالت توسعه دیده می‌شود. هیچ پیامکی ارسال نمی‌شود، هیچ حسابی ساخته نمی‌شود و
        ورود واقعی انجام نمی‌شود. در پاسخ موفق، هر کد {state.codeLength.toLocaleString("fa-IR")} رقمی و هر
        رمز عبور پذیرفته می‌شود و چیزی ذخیره نمی‌شود.
      </p>
      <div className="auth-preview-grid">
        <label className="ws-inline-label">
          <span>پاسخ سرویس</span>
          <select
            className="ws-select"
            value={state.scenario}
            onChange={(e) => {
              mocks.setAuthScenario(e.target.value as typeof state.scenario);
              changed();
            }}
          >
            {mocks.AUTH_SCENARIOS.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="ws-inline-label">
          <span>حساب نمایشی</span>
          <select
            className="ws-select"
            value={state.role}
            onChange={(e) => {
              mocks.setAuthPreviewRole(e.target.value as AccountRole);
              changed();
            }}
          >
            <option value="psychologist">روان‌شناس</option>
            <option value="clinicManager">مدیر کلینیک</option>
          </select>
        </label>
        <label className="ws-inline-label">
          <span>طول کد</span>
          <select
            className="ws-select"
            value={state.codeLength}
            onChange={(e) => {
              mocks.setAuthPreviewCodeLength(Number(e.target.value));
              changed();
            }}
          >
            {[4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n.toLocaleString("fa-IR")} رقم
              </option>
            ))}
          </select>
        </label>
        <label className="ws-inline-label">
          <span>وضعیت نشست</span>
          <select
            className="ws-select"
            value={state.sessionScenario}
            onChange={(e) => {
              mocks.setSessionScenario(e.target.value as typeof state.sessionScenario);
              changed();
            }}
          >
            {mocks.SESSION_SCENARIOS.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <Button asChild variant="link" size="sm" className="h-auto p-0">
          <Link to="/dashboard">فضای روان‌شناس</Link>
        </Button>
        <Button asChild variant="link" size="sm" className="h-auto p-0">
          <Link to="/clinic">داشبورد کلینیک</Link>
        </Button>
      </div>
    </details>
  );
}
