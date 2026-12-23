import { useState, type ReactNode } from "react";
import { Check, Copy, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DashboardAssignment } from "@/types/dashboard";

export const number = (value: number | null) =>
  value === null ? "—" : new Intl.NumberFormat("fa-IR").format(value);
export const date = (value: string) =>
  new Intl.DateTimeFormat("fa-IR", { calendar: "persian", day: "numeric", month: "long" }).format(
    new Date(value),
  );
export function InitialAvatar({ initials, small = false }: { initials: string; small?: boolean }) {
  return (
    <span className={`dash-avatar ${small ? "dash-avatar-small" : ""}`} aria-hidden="true">
      {initials}
    </span>
  );
}
export function Section({
  title,
  action,
  children,
  className = "",
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`dash-section ${className}`}>
      <header className="dash-section-heading">
        <h2>{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}
export function Status({ status }: { status: DashboardAssignment["status"] | "revoked" }) {
  return (
    <span className={`dash-status dash-status-${status}`}>
      <span aria-hidden="true" />
      {{ pending: "در انتظار پاسخ", completed: "تکمیل‌شده", expired: "منقضی‌شده", revoked: "باطل‌شده" }[status]}
    </span>
  );
}
export function CopyLink({ assignment }: { assignment: DashboardAssignment }) {
  const [result, setResult] = useState<"idle" | "copied" | "error">("idle");
  if (!assignment.capabilities.canCopy || !assignment.url) return null;
  async function copy() {
    if (!assignment.url) return;
    try {
      await navigator.clipboard.writeText(assignment.url);
      setResult("copied");
    } catch {
      setResult("error");
    }
  }
  return (
    <div>
      <Button variant="ghost" size="sm" onClick={copy}>
        {result === "copied" ? <Check /> : <Copy />}
        {result === "copied" ? "لینک نمونه کپی شد" : "کپی لینک"}
      </Button>
      {result === "error" && (
        <span role="alert" className="block text-xs text-destructive">
          کپی ممکن نشد؛ دسترسی مرورگر را بررسی کنید.
        </span>
      )}
    </div>
  );
}
export function PrivacyNote() {
  return (
    <div className="dash-privacy">
      <ShieldCheck className="size-4 shrink-0" />
      <span>اطلاعات مراجعین، محرمانه و ویژه حساب شماست.</span>
    </div>
  );
}
