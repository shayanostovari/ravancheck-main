/**
 * Public origin of the deployed site (for example `https://example.ir`), used only to build
 * absolute canonical and Open Graph addresses. Public origins must use HTTPS; HTTP is limited to
 * loopback hosts for local development.
 */
export function siteOriginFrom(value: unknown): string {
  if (typeof value !== "string" || !value) return "";
  try {
    const url = new URL(value);
    const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    return url.protocol === "https:" || (url.protocol === "http:" && isLoopback) ? url.origin : "";
  } catch {
    return "";
  }
}
export const siteOrigin = siteOriginFrom(import.meta.env["VITE_SITE_URL"]);

/** Indexing stays off for the public preview unless a local/production build opts in explicitly. */
export const publicIndexingEnabled = import.meta.env["VITE_PUBLIC_INDEXING_ENABLED"] === "true";
export const publicRobotsContent = publicIndexingEnabled
  ? "index,follow"
  : "noindex,nofollow,noarchive";
