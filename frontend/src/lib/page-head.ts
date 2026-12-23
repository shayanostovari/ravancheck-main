import { publicIndexingEnabled, siteOrigin } from "@/config/site";
import type { SeoMeta } from "@/types/editorial";
import type { MediaAsset } from "@/types/content";

/**
 * Static, server-rendered defaults; Django metadata is presented on top once content loads.
 * With a configured site origin the canonical and Open Graph addresses are absolute. Without
 * one the canonical stays relative and `og:url` (which must be absolute) is left out.
 */
export function publicHead(
  title: string,
  description: string,
  path?: string,
  type: "website" | "article" = "website",
  origin: string = siteOrigin,
) {
  return {
    meta: [
      { title: `${title} | روانچک` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} | روانچک` },
      { property: "og:description", content: description },
      { property: "og:type", content: type },
      { name: "twitter:card", content: "summary_large_image" },
      ...(path && origin ? [{ property: "og:url", content: `${origin}${path}` }] : []),
    ],
    ...(path ? { links: [{ rel: "canonical", href: `${origin}${path}` }] } : {}),
  };
}

/** SSR metadata from a published Django page, with only validated absolute canonical/share URLs. */
export function publicSeoHead(
  seo: SeoMeta | undefined,
  fallbackTitle: string,
  fallbackDescription: string,
  path: string,
  type: "website" | "article" = "website",
  favicon?: MediaAsset | null,
  indexingEnabled: boolean = publicIndexingEnabled,
) {
  const title = seo?.title || fallbackTitle;
  const description = seo?.description || fallbackDescription;
  const base = publicHead(title, description, undefined, type);
  const meta = base.meta.map((item) => {
    if ("property" in item && item.property === "og:title")
      return { ...item, content: seo?.ogTitle || `${title} | روانچک` };
    if ("property" in item && item.property === "og:description")
      return { ...item, content: seo?.ogDescription || description };
    return item;
  });
  const canonicalValue = seo?.canonicalUrl || (siteOrigin ? `${siteOrigin}${path}` : path);
  const canonical = canonicalValue.startsWith("/") && siteOrigin ? new URL(canonicalValue, siteOrigin).href : canonicalValue;
  const imageValue = seo?.ogImage?.url;
  const image = imageValue?.startsWith("/") ? (siteOrigin ? new URL(imageValue, siteOrigin).href : null) : imageValue;
  return {
    meta: [
      ...meta,
      {
        name: "robots",
        content: indexingEnabled ? seo?.robots || "index,follow" : "noindex,nofollow,noarchive",
      },
      ...(image
        ? [
            { property: "og:image", content: image },
            { name: "twitter:image", content: image },
          ]
        : []),
      ...(canonical ? [{ property: "og:url", content: canonical }] : []),
    ],
    links: [
      ...(canonical ? [{ rel: "canonical", href: canonical }] : []),
      ...(favicon ? [{ rel: "icon", href: favicon.url }] : []),
    ],
  };
}
