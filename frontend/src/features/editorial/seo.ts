import { useEffect } from "react";
import type { SeoMeta } from "@/types/editorial";

type Tag = {
  selector: string;
  create: () => HTMLElement;
  attribute: "content" | "href";
  value: string;
};

/** Metadata values a page presents for a Django SEO record (pure, used by tests and the hook). */
export function seoTags(
  seo: SeoMeta,
  fallbackTitle: string | null,
): { title: string | null; tags: Tag[] } {
  const meta = (key: "name" | "property", name: string, value: string | null): Tag[] =>
    value
      ? [
          {
            selector: `meta[${key}="${name}"]`,
            create: () => {
              const el = document.createElement("meta");
              el.setAttribute(key, name);
              return el;
            },
            attribute: "content",
            value,
          },
        ]
      : [];
  const title = seo.title ?? fallbackTitle;
  return {
    title,
    tags: [
      ...meta("name", "description", seo.description),
      ...meta("property", "og:title", seo.ogTitle ?? title),
      ...meta("property", "og:description", seo.ogDescription ?? seo.description),
      ...meta("property", "og:image", seo.ogImage?.url ?? null),
      ...meta("name", "twitter:image", seo.ogImage?.url ?? null),
      ...meta("name", "robots", seo.robots),
      ...(seo.canonicalUrl
        ? [
            {
              selector: 'link[rel="canonical"]',
              create: () => {
                const el = document.createElement("link");
                el.setAttribute("rel", "canonical");
                return el;
              },
              attribute: "href" as const,
              value: seo.canonicalUrl,
            },
          ]
        : []),
    ],
  };
}

/**
 * Presents Django-supplied metadata in the open page once content has loaded. This runs in the
 * browser only: it improves the tab title and what script-running crawlers may read, and is NOT a
 * guarantee of search indexing (see .lovable/phase-8-public-pages.md, "SEO").
 */
export function useSeo(seo: SeoMeta | undefined, fallbackTitle: string | null = null) {
  useEffect(() => {
    if (!seo) return;
    const { title, tags } = seoTags(seo, fallbackTitle);
    const undo: (() => void)[] = [];
    if (title) {
      const previous = document.title;
      document.title = title;
      undo.push(() => {
        document.title = previous;
      });
    }
    for (const tag of tags) {
      const existing = document.head.querySelector<HTMLElement>(tag.selector);
      if (existing) {
        const previous = existing.getAttribute(tag.attribute);
        existing.setAttribute(tag.attribute, tag.value);
        undo.push(() => {
          if (previous === null) existing.removeAttribute(tag.attribute);
          else existing.setAttribute(tag.attribute, previous);
        });
      } else {
        const el = tag.create();
        el.setAttribute(tag.attribute, tag.value);
        document.head.appendChild(el);
        undo.push(() => el.remove());
      }
    }
    return () => undo.forEach((fn) => fn());
  }, [seo, fallbackTitle]);
}
