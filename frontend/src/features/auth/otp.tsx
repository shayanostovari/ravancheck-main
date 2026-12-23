import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormNotice } from "@/features/settings/shared";
import { faNumber } from "@/features/editorial/ui";
import { AuthApiError, type MobileVerificationResponse } from "@/types/auth";
import { OtpInput } from "./fields";
import { authErrorMessage } from "./logic";

/** Whole seconds left until a moment; display only, Django decides when a resend is accepted. */
function useCountdown(until: number | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (until === null) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [until]);
  return until === null ? 0 : Math.max(0, Math.ceil((until - now) / 1000));
}
const deadline = (seconds: number | null) => (seconds ? Date.now() + seconds * 1000 : null);

export function ResendCodeAction({
  secondsLeft,
  pending,
  onResend,
}: {
  secondsLeft: number;
  pending: boolean;
  onResend: () => void;
}) {
  return (
    <div className="auth-resend">
      <Button type="button" variant="link" className="h-auto p-0" disabled={pending || secondsLeft > 0} onClick={onResend}>
        {pending ? "در حال درخواست کد…" : "ارسال مجدد کد"}
      </Button>
      {secondsLeft > 0 && (
        // Not a live region: a ticking counter would be announced every second.
        <span>تا {faNumber(secondsLeft)} ثانیه دیگر</span>
      )}
    </div>
  );
}

/**
 * Code entry after Django confirmed a code request. The code lives only in this component and
 * is cleared when the step ends; nothing is verified in the browser.
 */
export function OtpVerificationForm({
  mobile,
  initialChallenge,
  submitLabel,
  note,
  onVerify,
  onResend,
  onChangeMobile,
}: {
  mobile: string;
  initialChallenge: MobileVerificationResponse;
  submitLabel: string;
  note?: string;
  /** Resolves when the caller moved on; rejects with the service error to show here. */
  onVerify: (challengeId: string, code: string) => Promise<void>;
  onResend: () => Promise<MobileVerificationResponse>;
  onChangeMobile: () => void;
}) {
  const [challenge, setChallenge] = useState(initialChallenge);
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<{ kind: string; text: string } | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);
  const [resendAt, setResendAt] = useState(() => deadline(initialChallenge.resendAfterSeconds));
  const secondsLeft = useCountdown(resendAt);
  useEffect(() => () => setCode(""), []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setResent(false);
    if (code.length !== challenge.codeLength) {
      setFieldError(`کد تأیید ${faNumber(challenge.codeLength)} رقمی را کامل وارد کنید.`);
      return;
    }
    setFieldError(null);
    setError(null);
    setPending(true);
    try {
      await onVerify(challenge.challengeId, code);
    } catch (e) {
      const kind = e instanceof AuthApiError ? e.kind : "server";
      // A rejected or expired code is never kept on screen.
      if (kind === "invalidCode" || kind === "expiredCode") setCode("");
      if (kind === "invalidCode") setFieldError(authErrorMessage(e));
      else setError({ kind, text: authErrorMessage(e) });
    } finally {
      setPending(false);
    }
  }
  async function resend() {
    if (resending) return;
    setResending(true);
    setError(null);
    setFieldError(null);
    setResent(false);
    try {
      const next = await onResend();
      setChallenge(next);
      setCode("");
      setResendAt(deadline(next.resendAfterSeconds));
      setResent(true);
    } catch (e) {
      if (e instanceof AuthApiError && e.retryAfterSeconds) setResendAt(deadline(e.retryAfterSeconds));
      setError({ kind: e instanceof AuthApiError ? e.kind : "server", text: authErrorMessage(e) });
    } finally {
      setResending(false);
    }
  }
  return (
    <form onSubmit={submit} noValidate className="auth-form">
      <p className="auth-otp-intro" id="auth-otp-intro">
        {note ?? "درخواست کد تأیید برای این شماره ثبت شد."}{" "}
        <bdi dir="ltr" className="auth-ltr">
          {challenge.destinationHint ?? mobile}
        </bdi>
      </p>
      <OtpInput
        value={code}
        onChange={(next) => {
          setCode(next);
          setFieldError(null);
        }}
        length={challenge.codeLength}
        disabled={pending}
        error={fieldError}
        describedBy="auth-otp-intro"
      />
      {error && <FormNotice tone="error">{error.text}</FormNotice>}
      {resent && <FormNotice tone="info">درخواست کد تازه ثبت شد.</FormNotice>}
      <Button type="submit" variant="brand" size="comfortable" className="w-full" disabled={pending}>
        {pending ? "در حال بررسی…" : submitLabel}
      </Button>
      <div className="auth-row">
        <ResendCodeAction secondsLeft={secondsLeft} pending={resending} onResend={resend} />
        <Button type="button" variant="link" className="h-auto p-0" onClick={onChangeMobile}>
          اصلاح شماره موبایل
        </Button>
      </div>
    </form>
  );
}
