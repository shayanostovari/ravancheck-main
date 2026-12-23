import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormNotice } from "@/features/settings/shared";
import { authService, type AuthService } from "@/services/auth-api";
import type { LoginMethod, MobileVerificationResponse } from "@/types/auth";
import { MobileNumberInput, PasswordInput } from "./fields";
import { flowMemory } from "./flow-memory";
import { AuthenticationLayout, useAuthContext } from "./layout";
import { authErrorMessage, mobileError, normalizeMobile } from "./logic";
import { OtpVerificationForm } from "./otp";
import { useCompleteSignIn } from "./session";

const METHOD_LABELS: Record<LoginMethod, string> = {
  otp: "ورود با کد پیامکی",
  password: "ورود با رمز عبور",
};
export function LoginMethodSelector({
  methods,
  value,
  onChange,
}: {
  methods: LoginMethod[];
  value: LoginMethod;
  onChange: (method: LoginMethod) => void;
}) {
  if (methods.length < 2) return null;
  return (
    <div className="auth-methods" role="group" aria-label="روش ورود">
      {methods.map((method) => (
        <button
          key={method}
          type="button"
          aria-pressed={value === method}
          className="auth-method"
          onClick={() => onChange(method)}
        >
          {METHOD_LABELS[method]}
        </button>
      ))}
    </div>
  );
}

export function LoginScreen({
  redirect,
  service = authService,
}: {
  /** Requested return path; only used after validation against the confirmed role. */
  redirect?: string | undefined;
  service?: AuthService;
}) {
  const context = useAuthContext();
  const completeSignIn = useCompleteSignIn();
  const { capabilities } = context;
  const methods = (["otp", "password"] as const).filter((m) =>
    m === "otp" ? capabilities.otpLogin : capabilities.passwordLogin,
  );
  const [chosen, setChosen] = useState<LoginMethod>("otp");
  const method = methods.includes(chosen) ? chosen : (methods[0] ?? "otp");
  // The mobile number is shared by both methods; the password and code never leave this screen.
  const [mobile, setMobile] = useState(() => flowMemory.mobile());
  const [password, setPassword] = useState("");
  const [challenge, setChallenge] = useState<MobileVerificationResponse | null>(null);
  const [pending, setPending] = useState(false);
  const [mobileProblem, setMobileProblem] = useState<string | null>(null);
  const [passwordProblem, setPasswordProblem] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function updateMobile(value: string) {
    setMobile(value);
    flowMemory.rememberMobile(value);
    setMobileProblem(null);
  }
  function switchMethod(next: LoginMethod) {
    setChosen(next);
    setChallenge(null);
    setPassword("");
    setError(null);
    setPasswordProblem(null);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setError(null);
    const problem = mobileError(mobile);
    const missingPassword = method === "password" && !password;
    setMobileProblem(problem);
    setPasswordProblem(missingPassword ? "رمز عبور را وارد کنید." : null);
    const normalized = normalizeMobile(mobile);
    if (problem || missingPassword || !normalized) return;
    setPending(true);
    try {
      if (method === "otp") setChallenge(await service.requestLoginOtp({ mobile: normalized }));
      else {
        const result = await service.passwordLogin({ mobile: normalized, password });
        setPassword("");
        await completeSignIn(result.session, redirect);
      }
    } catch (e) {
      setPassword("");
      setError(authErrorMessage(e));
    } finally {
      setPending(false);
    }
  }
  const normalized = normalizeMobile(mobile) ?? mobile;
  return (
    <AuthenticationLayout
      page="login"
      icon={LockKeyhole}
      context={context}
      footer={
        capabilities.registration && (
          <p>
            حساب کاربری ندارید؟ <Link to="/register">ثبت‌نام</Link>
          </p>
        )
      }
    >
      {methods.length === 0 ? (
        <FormNotice tone="info">ورود به حساب در حال حاضر در دسترس نیست.</FormNotice>
      ) : (
        <>
          <LoginMethodSelector methods={methods} value={method} onChange={switchMethod} />
          {method === "otp" && challenge ? (
            <OtpVerificationForm
              key={challenge.challengeId}
              mobile={normalized}
              initialChallenge={challenge}
              submitLabel="تأیید و ورود"
              note="اگر این شماره در روانچک ثبت شده باشد، کد ورود برای آن ارسال می‌شود."
              onVerify={async (challengeId, code) => {
                const result = await service.verifyLoginOtp({ challengeId, code });
                await completeSignIn(result.session, redirect);
              }}
              onResend={() => service.requestLoginOtp({ mobile: normalized })}
              onChangeMobile={() => setChallenge(null)}
            />
          ) : (
            <form onSubmit={submit} noValidate className="auth-form">
              <MobileNumberInput
                value={mobile}
                onChange={updateMobile}
                error={mobileProblem}
                loading={pending && method === "otp"}
                disabled={pending}
                autoComplete={method === "password" ? "username" : "tel-national"}
              />
              {method === "password" && (
                <PasswordInput
                  id="auth-password"
                  label="رمز عبور"
                  value={password}
                  onChange={(value) => {
                    setPassword(value);
                    setPasswordProblem(null);
                  }}
                  autoComplete="current-password"
                  error={passwordProblem}
                  disabled={pending}
                />
              )}
              {error && <FormNotice tone="error">{error}</FormNotice>}
              <Button type="submit" variant="brand" size="comfortable" className="w-full" disabled={pending}>
                {pending ? "در حال ارسال درخواست…" : method === "otp" ? "دریافت کد ورود" : "ورود"}
                {!pending && <ArrowLeft />}
              </Button>
              {method === "password" && (
                <div className="auth-row">
                  {capabilities.passwordRecovery && <Link to="/forgot-password">فراموشی رمز عبور</Link>}
                  {capabilities.otpLogin && (
                    <Button type="button" variant="link" className="h-auto p-0" onClick={() => switchMethod("otp")}>
                      ورود با کد پیامکی
                    </Button>
                  )}
                </div>
              )}
            </form>
          )}
        </>
      )}
    </AuthenticationLayout>
  );
}
