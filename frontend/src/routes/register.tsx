import { createFileRoute } from "@tanstack/react-router";
import { RegistrationScreen } from "@/features/auth/register";
import { authHead } from "@/lib/auth-head";

export const Route = createFileRoute("/register")({
  head: () => authHead("ایجاد حساب کاربری", "ثبت‌نام در روانچک با شماره موبایل."),
  component: () => <RegistrationScreen />,
});
