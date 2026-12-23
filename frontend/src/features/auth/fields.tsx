import { useState, type ReactNode } from "react";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { PasswordRequirements as Requirements } from "@/types/account";
import { cleanMobileInput, cleanOtp } from "./logic";

export function RequiredMark() {
  return (
    <span className="text-destructive" aria-hidden="true">
      *
    </span>
  );
}
export function FieldError({ id, children }: { id: string; children: ReactNode }) {
  if (!children) return null;
  return (
    <span id={id} className="auth-field-error" role="alert">
      {children}
    </span>
  );
}

/** Iranian mobile number field: Persian/Arabic digits are converted, the value stays LTR. */
export function MobileNumberInput({
  id = "auth-mobile",
  value,
  onChange,
  error,
  disabled,
  loading,
  readOnly,
  autoComplete = "tel-national",
  hint,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | null | undefined;
  disabled?: boolean;
  loading?: boolean;
  readOnly?: boolean;
  autoComplete?: string;
  hint?: ReactNode;
}) {
  return (
    <div className="auth-field">
      <label htmlFor={id}>
        شماره موبایل <RequiredMark />
      </label>
      <div className="relative">
        <Input
          id={id}
          name="mobile"
          dir="ltr"
          type="tel"
          inputMode="tel"
          autoComplete={autoComplete}
          placeholder="09xxxxxxxxx"
          maxLength={16}
          value={value}
          disabled={disabled || loading}
          readOnly={readOnly}
          aria-required
          aria-busy={loading || undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={[error ? `${id}-error` : "", hint ? `${id}-hint` : ""].join(" ").trim() || undefined}
          className="auth-input"
          onChange={(e) => onChange(cleanMobileInput(e.target.value))}
        />
        {loading && <LoaderCircle className="auth-input-spinner animate-spin" aria-hidden="true" />}
      </div>
      {hint && (
        <span id={`${id}-hint`} className="auth-field-hint">
          {hint}
        </span>
      )}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  );
}

/** Password field with a show/hide control. The value only ever lives in the caller's state. */
export function PasswordInput({
  id,
  label,
  value,
  onChange,
  autoComplete,
  error,
  disabled,
  fieldClassName = "auth-field",
  inputClassName = "auth-input",
  toggleClassName = "auth-input-toggle",
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  error?: string | null | undefined;
  disabled?: boolean;
  fieldClassName?: string;
  inputClassName?: string;
  toggleClassName?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className={fieldClassName}>
      <label htmlFor={id}>
        {label} <RequiredMark />
      </label>
      <div className="relative">
        <Input
          id={id}
          type={visible ? "text" : "password"}
          dir="ltr"
          autoComplete={autoComplete}
          value={value}
          disabled={disabled}
          aria-required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`pl-11 ${inputClassName}`}
          onChange={(e) => onChange(e.target.value)}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={`absolute left-1 ${toggleClassName}`}
          aria-label={visible ? `پنهان کردن ${label}` : `نمایش ${label}`}
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </Button>
      </div>
      {error && (
        <span id={`${id}-error`} className={fieldClassName === "auth-field" ? "auth-field-error" : "ws-field-error"} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

/** Requirements are shown exactly as Django supplies them; the browser does not enforce them. */
export function PasswordRequirements({ requirements }: { requirements: Requirements }) {
  if (requirements.items.length === 0) return null;
  return (
    <ul className="set-requirements" aria-label="شرایط رمز عبور">
      {requirements.items.map((r) => (
        <li key={r.id}>{r.text}</li>
      ))}
    </ul>
  );
}

/**
 * One-time code field. A single input keeps paste, SMS autofill and screen readers working and
 * has no keyboard traps; the length always comes from Django.
 */
export function OtpInput({
  id = "auth-otp",
  value,
  onChange,
  length,
  disabled,
  error,
  describedBy,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  length: number;
  disabled?: boolean;
  error?: string | null | undefined;
  describedBy?: string;
}) {
  return (
    <div className="auth-field">
      <label htmlFor={id}>
        کد تأیید <RequiredMark />
      </label>
      <Input
        id={id}
        name="one-time-code"
        dir="ltr"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={length}
        value={value}
        disabled={disabled}
        aria-required
        aria-invalid={error ? true : undefined}
        aria-describedby={[error ? `${id}-error` : "", describedBy ?? ""].join(" ").trim() || undefined}
        className="auth-input auth-otp"
        style={{ ["--otp-length" as string]: length }}
        // Pasted text may hold spaces or Persian digits and be longer than the field allows.
        onPaste={(e) => {
          e.preventDefault();
          onChange(cleanOtp(e.clipboardData.getData("text"), length));
        }}
        onChange={(e) => onChange(cleanOtp(e.target.value, length))}
      />
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  );
}
