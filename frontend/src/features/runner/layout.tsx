import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import approvedLogo from "@/assets/ravancheck-logo.jpg.asset.json";
import { runnerConfig } from "@/config/runner";
import { ContentImage } from "@/features/content/media";
import type { RunnerBrand } from "@/types/runner";

export const fa = (value: number) => new Intl.NumberFormat("fa-IR").format(value);

/** Minimal header: approved logo only, plus Django-authorized psychologist or clinic branding. */
export function AssessmentRunnerHeader({ brand }: { brand?: RunnerBrand | null }) {
  const [logoFailed, setLogoFailed] = useState(false);
  return (
    <header className="rn-header">
      <div className="rn-header-inner">
        <div className="rn-brand">
          {logoFailed ? (
            <span className="rn-brand-mark" aria-hidden="true">
              ر
            </span>
          ) : (
            <img
              src={approvedLogo.url}
              alt=""
              width={36}
              height={36}
              onError={() => setLogoFailed(true)}
            />
          )}
          <span>روانچک</span>
        </div>
        {brand && (
          <div className="rn-brand rn-brand-partner">
            <span dir="auto">{brand.name}</span>
            {brand.logo && (
              <ContentImage
                media={{ ...brand.logo, alt: "" }}
                eager
                fallback={null}
                className="rn-partner-logo"
              />
            )}
          </div>
        )}
      </div>
    </header>
  );
}

/** Independent patient shell: no marketing, dashboard, pricing or sign-in navigation. */
export function AssessmentRunnerLayout({
  brand,
  children,
}: {
  brand?: RunnerBrand | null;
  children: ReactNode;
}) {
  return (
    <div className="rn-shell">
      <AssessmentRunnerHeader brand={brand ?? null} />
      <main className="rn-main">{children}</main>
      {import.meta.env.DEV && runnerConfig.preview && <RunnerPreviewPanel />}
    </div>
  );
}

/** Development-only scenario switcher; the fixture list is loaded lazily with the mocks. */
function RunnerPreviewPanel() {
  return (
    <details className="rn-preview">
      <summary>نسخه نمایشی — سناریوهای ساختگی</summary>
      <p>این بخش فقط در حالت توسعه دیده می‌شود. پرسش‌ها ساختگی‌اند و هیچ پاسخی ذخیره نمی‌شود.</p>
      <ul>
        {PREVIEW_LINKS.map(([token, label]) => (
          <li key={token}>
            {/* Full reload on purpose: every scenario starts as a fresh runner session. */}
            <Link to="/assessment/$token" params={{ token }} reloadDocument>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
const PREVIEW_LINKS: ReadonlyArray<readonly [string, string]> = [
  ["preview-mixed", "آزمون ترکیبی (معتبر)"],
  ["preview-short", "آزمون کوتاه"],
  ["preview-long", "آزمون طولانی"],
  ["preview-minimal", "بدون محتوای اختیاری"],
  ["preview-image-failure", "خطای تصویر ضروری"],
  ["preview-unsupported", "نوع سؤال پشتیبانی‌نشده"],
  ["preview-loading", "بارگذاری طولانی"],
  ["preview-invalid", "لینک نامعتبر"],
  ["preview-expired", "لینک منقضی"],
  ["preview-completed", "قبلاً تکمیل‌شده"],
  ["preview-revoked", "لینک لغوشده"],
  ["preview-unavailable", "آزمون در دسترس نیست"],
  ["preview-temporary", "اختلال موقت"],
  ["preview-error", "خطای ارتباط"],
  ["preview-submit-slow", "ثبت: بارگذاری طولانی"],
  ["preview-submit-failure", "ثبت: خطای موقت سرور"],
  ["preview-submit-network", "ثبت: خطای شبکه"],
  ["preview-submit-validation", "ثبت: خطای اعتبارسنجی"],
  ["preview-submit-unknown", "ثبت: نتیجه نامشخص"],
  ["preview-submit-expired", "ثبت: انقضا هنگام ارسال"],
];
