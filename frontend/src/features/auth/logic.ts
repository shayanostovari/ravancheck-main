import { toLatinDigits } from "@/lib/digits";
import { fileRuleProblem } from "@/lib/files";
import type { AccountRole, AccountSession, AuthErrorKind } from "@/types/auth";

// Pure presentation helpers. None of them is a security control: Django validates every value.

/** Keeps digits (and a leading +) only, converting Persian and Arabic digits. */
export function cleanMobileInput(value: string): string {
  const latin = toLatinDigits(value).replace(/[^\d+]/g, "");
  return (latin.startsWith("+") ? "+" : "") + latin.replace(/\+/g, "");
}
/**
 * Usability normalisation to the local form `09xxxxxxxxx` (accepts +98, 0098, 98 and 9… forms).
 * Returns null when the text cannot be an Iranian mobile number. A valid shape says nothing
 * about whether an account exists.
 */
export function normalizeMobile(value: string): string | null {
  let digits = cleanMobileInput(value).replace(/^\+/, "");
  if (digits.startsWith("0098")) digits = digits.slice(4);
  else if (digits.startsWith("98") && digits.length === 12) digits = digits.slice(2);
  if (digits.startsWith("9") && digits.length === 10) digits = `0${digits}`;
  return /^09\d{9}$/.test(digits) ? digits : null;
}
export const MOBILE_FORMAT_ERROR = "شماره موبایل را به شکل ۰۹۱۲۳۴۵۶۷۸۹ وارد کنید.";
export function mobileError(value: string): string | null {
  if (!value.trim()) return "شماره موبایل را وارد کنید.";
  return normalizeMobile(value) ? null : MOBILE_FORMAT_ERROR;
}

/** Digits only, Persian/Arabic converted, cut to the length Django configured. */
export function cleanOtp(value: string, length: number): string {
  return toLatinDigits(value).replace(/\D/g, "").slice(0, length);
}

const HOME: Record<AccountRole, "/dashboard" | "/clinic"> = {
  psychologist: "/dashboard",
  clinicManager: "/clinic",
};
export function homeForRole(role: AccountRole): "/dashboard" | "/clinic" {
  return HOME[role];
}
/**
 * Where to go after Django confirms a session. A requested return path is used only when it is
 * an internal path inside the confirmed role's own area; anything else (other origins, protocol
 * tricks, another role's area, patient assessment links) falls back to the role's home.
 */
export function destinationAfterSignIn(role: AccountRole, requested: unknown): string {
  const home = homeForRole(role);
  if (typeof requested !== "string" || requested.length > 512) return home;
  if (!/^\/[A-Za-z0-9\-._~/$]*(\?[A-Za-z0-9\-._~=&%]*)?$/.test(requested)) return home;
  const path = requested.split("?")[0] ?? "";
  if (path.includes("//") || path.includes("..")) return home;
  return path === home || path.startsWith(`${home}/`) ? requested : home;
}
/** Return paths are only ever remembered for the two private areas, never for patient links. */
export function returnPathFor(pathname: string): string | undefined {
  return pathname.startsWith("/dashboard") || pathname.startsWith("/clinic") ? pathname : undefined;
}

export type AccessDecision =
  | { kind: "granted" }
  | { kind: "login" }
  | { kind: "expired" }
  | { kind: "denied"; home: string | null }
  | { kind: "restricted" };
/** Presentation decision for a private shell from Django's session answer; not authorization. */
export function accessFor(shell: AccountRole, session: AccountSession): AccessDecision {
  if (session.state === "unauthenticated") return { kind: "login" };
  if (session.state === "expired") return { kind: "expired" };
  if (session.state === "restricted") return { kind: "restricted" };
  if (session.state === "unauthorized" || !session.account) return { kind: "denied", home: null };
  if (session.account.role !== shell)
    return { kind: "denied", home: homeForRole(session.account.role) };
  return { kind: "granted" };
}

// Fixed, neutral messages: unauthenticated screens never say whether an account exists, which
// credential was wrong, or whether a password is configured. Server text is not rendered.
const MESSAGES: Record<AuthErrorKind, string> = {
  unavailable:
    "سرویس حساب کاربری روانچک هنوز متصل نشده است. هیچ کدی ارسال نشده و ورودی انجام نشده است.",
  network: "ارتباط با سرویس برقرار نشد. اتصال اینترنت خود را بررسی و دوباره تلاش کنید.",
  server: "در حال حاضر انجام این درخواست ممکن نیست. کمی بعد دوباره تلاش کنید.",
  validation: "اطلاعات واردشده پذیرفته نشد. موارد مشخص‌شده را بررسی کنید.",
  invalidCredentials: "ورود با این اطلاعات ممکن نشد. شماره موبایل و رمز عبور را بررسی کنید.",
  invalidCode: "کد واردشده پذیرفته نشد. کد را بررسی و دوباره وارد کنید.",
  expiredCode: "مهلت استفاده از این کد به پایان رسیده است. کد تازه‌ای درخواست کنید.",
  tooManyAttempts: "تعداد تلاش‌ها بیش از حد مجاز است. کمی بعد دوباره تلاش کنید.",
  resendRestricted: "هنوز امکان درخواست دوباره کد فراهم نیست. کمی صبر کنید.",
  restricted: "دسترسی این حساب موقتاً محدود شده است.",
  accountUnavailable: "ورود به این حساب در حال حاضر ممکن نیست.",
  existingAccount: "ادامه ثبت‌نام با این شماره ممکن نیست. از صفحه ورود وارد حساب خود شوید.",
  registrationClosed: "ثبت‌نام در حال حاضر در دسترس نیست. کمی بعد دوباره تلاش کنید.",
  expiredContext: "مهلت این مرحله به پایان رسیده است. فرایند را از ابتدا آغاز کنید.",
  invalidContext: "این مرحله بدون تأیید شماره موبایل در دسترس نیست. فرایند را از ابتدا آغاز کنید.",
};
export function authErrorMessage(error: unknown): string {
  const kind = (error as { kind?: unknown } | null)?.kind;
  return typeof kind === "string" && Object.hasOwn(MESSAGES, kind)
    ? MESSAGES[kind as AuthErrorKind]
    : MESSAGES.server;
}

export function validateNewPassword(newPassword: string, confirmPassword: string) {
  const errors: { newPassword?: string; confirmPassword?: string } = {};
  if (!newPassword) errors.newPassword = "رمز عبور جدید را وارد کنید.";
  if (!confirmPassword) errors.confirmPassword = "تکرار رمز عبور جدید را وارد کنید.";
  else if (newPassword !== confirmPassword)
    errors.confirmPassword = "تکرار رمز عبور با رمز عبور جدید یکسان نیست.";
  return errors;
}
export function validateRegistration(values: { firstName: string; lastName: string }) {
  const errors: { firstName?: string; lastName?: string } = {};
  if (!values.firstName.trim()) errors.firstName = "نام را وارد کنید.";
  if (!values.lastName.trim()) errors.lastName = "نام خانوادگی را وارد کنید.";
  return errors;
}
/** Usability check of a chosen photo against Django's upload settings; Django re-validates. */
export function photoError(
  file: File,
  upload: { accept: string | null; maxSizeBytes: number | null },
): string | null {
  const problem = fileRuleProblem(file, upload);
  if (problem === "type") return "قالب این فایل برای تصویر پروفایل پذیرفته نمی‌شود.";
  if (problem === "size") return "حجم این تصویر بیشتر از حد مجاز است.";
  return null;
}
