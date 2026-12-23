import { createFileRoute } from "@tanstack/react-router";
import { PasswordRecoveryScreen } from "@/features/auth/recovery";
import { authHead } from "@/lib/auth-head";

export const Route = createFileRoute("/forgot-password")({
  head: () => authHead("بازیابی رمز عبور", "بازیابی رمز عبور حساب روانچک با شماره موبایل."),
  component: () => <PasswordRecoveryScreen />,
});
