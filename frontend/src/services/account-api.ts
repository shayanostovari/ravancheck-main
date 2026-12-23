import { queryOptions } from "@tanstack/react-query";
import { dashboardConfig } from "@/config/dashboard";
import { djangoRequest, DjangoHttpError } from "@/lib/django-api";
import { AccountApiError, type AccountApi } from "@/types/account";
import { z } from "zod";

const notConnected = () =>
  Promise.reject(
    new AccountApiError(
      "unavailable",
      "سرویس حساب کاربری هنوز متصل نشده است. اطلاعات واقعی پس از اتصال سرویس روانچک نمایش داده می‌شود.",
    ),
  );
// Production fails closed. Preview fixtures are never imported on this path.
export const unconnectedAccountApi: AccountApi = {
  getProfile: notConnected,
  updateProfile: notConnected,
  getSecurity: notConnected,
  setPassword: notConnected,
  getBranding: notConnected,
  uploadLogo: notConnected,
  removeLogo: notConnected,
};
const media = z.object({ url: z.string(), alt: z.string() }).nullable();
const profileSchema = z.object({
  firstName: z.string(), lastName: z.string(), mobile: z.string(), licenseNumber: z.string().nullable(),
  photo: media, licenseField: z.enum(["hidden", "optional", "required"]),
  capabilities: z.object({ canEditProfile: z.boolean(), canChangePhoto: z.boolean(), canRemovePhoto: z.boolean() }),
  guidance: z.string().nullable(),
});
const securitySchema = z.object({
  passwordConfigured: z.boolean(), requirements: z.object({ items: z.array(z.object({ id: z.string(), text: z.string() })), minLength: z.number().nullable() }),
  verificationNotice: z.string().nullable(), capabilities: z.object({ canSetPassword: z.boolean(), canChangePassword: z.boolean() }),
});
const brandingSchema = z.object({
  logo: media, upload: z.object({ accept: z.string().nullable(), restrictions: z.array(z.string()), maxSizeBytes: z.number().nullable() }),
  capabilities: z.object({ canUpload: z.boolean(), canRemove: z.boolean() }), guidance: z.string().nullable(),
});
async function accountRequest<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  try { return schema.parse(await djangoRequest(path, init)); }
  catch (error) {
    const kind = error instanceof DjangoHttpError && error.status === 403 ? "denied"
      : error instanceof DjangoHttpError && error.status === 404 ? "notFound"
      : error instanceof DjangoHttpError && error.status === 400 ? "validation" : "unavailable";
    throw new AccountApiError(kind, kind === "denied" ? "دسترسی به این بخش مجاز نیست." : "درخواست تنظیمات حساب انجام نشد.");
  }
}
export const djangoAccountApi: AccountApi = {
  getProfile: () => accountRequest("/api/v1/auth/profile/", profileSchema),
  updateProfile: async (request, progress) => {
    const form = new FormData();
    form.set("firstName", request.firstName); form.set("lastName", request.lastName);
    if (request.licenseNumber) form.set("licenseNumber", request.licenseNumber);
    if (request.photo) form.set("photo", request.photo);
    if (request.removePhoto) form.set("removePhoto", "true");
    progress?.(0);
    const result = await accountRequest("/api/v1/auth/profile/update/", profileSchema, { method: "PATCH", body: form });
    progress?.(1);
    return result;
  },
  getSecurity: () => accountRequest("/api/v1/auth/security/", securitySchema),
  setPassword: (request) => accountRequest("/api/v1/auth/security/password/", securitySchema, { method: "POST", body: JSON.stringify(request) }),
  getBranding: () => accountRequest("/api/v1/auth/branding/", brandingSchema),
  uploadLogo: async (file, progress) => {
    const form = new FormData(); form.set("logo", file); progress?.(0);
    const result = await accountRequest("/api/v1/auth/branding/logo/upload/", brandingSchema, { method: "POST", body: form });
    progress?.(1);
    return result;
  },
  removeLogo: () => accountRequest("/api/v1/auth/branding/logo/remove/", brandingSchema, { method: "POST" }),
};
export async function accountApi(preview = dashboardConfig.preview): Promise<AccountApi> {
  if (!import.meta.env.DEV || !preview) return djangoAccountApi;
  const { previewAccountApi } = await import("@/mocks/account");
  return previewAccountApi;
}
const base = { retry: false, gcTime: 5 * 60_000 } as const;
/** Query options bound to one account provider and cache prefix (one per authenticated role scope). */
export function createAccountQueries(root: readonly string[], api: () => Promise<AccountApi>) {
  return {
    root,
    profile: () =>
      queryOptions({ ...base, queryKey: [...root, "profile"], queryFn: async () => (await api()).getProfile() }),
    security: () =>
      queryOptions({ ...base, queryKey: [...root, "security"], queryFn: async () => (await api()).getSecurity() }),
    branding: () =>
      queryOptions({ ...base, queryKey: [...root, "branding"], queryFn: async () => (await api()).getBranding() }),
  };
}
export type AccountQueries = ReturnType<typeof createAccountQueries>;
export const accountQueries = createAccountQueries(["account"], () => accountApi());
