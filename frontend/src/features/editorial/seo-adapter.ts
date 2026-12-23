import { seoSchema, type SeoMeta } from "@/types/editorial";
import type { z } from "zod";

const ROBOTS =
  /^(index|noindex|follow|nofollow|noarchive|nosnippet)(\s*,\s*(index|noindex|follow|nofollow|noarchive|nosnippet))*$/;

function httpsUrl(value: string | null | undefined) {
  if (!value) return null;
  try {
    return new URL(value).protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

function safePublicUrl(value: string | null | undefined) {
  if (!value) return null;
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  return httpsUrl(value);
}

function safeShareImage(value: string | null | undefined) {
  if (!value) return null;
  if (value.startsWith("/media/public/") && !value.startsWith("//")) return value;
  return httpsUrl(value);
}

/** SEO values are data, not HTML; keep only valid robots directives and HTTPS share assets. */
export function normalizeSeo(raw: z.infer<typeof seoSchema>): SeoMeta {
  const image = raw.ogImage;
  const robots = raw.robots?.trim().toLowerCase();
  return {
    title: raw.title || null,
    description: raw.description || null,
    canonicalUrl: safePublicUrl(raw.canonicalUrl),
    ogTitle: raw.ogTitle || null,
    ogDescription: raw.ogDescription || null,
    ogImage: image && safeShareImage(image.url) ? image : null,
    robots: robots && ROBOTS.test(robots) ? robots : null,
  };
}
