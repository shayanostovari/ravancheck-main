import { AuthApiError, type AccountRole, type AuthApi } from "@/types/auth";

// Entirely synthetic, in-memory preview of sign-in, registration and recovery. No SMS is sent,
// no code is generated, no password or code is kept, and nothing is written to browser storage.
// "Signed in" here only means the preview pretends Django confirmed a session.
export const AUTH_SCENARIOS = [
  ["success", "پاسخ موفق"],
  ["invalidCredentials", "اطلاعات ورود نادرست"],
  ["incorrectOtp", "کد نادرست"],
  ["expiredOtp", "کد منقضی‌شده"],
  ["resendRestricted", "محدودیت ارسال دوباره کد"],
  ["tooManyAttempts", "تلاش بیش از حد"],
  ["existingAccount", "ثبت‌نام: حساب موجود"],
  ["minimalForm", "ثبت‌نام: فرم حداقلی"],
  ["validation", "خطای اعتبارسنجی سرویس"],
  ["registrationClosed", "ثبت‌نام در دسترس نیست"],
  ["restrictedAccount", "حساب محدودشده"],
  ["accountUnavailable", "حساب در دسترس نیست"],
  ["expiredContext", "مهلت مرحله تمام شده"],
  ["network", "قطع ارتباط"],
  ["server", "خطای موقت سرویس"],
  ["noContent", "بدون محتوای ویرایشی"],
] as const;
export type AuthPreviewScenario = (typeof AUTH_SCENARIOS)[number][0];
export const SESSION_SCENARIOS = [
  ["auto", "نشست معتبر"],
  ["expired", "نشست منقضی‌شده"],
  ["unauthorized", "دسترسی غیرمجاز"],
  ["restricted", "حساب محدودشده"],
  ["failure", "خطای بررسی نشست"],
] as const;
export type SessionPreviewScenario = (typeof SESSION_SCENARIOS)[number][0];

type Purpose = "login" | "registration" | "recovery";
const initial = () => ({
  scenario: "success" as AuthPreviewScenario,
  sessionScenario: "auto" as SessionPreviewScenario,
  role: "psychologist" as AccountRole,
  codeLength: 5,
  /** "open": nobody signed in or out yet in this page load; the opened area is shown. */
  signedIn: "open" as "open" | AccountRole | null,
  openRole: "psychologist" as AccountRole,
});
let state = initial();
let delay = 450;
let counter = 0;
const challenges = new Map<string, { purpose: Purpose; mobile: string }>();
const contexts = new Map<string, Purpose>();

export const authPreviewState = () => ({ ...state });
export function setAuthScenario(next: AuthPreviewScenario) {
  state.scenario = next;
}
export function setSessionScenario(next: SessionPreviewScenario) {
  state.sessionScenario = next;
}
export function setAuthPreviewRole(next: AccountRole) {
  state.role = next;
}
export function setAuthPreviewCodeLength(next: number) {
  state.codeLength = next;
}
export function setAuthPreviewDelay(ms: number) {
  delay = ms;
}
export function resetAuthPreview() {
  state = initial();
  challenges.clear();
  contexts.clear();
}
/**
 * Preview convenience only: while nobody has signed in or out during this page load, opening a
 * private area shows it with a synthetic account of that area, so every screen stays reviewable
 * after a refresh. After a preview sign-in or sign-out the confirmed role is respected.
 */
export function openPreviewArea(role: AccountRole) {
  if (state.signedIn === "open") state.openRole = role;
}

const wait = () => new Promise<void>((resolve) => setTimeout(resolve, delay));
const account = (role: AccountRole) => ({
  displayName: role === "clinicManager" ? "مدیر کلینیک (نمونه)" : "روان‌شناس (نمونه)",
  role,
  capabilities: { canAccessDashboard: role === "psychologist", canAccessClinic: role === "clinicManager" },
});
const authenticated = (role: AccountRole) => ({ state: "authenticated", account: account(role) });
function failIfOffline() {
  if (state.scenario === "network") throw new TypeError("preview network failure");
  if (state.scenario === "server") throw new AuthApiError("server");
}
async function request(purpose: Purpose, mobile: string) {
  await wait();
  failIfOffline();
  if (state.scenario === "tooManyAttempts") throw new AuthApiError("tooManyAttempts", {}, 300);
  if (purpose === "registration" && state.scenario === "registrationClosed")
    throw new AuthApiError("registrationClosed");
  const repeated = [...challenges.values()].some((c) => c.purpose === purpose && c.mobile === mobile);
  if (state.scenario === "resendRestricted" && repeated)
    throw new AuthApiError("resendRestricted", {}, 120);
  const challengeId = `preview-challenge-${++counter}`;
  challenges.set(challengeId, { purpose, mobile });
  return {
    challengeId,
    codeLength: state.codeLength,
    resendAfterSeconds: state.scenario === "resendRestricted" ? 120 : 20,
    destinationHint: null,
  };
}
/** Any code of the configured length is accepted in the success scenario; none is generated. */
async function verify(purpose: Purpose, challengeId: string, code: string) {
  await wait();
  failIfOffline();
  const challenge = challenges.get(challengeId);
  if (!challenge || challenge.purpose !== purpose || state.scenario === "expiredOtp")
    throw new AuthApiError("expiredCode");
  if (state.scenario === "tooManyAttempts") throw new AuthApiError("tooManyAttempts", {}, 300);
  if (state.scenario === "incorrectOtp" || !new RegExp(`^\\d{${state.codeLength}}$`).test(code))
    throw new AuthApiError("invalidCode");
  challenges.delete(challengeId);
  return challenge;
}
function signIn(role: AccountRole) {
  if (state.scenario === "restrictedAccount") throw new AuthApiError("restricted");
  if (state.scenario === "accountUnavailable") throw new AuthApiError("accountUnavailable");
  state.signedIn = role;
  return { session: authenticated(role) };
}
const sample = (text: string) => `${text} (متن نمونه نمایشی)`;
const requirements = {
  minLength: 8,
  items: [
    { id: "r1", text: "حداقل ۸ نویسه (نمونه نمایشی؛ شرایط نهایی را سرویس روانچک تعیین می‌کند)" },
    { id: "r2", text: "ترکیبی از حروف و اعداد" },
  ],
};

export const previewAuthApi: AuthApi = {
  async getContext() {
    await wait();
    failIfOffline();
    if (state.scenario === "noContent") return {};
    return {
      content: {
        pages: {
          login: {
            title: "ورود به حساب کاربری",
            description: sample("برای ورود، شماره موبایل حساب خود را وارد کنید."),
            notices: [
              { id: "n-hidden", text: "این اطلاعیه پنهان است.", visible: false },
              { id: "n1", tone: "info", text: sample("اطلاعیه‌های این صفحه از پنل مدیریت تنظیم می‌شوند."), order: 1 },
            ],
          },
          register: {
            title: "ایجاد حساب کاربری",
            description: sample("ثبت‌نام برای همه متخصصان آزاد است و شماره نظام روان‌شناسی اختیاری است."),
            helpText: sample("رمز عبور را می‌توانید بعداً از بخش امنیت حساب تعیین کنید."),
          },
          forgotPassword: {
            title: "بازیابی رمز عبور",
            description: sample("شماره موبایل حساب خود را وارد کنید."),
          },
          resetPassword: { title: "تعیین رمز عبور جدید", description: null },
        },
        image: null,
        sections: [
          { id: "s2", title: "راهنمای ورود", text: sample("متن راهنمای قابل ویرایش در پنل مدیریت."), order: 2 },
          { id: "s1", title: "درباره حساب حرفه‌ای", text: sample("این بخش اختیاری است و می‌تواند پنهان شود."), order: 1 },
        ],
        supportLinks: [
          { id: "l1", label: "تماس با ما", destination: { type: "route", route: "contact" }, order: 1 },
          { id: "l-unsafe", label: "پیوند ناامن", destination: { type: "external", url: "javascript:alert(1)" } },
        ],
        contactNote: null,
      },
      capabilities: { otpLogin: true, passwordLogin: true, registration: true, passwordRecovery: true },
    };
  },
  requestLoginOtp: ({ mobile }) => request("login", mobile),
  async verifyLoginOtp({ challengeId, code }) {
    await verify("login", challengeId, code);
    return signIn(state.role);
  },
  async passwordLogin({ password }) {
    await wait();
    failIfOffline();
    if (state.scenario === "tooManyAttempts") throw new AuthApiError("tooManyAttempts", {}, 300);
    if (state.scenario === "invalidCredentials" || !password)
      throw new AuthApiError("invalidCredentials");
    return signIn(state.role);
  },
  requestRegistrationOtp: ({ mobile }) => request("registration", mobile),
  async verifyRegistrationOtp({ challengeId, code }) {
    const { mobile } = await verify("registration", challengeId, code);
    if (state.scenario === "existingAccount") return { outcome: "existingAccount" };
    const registrationContext = `preview-registration-${++counter}`;
    contexts.set(registrationContext, "registration");
    const minimal = state.scenario === "minimalForm";
    return {
      outcome: "verified",
      registrationContext,
      mobile,
      form: {
        licenseField: minimal ? "hidden" : "optional",
        photo: minimal
          ? null
          : {
              accept: "image/png,image/jpeg",
              restrictions: ["قالب PNG یا JPG (نمونه نمایشی)", "حداکثر حجم ۲ مگابایت (نمونه نمایشی)"],
              maxSizeBytes: 2_000_000,
            },
        legal: minimal
          ? { required: false, documents: [] }
          : {
              required: true,
              label: null,
              documents: [
                { kind: "terms", label: "قوانین و مقررات", version: "نمونه ۱" },
                { kind: "privacy", label: "حریم خصوصی", version: "نمونه ۱" },
              ],
            },
      },
    };
  },
  async completeRegistration({ registrationContext }) {
    await wait();
    failIfOffline();
    if (contexts.get(registrationContext) !== "registration" || state.scenario === "expiredContext")
      throw new AuthApiError("expiredContext");
    if (state.scenario === "validation")
      throw new AuthApiError("validation", {
        licenseNumber: "این شماره نظام روان‌شناسی پذیرفته نشد (پاسخ نمونه نمایشی).",
      });
    contexts.delete(registrationContext);
    // Public registration only ever creates an individual psychologist account.
    return { outcome: "created", ...signIn("psychologist") };
  },
  requestRecoveryOtp: ({ mobile }) => request("recovery", mobile),
  async verifyRecoveryOtp({ challengeId, code }) {
    await verify("recovery", challengeId, code);
    const recoveryContext = `preview-recovery-${++counter}`;
    contexts.set(recoveryContext, "recovery");
    return { recoveryContext, requirements };
  },
  async resetPassword({ recoveryContext }) {
    await wait();
    failIfOffline();
    if (contexts.get(recoveryContext) !== "recovery") throw new AuthApiError("invalidContext");
    if (state.scenario === "expiredContext") throw new AuthApiError("expiredContext");
    if (state.scenario === "validation")
      throw new AuthApiError("validation", {
        newPassword: "این رمز عبور شرایط لازم را ندارد (پاسخ نمونه نمایشی).",
      });
    contexts.delete(recoveryContext);
    // The password is discarded. No session is created: the user signs in again.
    return { outcome: "reset", session: null };
  },
  async getSession() {
    await wait();
    if (state.sessionScenario === "failure") throw new AuthApiError("server");
    if (state.sessionScenario !== "auto") return { state: state.sessionScenario, account: null };
    if (state.signedIn === null) return { state: "unauthenticated", account: null };
    return authenticated(state.signedIn === "open" ? state.openRole : state.signedIn);
  },
  async logout() {
    await wait();
    failIfOffline();
    state.signedIn = null;
    return { outcome: "loggedOut" };
  },
};
