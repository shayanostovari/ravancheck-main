import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PasswordInput, PasswordRequirements } from "@/features/auth/fields";
import { validateNewPassword } from "@/features/auth/logic";
import { ListSkeleton } from "@/features/workspace/ui";
import { useAppScope } from "@/features/shell/scope";
import { AccountApiError, type AccountSecurityState } from "@/types/account";
import { AccountError } from "./profile";
import { FormNotice, UnsavedChangesGuard } from "./shared";

type Fields = { currentPassword: string; newPassword: string; confirmPassword: string };
const empty: Fields = { currentPassword: "", newPassword: "", confirmPassword: "" };

/** Usability checks only; Django verifies the current password and enforces requirements. */
export function validatePasswordForm(values: Fields, configured: boolean) {
  // The same rules as password reset, so first password, change and reset behave alike.
  const errors: Partial<Record<keyof Fields, string>> = validateNewPassword(
    values.newPassword,
    values.confirmPassword,
  );
  if (configured && !values.currentPassword) errors.currentPassword = "رمز عبور فعلی را وارد کنید.";
  return errors;
}

export function SecuritySettings() {
  const { account } = useAppScope();
  const query = useQuery(account.queries.security());
  if (query.isPending) return <ListSkeleton rows={4} />;
  if (query.isError) return <AccountError error={query.error} onRetry={() => query.refetch()} />;
  return <PasswordForm key={query.dataUpdatedAt} initial={query.data} />;
}

function PasswordForm({ initial }: { initial: AccountSecurityState }) {
  const [security, setSecurity] = useState(initial);
  const { account } = useAppScope();
  // Passwords live only in this component's memory and are cleared on success or unmount.
  const [values, setValues] = useState<Fields>(empty);
  const [errors, setErrors] = useState<Partial<Record<keyof Fields, string>>>({});
  const [done, setDone] = useState(false);
  useEffect(() => () => setValues(empty), []);
  const configured = security.passwordConfigured;
  const allowed = configured ? security.capabilities.canChangePassword : security.capabilities.canSetPassword;
  const dirty = Object.values(values).some(Boolean);
  const mutation = useMutation({
    mutationFn: async () =>
      (await account.api()).setPassword({
        currentPassword: configured ? values.currentPassword : null,
        newPassword: values.newPassword,
        confirmPassword: values.confirmPassword,
      }),
    onSuccess: (data) => {
      setValues(empty);
      setDone(true);
      setSecurity(data);
    },
    onError: (error) => {
      if (error instanceof AccountApiError) setErrors(error.fieldErrors);
    },
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    setDone(false);
    const next = validatePasswordForm(values, configured);
    setErrors(next);
    if (Object.keys(next).length || mutation.isPending) return;
    mutation.mutate();
  }
  const field = (key: keyof Fields, label: string) => (
    <PasswordInput
      id={`password-${key}`}
      label={label}
      value={values[key]}
      autoComplete={key === "currentPassword" ? "current-password" : "new-password"}
      error={errors[key]}
      disabled={!allowed}
      fieldClassName="ws-field"
      inputClassName=""
      toggleClassName="top-0.5 size-8"
      onChange={(value) => {
        setDone(false);
        setValues({ ...values, [key]: value });
      }}
    />
  );
  return (
    <form className="ws-card set-card" onSubmit={submit} noValidate>
      <UnsavedChangesGuard when={dirty && !mutation.isPending} />
      <div className="set-section-title">
        <KeyRound className="size-5 text-primary" />
        <div>
          <h2>{configured ? "تغییر رمز عبور" : "تعیین رمز عبور"}</h2>
          <p>
            {configured
              ? "برای ورود با شماره موبایل و رمز عبور، رمز فعلی خود را تغییر دهید."
              : "هنوز برای حساب کاربری خود رمز عبور تعیین نکرده‌اید."}
          </p>
        </div>
      </div>
      {!configured && security.verificationNotice && <FormNotice tone="info">{security.verificationNotice}</FormNotice>}
      {!allowed && <FormNotice tone="error">اجازه این تغییر برای حساب شما فراهم نشده است.</FormNotice>}
      <PasswordRequirements requirements={security.requirements} />
      <div className="ws-form set-narrow">
        {configured && field("currentPassword", "رمز عبور فعلی")}
        {field("newPassword", "رمز عبور جدید")}
        {field("confirmPassword", "تکرار رمز عبور جدید")}
      </div>
      {mutation.isError && (
        <FormNotice tone="error">{mutation.error instanceof Error ? mutation.error.message : "تغییر رمز عبور ممکن نشد."}</FormNotice>
      )}
      {done && <FormNotice tone="success">رمز عبور حساب با موفقیت ثبت شد.</FormNotice>}
      <div className="set-actions">
        <span>&nbsp;</span>
        <Button type="submit" disabled={!allowed || mutation.isPending}>
          {mutation.isPending ? "در حال ثبت…" : configured ? "تغییر رمز عبور" : "تعیین رمز عبور"}
        </Button>
      </div>
    </form>
  );
}
