import { apiConfig, type ApiConfig } from "@/config/api";
import type { PublicContent } from "@/types/public";
import { normalizePublicContent } from "@/features/content/adapter";

const REQUEST_TIMEOUT_MS = 15_000;

export async function requestPublicContent(
  config: ApiConfig,
  signal?: AbortSignal,
): Promise<PublicContent> {
  const path = config.publicContentPath || "/api/v1/public/content/";
  const serverOrigin = typeof window === "undefined" && typeof process !== "undefined"
    ? process.env["DJANGO_ORIGIN"]
    : undefined;
  let url: string;
  if (config.baseUrl) {
    const base = new URL(config.baseUrl);
    if (!["https:", "http:"].includes(base.protocol)) throw new Error("نشانی سرویس معتبر نیست.");
    const resolved = new URL(path, base);
    if (resolved.origin !== base.origin) throw new Error("نشانی اطلاعات باید متعلق به سرویس روانچک باشد.");
    url = resolved.toString();
  } else {
    if (!path.startsWith("/") || path.startsWith("//")) throw new Error("نشانی سرویس معتبر نیست.");
    url = serverOrigin ? new URL(path, serverOrigin).toString() : path;
  }
  const isSsrRequest = Boolean(serverOrigin) && !config.baseUrl;
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      ...(isSsrRequest ? { "X-Forwarded-Proto": "https" } : {}),
    },
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)])
      : AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error("دریافت اطلاعات ممکن نشد. لطفاً دوباره تلاش کنید.");
  const body: unknown = await response.json();
  try {
    return normalizePublicContent(body);
  } catch {
    throw new Error("اطلاعات دریافتی قابل نمایش نیست.");
  }
}
export async function getPublicContent(signal?: AbortSignal): Promise<PublicContent> {
  if (import.meta.env.DEV && apiConfig.useMocks) {
    const { publicPreview } = await import("@/mocks/public-content");
    return normalizePublicContent(publicPreview);
  }
  return requestPublicContent(apiConfig, signal);
}
