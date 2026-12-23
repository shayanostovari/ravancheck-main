import { createFileRoute } from "@tanstack/react-router";
import { PasswordResetScreen } from "@/features/auth/recovery";
import { authHead } from "@/lib/auth-head";

export const Route = createFileRoute("/reset-password")({
  head: () => authHead("تعیین رمز عبور جدید", "تعیین رمز عبور جدید برای حساب روانچک."),
  component: () => <PasswordResetScreen />,
});
