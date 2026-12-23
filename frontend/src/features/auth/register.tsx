import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useQueries } from "@tanstack/react-query";
import { ArrowLeft, BadgeCheck, CircleCheck, ImagePlus, UserRoundPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormNotice, useObjectUrl } from "@/features/settings/shared";
import { authService, type AuthService } from "@/services/auth-api";
import { editorialQueries } from "@/services/editorial-api";
import type { MediaUploadConfiguration } from "@/types/account";
import {
  AuthApiError,
  type MobileVerificationResponse,
  type RegistrationFormConfiguration,
  type RegistrationVerificationResult,
} from "@/types/auth";
import { FieldError, MobileNumberInput, RequiredMark } from "./fields";
import { flowMemory } from "./flow-memory";
import { AuthenticationLayout, useAuthContext } from "./layout";
import { authErrorMessage, mobileError, normalizeMobile, photoError, validateRegistration } from "./logic";
import { OtpVerificationForm } from "./otp";
import { AuthenticationErrorState } from "./recovery";
import { useCompleteSignIn } from "./session";

const STEPS = ["تأیید شماره موبایل", "اطلاعات فردی", "تأیید و ثبت‌نام"] as const;
export function RegistrationProgress({ current }: { current: number }) {
  return (
    <ol className="auth-steps" aria-label="مراحل ثبت‌نام">
      {STEPS.map((label, index) => (
        <li
          key={label}
          className={index < current ? "auth-step-done" : index === current ? "auth-step-current" : ""}
          aria-current={index === current ? "step" : undefined}
        >
          <span aria-hidden="true">{(index + 1).toLocaleString("fa-IR")}</span>
          {label}
        </li>
      ))}
    </ol>
  );
}

/** Optional photo chosen locally. The file stays in memory until Django receives the request. */
export function ProfileImageUpload({
  upload,
  file,
  onChange,
  error,
  disabled,
}: {
  upload: MediaUploadConfiguration;
  file: File | null;
  onChange: (file: File | null, problem: string | null) => void;
  error: string | null;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const preview = useObjectUrl(file);
  return (
    <div className="auth-field">
      <label htmlFor="auth-photo">
        تصویر پروفایل <small>(اختیاری)</small>
      </label>
      <div className="auth-photo">
        <span className="auth-photo-preview" aria-hidden="true">
          {preview ? <img src={preview} alt="" /> : <ImagePlus className="size-5" />}
        </span>
        <div className="min-w-0">
          <input
            ref={input}
            id="auth-photo"
            type="file"
            className="sr-only"
            accept={upload.accept ?? undefined}
            disabled={disabled}
            aria-describedby={error ? "auth-photo-error" : "auth-photo-rules"}
            onChange={(e) => {
              const next = e.target.files?.[0] ?? null;
              e.target.value = "";
              if (!next) return;
              const problem = photoError(next, upload);
              onChange(problem ? null : next, problem);
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => input.current?.click()}>
              {file ? "تغییر تصویر" : "انتخاب تصویر"}
            </Button>
            {file && (
              <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => onChange(null, null)}>
                <X /> حذف تصویر
              </Button>
            )}
          </div>
          {upload.restrictions.length > 0 && (
            <ul id="auth-photo-rules" className="auth-field-hint">
              {upload.restrictions.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <FieldError id="auth-photo-error">{error}</FieldError>
    </div>
  );
}

/**
 * Acknowledgment of the currently published documents, shown only when Django requires it.
 * The wording comes from Django; the fallback label is a neutral interface sentence.
 */
export function LegalAcknowledgment({
  legal,
  checked,
  onChange,
  onAvailability,
  disabled,
}: {
  legal: RegistrationFormConfiguration["legal"];
  checked: boolean;
  onChange: (checked: boolean) => void;
  onAvailability: (available: boolean) => void;
  disabled?: boolean;
}) {
  const documents = useQueries({
    queries: legal.documents.map((d) => editorialQueries.legal(d.kind)),
  });
  const loading = documents.some((d) => d.isPending);
  const unavailable = legal.documents.length === 0 || documents.some((d) => d.isError);
  const available = !loading && !unavailable;
  useEffect(() => onAvailability(available), [available, onAvailability]);
  if (loading) return <p className="auth-field-hint" role="status">در حال بررسی اسناد…</p>;
  if (unavailable)
    return (
      <FormNotice tone="error">
        اسناد قوانین و حریم خصوصی در حال حاضر در دسترس نیست. تا نمایش این اسناد، تکمیل ثبت‌نام ممکن
        نیست.
      </FormNotice>
    );
  return (
    <div className="auth-legal">
      <label className="auth-check">
        <input type="checkbox" checked={checked} disabled={disabled} aria-required onChange={(e) => onChange(e.target.checked)} />
        <span>{legal.label ?? "اسناد زیر را مطالعه کرده‌ام و می‌پذیرم."}</span>
      </label>
      <ul>
        {legal.documents.map((document) => (
          <li key={document.kind}>
            <Link to={document.kind === "terms" ? "/terms" : "/privacy"} target="_blank" rel="noopener">
              {document.label}
            </Link>
            {document.version && <small> · نسخه {document.version}</small>}
          </li>
        ))}
      </ul>
    </div>
  );
}

type Verified = Extract<RegistrationVerificationResult, { outcome: "verified" }>;
type Details = { firstName: string; lastName: string; licenseNumber: string; photo: File | null };
type Step =
  | { name: "mobile" }
  | { name: "details" | "confirm"; verified: Verified }
  | { name: "existing" | "created" | "expired" };

export function RegistrationScreen({ service = authService }: { service?: AuthService }) {
  const context = useAuthContext();
  const completeSignIn = useCompleteSignIn();
  // Everything below is temporary component state: leaving or refreshing the page discards it.
  const [step, setStep] = useState<Step>({ name: "mobile" });
  const [mobile, setMobile] = useState(() => flowMemory.mobile());
  const [challenge, setChallenge] = useState<MobileVerificationResponse | null>(null);
  const [details, setDetails] = useState<Details>({ firstName: "", lastName: "", licenseNumber: "", photo: null });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [photoProblem, setPhotoProblem] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [legalAvailable, setLegalAvailable] = useState(false);
  const [pending, setPending] = useState(false);
  const [mobileProblem, setMobileProblem] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const normalized = normalizeMobile(mobile) ?? mobile;

  function restart() {
    setStep({ name: "mobile" });
    setChallenge(null);
    setAccepted(false);
    setError(null);
  }
  async function requestCode(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const problem = mobileError(mobile);
    setMobileProblem(problem);
    setError(null);
    const value = normalizeMobile(mobile);
    if (problem || !value) return;
    setPending(true);
    try {
      setChallenge(await service.requestRegistrationOtp({ mobile: value }));
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setPending(false);
    }
  }
  function continueToConfirm(event: FormEvent) {
    event.preventDefault();
    if (step.name !== "details") return;
    const next = validateRegistration(details);
    setErrors(next);
    setError(null);
    if (Object.keys(next).length === 0) setStep({ name: "confirm", verified: step.verified });
  }
  async function register(event: FormEvent) {
    event.preventDefault();
    if (pending || step.name !== "confirm") return;
    const { verified } = step;
    const legal = verified.form.legal;
    if (legal.required && !(accepted && legalAvailable)) {
      setError("برای ادامه، پذیرش اسناد لازم است.");
      return;
    }
    setError(null);
    setPending(true);
    try {
      const result = await service.completeRegistration({
        registrationContext: verified.registrationContext,
        firstName: details.firstName.trim(),
        lastName: details.lastName.trim(),
        licenseNumber:
          verified.form.licenseField === "optional" ? details.licenseNumber.trim() || null : null,
        photo: verified.form.photo ? details.photo : null,
        acceptedDocuments: legal.required
          ? legal.documents.map(({ kind, version }) => ({ kind, version }))
          : [],
      });
      setDetails({ firstName: "", lastName: "", licenseNumber: "", photo: null });
      // Success is shown only now, after Django accepted the registration.
      if (!(result.session && (await completeSignIn(result.session)))) setStep({ name: "created" });
    } catch (e) {
      const kind = e instanceof AuthApiError ? e.kind : "server";
      if (kind === "existingAccount") setStep({ name: "existing" });
      else if (kind === "expiredContext" || kind === "invalidContext") setStep({ name: "expired" });
      else if (e instanceof AuthApiError && Object.keys(e.fieldErrors).length) {
        setErrors(e.fieldErrors);
        setError(authErrorMessage(e));
        setStep({ name: "details", verified });
      } else setError(authErrorMessage(e));
    } finally {
      setPending(false);
    }
  }
  const text = (key: "firstName" | "lastName" | "licenseNumber", label: string, required: boolean, autoComplete: string) => (
    <div className="auth-field">
      <label htmlFor={`auth-${key}`}>
        {label} {required ? <RequiredMark /> : <small>(اختیاری)</small>}
      </label>
      <Input
        id={`auth-${key}`}
        className="auth-input"
        autoComplete={autoComplete}
        maxLength={80}
        value={details[key]}
        aria-required={required || undefined}
        aria-invalid={errors[key] ? true : undefined}
        aria-describedby={errors[key] ? `auth-${key}-error` : undefined}
        onChange={(e) => {
          setDetails({ ...details, [key]: e.target.value });
          setErrors(({ [key]: _removed, ...rest }) => rest);
        }}
      />
      <FieldError id={`auth-${key}-error`}>{errors[key]}</FieldError>
    </div>
  );
  const progress = step.name === "mobile" ? 0 : step.name === "details" ? 1 : 2;
  return (
    <AuthenticationLayout
      page="register"
      icon={UserRoundPlus}
      context={context}
      footer={
        <p>
          حساب کاربری دارید؟ <Link to="/login">ورود به حساب</Link>
        </p>
      }
    >
      {!context.capabilities.registration ? (
        <FormNotice tone="info">ثبت‌نام در حال حاضر در دسترس نیست.</FormNotice>
      ) : step.name === "existing" ? (
        <AuthenticationErrorState
          title="ادامه ثبت‌نام با این شماره ممکن نیست"
          text="برای این شماره موبایل حساب تازه‌ای ساخته نشد. از صفحه ورود وارد حساب خود شوید."
        >
          <Button asChild variant="brand" size="comfortable">
            <Link to="/login">ورود به حساب</Link>
          </Button>
        </AuthenticationErrorState>
      ) : step.name === "expired" ? (
        <AuthenticationErrorState
          title="مهلت ثبت‌نام به پایان رسیده است"
          text="حسابی ساخته نشد. برای ادامه، شماره موبایل خود را دوباره تأیید کنید."
        >
          <Button variant="brand" size="comfortable" onClick={restart}>
            شروع دوباره ثبت‌نام
          </Button>
        </AuthenticationErrorState>
      ) : step.name === "created" ? (
        <div className="auth-state" role="status">
          <CircleCheck className="size-8 text-primary" aria-hidden="true" />
          <h2>حساب کاربری شما ایجاد شد</h2>
          <p>برای ورود به فضای کاری، از صفحه ورود وارد حساب خود شوید.</p>
          <Button asChild variant="brand" size="comfortable">
            <Link to="/login">ورود به حساب</Link>
          </Button>
        </div>
      ) : (
        <>
          <RegistrationProgress current={progress} />
          {step.name === "mobile" && challenge && (
            <OtpVerificationForm
              key={challenge.challengeId}
              mobile={normalized}
              initialChallenge={challenge}
              submitLabel="تأیید شماره موبایل"
              onVerify={async (challengeId, code) => {
                const result = await service.verifyRegistrationOtp({ challengeId, code });
                setChallenge(null);
                if (result.outcome === "existingAccount") setStep({ name: "existing" });
                else setStep({ name: "details", verified: result });
              }}
              onResend={() => service.requestRegistrationOtp({ mobile: normalized })}
              onChangeMobile={() => setChallenge(null)}
            />
          )}
          {step.name === "mobile" && !challenge && (
            <form onSubmit={requestCode} noValidate className="auth-form">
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
          {step.name === "details" && (
            <form onSubmit={continueToConfirm} noValidate className="auth-form">
              {text("firstName", "نام", true, "given-name")}
              {text("lastName", "نام خانوادگی", true, "family-name")}
              {/* The verified number is shown read-only; changing it restarts verification. */}
              <MobileNumberInput
                id="auth-verified-mobile"
                value={step.verified.mobile}
                onChange={() => {}}
                readOnly
                hint={
                  <>
                    <BadgeCheck className="inline size-3.5 text-primary" aria-hidden="true" /> این شماره
                    تأیید شده است.{" "}
                    <button type="button" className="auth-inline-link" onClick={restart}>
                      تغییر شماره و تأیید دوباره
                    </button>
                  </>
                }
              />
              {step.verified.form.licenseField === "optional" &&
                text("licenseNumber", "شماره نظام روان‌شناسی", false, "off")}
              {step.verified.form.photo && (
                <ProfileImageUpload
                  upload={step.verified.form.photo}
                  file={details.photo}
                  error={photoProblem}
                  onChange={(photo, problem) => {
                    setPhotoProblem(problem);
                    if (!problem) setDetails({ ...details, photo });
                  }}
                />
              )}
              {error && <FormNotice tone="error">{error}</FormNotice>}
              <Button type="submit" variant="brand" size="comfortable" className="w-full">
                ادامه <ArrowLeft />
              </Button>
            </form>
          )}
          {step.name === "confirm" && (
            <form onSubmit={register} noValidate className="auth-form">
              <dl className="auth-summary">
                <div>
                  <dt>نام و نام خانوادگی</dt>
                  <dd>
                    {details.firstName.trim()} {details.lastName.trim()}
                  </dd>
                </div>
                <div>
                  <dt>شماره موبایل</dt>
                  <dd>
                    <bdi dir="ltr">{step.verified.mobile}</bdi>
                  </dd>
                </div>
                {step.verified.form.licenseField === "optional" && (
                  <div>
                    <dt>شماره نظام روان‌شناسی</dt>
                    <dd>{details.licenseNumber.trim() || "وارد نشده"}</dd>
                  </div>
                )}
                {step.verified.form.photo && (
                  <div>
                    <dt>تصویر پروفایل</dt>
                    <dd>{details.photo ? "انتخاب شده" : "انتخاب نشده"}</dd>
                  </div>
                )}
              </dl>
              {step.verified.form.legal.required && (
                <LegalAcknowledgment
                  legal={step.verified.form.legal}
                  checked={accepted}
                  onChange={(next) => {
                    setAccepted(next);
                    setError(null);
                  }}
                  onAvailability={setLegalAvailable}
                  disabled={pending}
                />
              )}
              {error && <FormNotice tone="error">{error}</FormNotice>}
              <Button type="submit" variant="brand" size="comfortable" className="w-full" disabled={pending}>
                {pending ? "در حال ثبت‌نام…" : "ثبت‌نام"}
              </Button>
              <Button
                type="button"
                variant="link"
                className="h-auto p-0"
                disabled={pending}
                onClick={() => setStep({ name: "details", verified: step.verified })}
              >
                ویرایش اطلاعات
              </Button>
            </form>
          )}
        </>
      )}
    </AuthenticationLayout>
  );
}
