import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, CircleCheck, KeyRound, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormNotice } from "@/features/settings/shared";
import { authService, type AuthService } from "@/services/auth-api";
import { AuthApiError, type MobileVerificationResponse } from "@/types/auth";
import { MobileNumberInput, PasswordInput, PasswordRequirements } from "./fields";
import { flowMemory } from "./flow-memory";
import { AuthenticationLayout, useAuthContext } from "./layout";
import { authErrorMessage, mobileError, normalizeMobile, validateNewPassword } from "./logic";
import { OtpVerificationForm } from "./otp";
import { useCompleteSignIn } from "./session";

/** Blocking state with one way forward, used when a step cannot continue. */
export function AuthenticationErrorState({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="auth-state" role="alert">
      <ShieldAlert className="size-8 text-primary" aria-hidden="true" />
      <h2>{title}</h2>
      <p>{text}</p>
      {children}
    </div>
  );
}
const backToLogin = (
  <p>
    <Link to="/login">بازگشت به صفحه ورود</Link>
  </p>
);

export function PasswordRecoveryScreen({ service = authService }: { service?: AuthService }) {
  const context = useAuthContext();
  const navigate = useNavigate();
  const [mobile, setMobile] = useState(() => flowMemory.mobile());
  const [challenge, setChallenge] = useState<MobileVerificationResponse | null>(null);
  const [pending, setPending] = useState(false);
  const [mobileProblem, setMobileProblem] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const normalized = normalizeMobile(mobile) ?? mobile;
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const problem = mobileError(mobile);
    setMobileProblem(problem);
    setError(null);
    const value = normalizeMobile(mobile);
    if (problem || !value) return;
    setPending(true);
    try {
      setChallenge(await service.requestRecoveryOtp({ mobile: value }));
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setPending(false);
    }
  }
  return (
    <AuthenticationLayout page="forgotPassword" icon={KeyRound} context={context} footer={backToLogin}>
      {!context.capabilities.passwordRecovery ? (
        <FormNotice tone="info">بازیابی رمز عبور در حال حاضر در دسترس نیست.</FormNotice>
      ) : challenge ? (
        <OtpVerificationForm
          key={challenge.challengeId}
          mobile={normalized}
          initialChallenge={challenge}
          submitLabel="تأیید و ادامه"
          // Neutral on purpose: the wording is the same whether or not an account exists.
          note="اگر این شماره در روانچک ثبت شده باشد، کد تأیید برای آن ارسال می‌شود."
          onVerify={async (challengeId, code) => {
            flowMemory.setRecovery(await service.verifyRecoveryOtp({ challengeId, code }));
            await navigate({ to: "/reset-password", replace: true });
          }}
          onResend={() => service.requestRecoveryOtp({ mobile: normalized })}
          onChangeMobile={() => setChallenge(null)}
        />
      ) : (
        <form onSubmit={submit} noValidate className="auth-form">
          <MobileNumberInput
            value={mobile}
            onChange={(value) => {
              setMobile(value);
              flowMemory.rememberMobile(value);
              setMobileProblem(null);
            }}
            error={mobileProblem}
            loading={pending}
          />
          {error && <FormNotice tone="error">{error}</FormNotice>}
          <Button type="submit" variant="brand" size="comfortable" className="w-full" disabled={pending}>
            {pending ? "در حال ارسال درخواست…" : "دریافت کد تأیید"}
            {!pending && <ArrowLeft />}
          </Button>
        </form>
      )}
    </AuthenticationLayout>
  );
}

export function PasswordResetScreen({ service = authService }: { service?: AuthService }) {
  const context = useAuthContext();
  const completeSignIn = useCompleteSignIn();
  // The verified recovery context exists only in memory: a direct visit or a refresh has none,
  // and nothing in the address can stand in for it.
  const [recovery] = useState(() => flowMemory.recovery());
  const [values, setValues] = useState({ newPassword: "", confirmPassword: "" });
  const [errors, setErrors] = useState<{ newPassword?: string; confirmPassword?: string }>({});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ended, setEnded] = useState<"done" | "expired" | null>(null);
  useEffect(
    () => () => {
      flowMemory.setRecovery(null);
      setValues({ newPassword: "", confirmPassword: "" });
    },
    [],
  );
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || !recovery) return;
    const next = validateNewPassword(values.newPassword, values.confirmPassword);
    setErrors(next);
    setError(null);
    if (Object.keys(next).length) return;
    setPending(true);
    try {
      const result = await service.resetPassword({ recoveryContext: recovery.recoveryContext, ...values });
      setValues({ newPassword: "", confirmPassword: "" });
      flowMemory.setRecovery(null);
      // A session exists only if Django created one; otherwise the user signs in again.
      if (!(result.session && (await completeSignIn(result.session)))) setEnded("done");
    } catch (e) {
      const kind = e instanceof AuthApiError ? e.kind : "server";
      if (kind === "expiredContext" || kind === "invalidContext") {
        setValues({ newPassword: "", confirmPassword: "" });
        flowMemory.setRecovery(null);
        setEnded("expired");
      } else {
        if (e instanceof AuthApiError) setErrors(e.fieldErrors);
        setError(authErrorMessage(e));
      }
    } finally {
      setPending(false);
    }
  }
  const restart = (
    <Button asChild variant="brand" size="comfortable">
      <Link to="/forgot-password">شروع دوباره بازیابی رمز عبور</Link>
    </Button>
  );
  return (
    <AuthenticationLayout page="resetPassword" icon={KeyRound} context={context} footer={backToLogin}>
      {ended === "done" ? (
        <div className="auth-state" role="status">
          <CircleCheck className="size-8 text-primary" aria-hidden="true" />
          <h2>رمز عبور جدید ثبت شد</h2>
          <p>اکنون می‌توانید با شماره موبایل و رمز عبور جدید وارد حساب خود شوید.</p>
          <Button asChild variant="brand" size="comfortable">
            <Link to="/login">ورود به حساب</Link>
          </Button>
        </div>
      ) : ended === "expired" ? (
        <AuthenticationErrorState
          title="مهلت بازیابی به پایان رسیده است"
          text="رمز عبور تغییر نکرد. برای تعیین رمز عبور جدید، بازیابی را دوباره آغاز کنید."
        >
          {restart}
        </AuthenticationErrorState>
      ) : !recovery ? (
        <AuthenticationErrorState
          title="این صفحه بدون تأیید شماره موبایل در دسترس نیست"
          text="برای تعیین رمز عبور جدید، ابتدا شماره موبایل خود را در مرحله بازیابی تأیید کنید."
        >
          {restart}
        </AuthenticationErrorState>
      ) : (
        <form onSubmit={submit} noValidate className="auth-form">
          <PasswordRequirements requirements={recovery.requirements} />
          <PasswordInput
            id="auth-new-password"
            label="رمز عبور جدید"
            value={values.newPassword}
            onChange={(newPassword) => setValues({ ...values, newPassword })}
            autoComplete="new-password"
            error={errors.newPassword}
            disabled={pending}
          />
          <PasswordInput
            id="auth-confirm-password"
            label="تکرار رمز عبور جدید"
            value={values.confirmPassword}
            onChange={(confirmPassword) => setValues({ ...values, confirmPassword })}
            autoComplete="new-password"
            error={errors.confirmPassword}
            disabled={pending}
          />
          {error && <FormNotice tone="error">{error}</FormNotice>}
          <Button type="submit" variant="brand" size="comfortable" className="w-full" disabled={pending}>
            {pending ? "در حال ثبت…" : "ثبت رمز عبور جدید"}
          </Button>
        </form>
      )}
    </AuthenticationLayout>
  );
}
