import { useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Camera, Lock, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { acceptFile } from "@/lib/files";
import { ContentImage } from "@/features/content/media";
import { ListSkeleton, QueryError } from "@/features/workspace/ui";
import { useAppScope } from "@/features/shell/scope";
import { AccountApiError, type AccountProfile } from "@/types/account";
import { FormNotice, UnsavedChangesGuard, UploadProgressBar, useObjectUrl } from "./shared";

export function validateProfile(
  values: { firstName: string; lastName: string; licenseNumber?: string },
  licenseRequired = false,
) {
  const errors: Record<string, string> = {};
  if (licenseRequired && !values.licenseNumber?.trim())
    errors["licenseNumber"] = "شماره نظام روان‌شناسی را وارد کنید.";
  if (!values.firstName.trim()) errors["firstName"] = "نام را وارد کنید.";
  if (!values.lastName.trim()) errors["lastName"] = "نام خانوادگی را وارد کنید.";
  return errors;
}

export function ProfileSettings() {
  const { account } = useAppScope();
  const query = useQuery(account.queries.profile());
  if (query.isPending) return <ListSkeleton rows={5} />;
  if (query.isError) return <AccountError error={query.error} onRetry={() => query.refetch()} />;
  return <ProfileForm key={query.dataUpdatedAt} profile={query.data} />;
}

export function AccountError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  if (error instanceof AccountApiError && error.kind === "denied")
    return <FormNotice tone="error">{error.message}</FormNotice>;
  return <QueryError error={error} onRetry={onRetry} />;
}

function ProfileForm({ profile: initial }: { profile: AccountProfile }) {
  // Baseline is the last backend-confirmed profile; the cache refreshes on the next visit.
  const [profile, setProfile] = useState(initial);
  const { account } = useAppScope();
  const licenseMode = profile.licenseField ?? "optional";
  const fileInput = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState({
    firstName: profile.firstName,
    lastName: profile.lastName,
    licenseNumber: profile.licenseNumber ?? "",
  });
  const [photo, setPhoto] = useState<File | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);
  const preview = useObjectUrl(photo);
  const editable = profile.capabilities.canEditProfile;
  const dirty =
    values.firstName !== profile.firstName ||
    values.lastName !== profile.lastName ||
    values.licenseNumber !== (profile.licenseNumber ?? "") ||
    !!photo ||
    removePhoto;
  const mutation = useMutation({
    mutationFn: async () =>
      (await account.api()).updateProfile(
        {
          firstName: values.firstName.trim(),
          lastName: values.lastName.trim(),
          licenseNumber: values.licenseNumber.trim() || null,
          photo,
          removePhoto,
        },
        setProgress,
      ),
    onSuccess: (data) => {
      setSaved(true);
      setPhoto(null);
      setRemovePhoto(false);
      setProgress(null);
      setProfile(data);
      setValues({ firstName: data.firstName, lastName: data.lastName, licenseNumber: data.licenseNumber ?? "" });
    },
    onError: (error) => {
      setProgress(null);
      if (error instanceof AccountApiError) setErrors(error.fieldErrors);
    },
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    setSaved(false);
    const next = validateProfile(values, licenseMode === "required");
    setErrors(next);
    if (Object.keys(next).length || mutation.isPending) return;
    mutation.mutate();
  }
  const shownPhoto = removePhoto ? null : preview ? { url: preview, alt: "پیش‌نمایش تصویر انتخاب‌شده" } : profile.photo;
  const field = (key: "firstName" | "lastName" | "licenseNumber", label: string, required: boolean) => (
    <div className="ws-field">
      <label htmlFor={`profile-${key}`}>
        {label} {required ? <span className="text-destructive" aria-hidden="true">*</span> : <span className="text-muted-foreground">(اختیاری)</span>}
      </label>
      <Input
        id={`profile-${key}`}
        value={values[key]}
        disabled={!editable}
        required={required}
        aria-required={required || undefined}
        aria-invalid={errors[key] ? true : undefined}
        aria-describedby={errors[key] ? `profile-${key}-error` : undefined}
        onChange={(e) => {
          setSaved(false);
          setValues({ ...values, [key]: e.target.value });
        }}
      />
      {errors[key] && (
        <span id={`profile-${key}-error`} className="ws-field-error">{errors[key]}</span>
      )}
    </div>
  );
  return (
    <form className="ws-card set-card" onSubmit={submit} noValidate>
      <UnsavedChangesGuard when={dirty && !mutation.isPending} />
      {!editable && <FormNotice tone="error">اجازه ویرایش اطلاعات حساب برای شما فراهم نشده است.</FormNotice>}
      <div className="set-photo-row">
        <div className="set-avatar">
          <ContentImage media={shownPhoto} eager fallback={<UserRound className="size-8 text-primary" aria-label="تصویر پروفایل ثبت نشده است" />} />
        </div>
        <div className="min-w-0 grid gap-2">
          <strong className="text-sm">تصویر پروفایل <span className="text-muted-foreground font-normal">(اختیاری)</span></strong>
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              className="sr-only"
              aria-label="انتخاب تصویر پروفایل"
              onChange={(e) => {
                const picked = e.target.files?.[0] ?? null;
                e.target.value = "";
                // Usability check only; Django decides the accepted formats and size.
                if (picked && !acceptFile(picked, { accept: "image/*", maxSizeBytes: null })) return;
                setPhoto(picked);
                setRemovePhoto(false);
                setSaved(false);
              }}
            />
            <Button type="button" variant="outline" size="sm" disabled={!profile.capabilities.canChangePhoto} onClick={() => fileInput.current?.click()}>
              <Camera />
              {shownPhoto ? "تغییر تصویر" : "انتخاب تصویر"}
            </Button>
            {(photo || (profile.photo && !removePhoto)) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!photo && !profile.capabilities.canRemovePhoto}
                onClick={() => {
                  if (photo) setPhoto(null);
                  else setRemovePhoto(true);
                  setSaved(false);
                }}
              >
                <Trash2 />
                {photo ? "لغو انتخاب" : "حذف تصویر"}
              </Button>
            )}
          </div>
          {photo && <small className="text-muted-foreground">پیش‌نمایش موقت؛ پس از ذخیره، سرویس روانچک تصویر را بررسی می‌کند.</small>}
        </div>
      </div>
      <div className="ws-form">
        <div className="ws-form-row">
          {field("firstName", "نام", true)}
          {field("lastName", "نام خانوادگی", true)}
        </div>
        <div className="ws-form-row">
          <div className="ws-field">
            <label htmlFor="profile-mobile">شماره موبایل (نام کاربری)</label>
            <div className="relative">
              <Input id="profile-mobile" value={profile.mobile} readOnly dir="ltr" className="text-left bg-muted pr-9" aria-describedby="profile-mobile-help" />
              <Lock className="absolute right-3 top-3 size-4 text-muted-foreground" aria-hidden="true" />
            </div>
            <span id="profile-mobile-help" className="text-muted-foreground text-[11px] leading-5">
              {profile.guidance ?? "شماره موبایل فقط از طریق فرایند تأیید امن قابل تغییر است."}
            </span>
          </div>
          {licenseMode !== "hidden" && field("licenseNumber", "شماره نظام روان‌شناسی", licenseMode === "required")}
        </div>
      </div>
      <UploadProgressBar value={progress} />
      {mutation.isError && (
        <FormNotice tone="error">
          {mutation.error instanceof Error ? mutation.error.message : "ذخیره تغییرات ممکن نشد."}
        </FormNotice>
      )}
      {saved && <FormNotice tone="success">تغییرات با موفقیت ذخیره شد.</FormNotice>}
      <div className="set-actions">
        <span>{dirty ? "تغییرات ذخیره نشده دارید." : "\u00a0"}</span>
        <Button type="submit" disabled={!editable || !dirty || mutation.isPending}>
          {mutation.isPending ? "در حال ذخیره…" : "ذخیره تغییرات"}
        </Button>
      </div>
    </form>
  );
}
