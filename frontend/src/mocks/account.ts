import {
  AccountApiError,
  type AccountApi,
  type AccountProfile,
  type AccountSecurityState,
  type PersonalBranding,
  type UploadProgress,
} from "@/types/account";
import approvedLogo from "@/assets/ravancheck-logo.jpg.asset.json";

// Entirely synthetic, in-memory preview account. No real person, password or file storage.
// Passwords are never stored: the preview only flips the "configured" flag.
export type AccountPreviewScenario = "complete" | "minimal" | "restricted";
let scenario: AccountPreviewScenario = "complete";
let photoUrl: string | null = null;
let logoUrl: string | null = null;

const requirements = {
  minLength: 8,
  items: [
    { id: "r1", text: "حداقل ۸ نویسه (نمونه نمایشی؛ شرایط نهایی را سرویس روانچک تعیین می‌کند)" },
    { id: "r2", text: "ترکیبی از حروف و اعداد" },
  ],
};
function state() {
  const complete = scenario === "complete";
  return {
    profile: {
      firstName: "نازنین",
      lastName: "احمدی",
      mobile: "09120000000",
      licenseNumber: complete ? "ن-۰۰۰۰۰ (نمونه)" : null,
      photo: photoUrl ? { url: photoUrl, alt: "تصویر پروفایل نمونه" } : null,
      capabilities: {
        canEditProfile: scenario !== "restricted",
        canChangePhoto: scenario !== "restricted",
        canRemovePhoto: scenario !== "restricted",
      },
      guidance:
        "تغییر شماره موبایل فقط از طریق فرایند تأیید امن سرویس روانچک ممکن خواهد بود.",
    } satisfies AccountProfile,
    security: {
      passwordConfigured: passwordConfigured,
      requirements,
      verificationNotice:
        "تعیین رمز عبور در نسخه نهایی نیازمند تأیید هویت از سوی سرویس روانچک است. در این نسخه نمایشی هیچ کد تأییدی ارسال نمی‌شود.",
      capabilities: {
        canSetPassword: scenario !== "restricted",
        canChangePassword: scenario !== "restricted",
      },
    } satisfies AccountSecurityState,
    branding: {
      logo: logoUrl ? { url: logoUrl, alt: "لوگوی اختصاصی نمونه" } : null,
      upload: {
        accept: "image/png,image/jpeg,image/svg+xml",
        restrictions: [
          "قالب‌های PNG، JPG یا SVG (نمونه نمایشی)",
          "حداکثر حجم ۲ مگابایت (نمونه نمایشی)",
        ],
        maxSizeBytes: 2_000_000,
      },
      capabilities: { canUpload: scenario !== "restricted", canRemove: scenario !== "restricted" },
      guidance: "این لوگو فقط در گزارش‌های PDF تولیدشده توسط سرویس روانچک استفاده می‌شود.",
    } satisfies PersonalBranding,
  };
}
let passwordConfigured = true;
export function setAccountPreviewScenario(next: AccountPreviewScenario) {
  scenario = next;
  passwordConfigured = next === "complete";
  // Approved RavanCheck logo stands in as a synthetic image; never generated or stock media.
  photoUrl = next === "complete" ? approvedLogo.url : null;
  logoUrl = next === "complete" ? approvedLogo.url : null;
}
setAccountPreviewScenario("complete");

const wait = async (onProgress?: UploadProgress) => {
  for (const f of [0.3, 0.7, 1]) {
    await new Promise((r) => setTimeout(r, 180));
    onProgress?.(f);
  }
};
const denied = () =>
  new AccountApiError("denied", "اجازه این تغییر برای حساب شما فراهم نشده است.");

export const previewAccountApi: AccountApi = {
  async getProfile() {
    await wait();
    return state().profile;
  },
  async updateProfile(request, onProgress) {
    if (scenario === "restricted") throw denied();
    await wait(onProgress);
    if (request.removePhoto) photoUrl = null;
    // Preview never stores the selected file; it keeps a neutral synthetic image instead.
    if (request.photo) photoUrl = approvedLogo.url;
    return { ...state().profile, firstName: request.firstName, lastName: request.lastName, licenseNumber: request.licenseNumber };
  },
  async getSecurity() {
    await wait();
    return state().security;
  },
  async setPassword(request) {
    if (scenario === "restricted") throw denied();
    await wait();
    if (request.newPassword.length < requirements.minLength)
      throw new AccountApiError("validation", "رمز عبور با شرایط اعلام‌شده مطابقت ندارد.", {
        newPassword: "رمز عبور جدید کوتاه‌تر از حد مجاز است.",
      });
    passwordConfigured = true;
    return state().security;
  },
  async getBranding() {
    await wait();
    return state().branding;
  },
  async uploadLogo(_file, onProgress) {
    if (scenario === "restricted") throw denied();
    await wait(onProgress);
    logoUrl = approvedLogo.url;
    return state().branding;
  },
  async removeLogo() {
    if (scenario === "restricted") throw denied();
    await wait();
    logoUrl = null;
    return state().branding;
  },
};
