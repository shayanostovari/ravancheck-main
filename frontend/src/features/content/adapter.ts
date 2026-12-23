import {
  announcementSchema,
  contentItemSchema,
  faqItemSchema,
  homepageSectionSchema,
  navigationItemSchema,
  richTextBlockSchema,
  type ContentLink,
  type Destination,
  type MediaAsset,
  type NavigationItem,
  type RichTextBlock,
} from "@/types/content";
import {
  assessmentSchema,
  publicContentSchema,
  publicPlanSchema,
  type PublicContent,
  type ResolvedSection,
} from "@/types/public";
import type { PlanPresentation } from "@/types/plan";
import { normalizeSeo } from "@/features/editorial/seo-adapter";
import type { z } from "zod";

// Approved public route keys. CMS content can only point at these or at safe external URLs;
// it never grants access to private routes.
export const PUBLIC_ROUTES = {
  home: "/",
  assessments: "/assessments",
  pricing: "/pricing",
  login: "/login",
  register: "/register",
  about: "/about",
  contact: "/contact",
  blog: "/blog",
  terms: "/terms",
  privacy: "/privacy",
  // Private destinations are links only; Django still decides access after sign-in.
  dashboard: "/dashboard",
  subscription: "/dashboard/subscription",
  support: "/dashboard/support",
} as const;
export type PublicRouteKey = keyof typeof PUBLIC_ROUTES;
export type SafeDestination =
  | { kind: "route"; to: (typeof PUBLIC_ROUTES)[PublicRouteKey] }
  | { kind: "external"; href: string };

export function resolveDestination(d: Destination): SafeDestination | null {
  if (d.type === "route")
    return Object.hasOwn(PUBLIC_ROUTES, d.route)
      ? { kind: "route", to: PUBLIC_ROUTES[d.route as PublicRouteKey] }
      : null;
  return safeExternalUrl(d.url) ? { kind: "external", href: d.url } : null;
}
export function safeExternalUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return ["https:", "mailto:", "tel:"].includes(url.protocol);
  } catch {
    return false;
  }
}
// Media: https URLs or same-site root-relative paths only (no protocol-relative, data: or javascript:).
export function safeMediaUrl(value: string): boolean {
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}
export function safeMedia(media: MediaAsset | null | undefined): MediaAsset | null {
  return media && safeMediaUrl(media.url) ? media : null;
}

type Ordered = { order: number; visible: boolean };
/** Keep visible items, sorted by backend order (stable for ties). */
export function visibleSorted<T extends Ordered>(items: T[]): T[] {
  return items
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => item.visible)
    .sort((a, b) => a.item.order - b.item.order || a.index - b.index)
    .map(({ item }) => item);
}
/** Parse each entry independently so one malformed item never hides a whole collection. */
export function parseEach<S extends z.ZodTypeAny>(schema: S, items: unknown[]): z.infer<S>[] {
  return items.flatMap((item) => {
    const parsed = schema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

/** A CMS link is kept only when its destination is an approved route or a safe URL. */
export function safeLink(link: ContentLink | null | undefined): ContentLink | null {
  return link && resolveDestination(link.destination) ? link : null;
}

/**
 * Structured rich content: unknown or malformed blocks are dropped one by one, link addresses that
 * are not https/mailto/tel are removed (their text stays), unsafe media becomes a neutral
 * placeholder, and every heading gets a unique anchor id. HTML is never interpreted.
 */
export function normalizeBlocks(items: unknown[], prefix = "s"): RichTextBlock[] {
  let headings = 0;
  return parseEach(richTextBlockSchema, items).flatMap((block): RichTextBlock[] => {
    switch (block.type) {
      case "heading":
        return [
          { type: "heading", text: block.text, level: block.level, id: `${prefix}-${++headings}` },
        ];
      case "paragraph": {
        const source = block.segments.length
          ? block.segments
          : [{ text: block.text, strong: false, url: null }];
        const segments = source
          .filter((s) => s.text)
          .map((s) => ({
            text: s.text,
            strong: s.strong,
            url: s.url && safeExternalUrl(s.url) ? s.url : null,
          }));
        return segments.length ? [{ type: "paragraph", segments }] : [];
      }
      case "quote":
        return [{ type: "quote", text: block.text, cite: block.cite ?? null }];
      case "list":
        return block.items.length
          ? [{ type: "list", ordered: block.ordered, items: block.items }]
          : [];
      case "image":
        return [{ type: "image", media: safeMedia(block.media), caption: block.caption ?? null }];
      case "table":
        return block.rows.length
          ? [
              {
                type: "table",
                caption: block.caption ?? null,
                headers: block.headers,
                rows: block.rows,
              },
            ]
          : [];
      case "callout":
        return [
          { type: "callout", tone: block.tone, title: block.title ?? null, text: block.text },
        ];
      case "video":
        return [
          {
            type: "video",
            provider: block.provider,
            videoId: block.videoId,
            title: block.title ?? null,
          },
        ];
    }
  });
}

function navigation(items: unknown[]): NavigationItem[] {
  return visibleSorted(parseEach(navigationItemSchema, items)).filter((i) =>
    resolveDestination(i.destination),
  );
}

export function toPlanPresentation(plan: z.infer<typeof publicPlanSchema>): PlanPresentation {
  return {
    id: plan.id,
    name: plan.name,
    planType: plan.planType,
    durationLabel: plan.durationLabel,
    price: plan.price,
    originalPrice: plan.originalPrice ?? null,
    promotionalLabel: plan.promotionalLabel ?? null,
    description: plan.description,
    features: plan.features,
    available: plan.available,
    recommended: plan.recommended,
    discountEligible: plan.discountEligible,
    order: plan.order,
  };
}

function section(raw: z.infer<typeof homepageSectionSchema>): ResolvedSection {
  const link = (l: typeof raw.primaryAction) => (l && resolveDestination(l.destination) ? l : null);
  return {
    id: raw.id,
    type: raw.type,
    eyebrow: raw.eyebrow ?? null,
    title: raw.title ?? null,
    subtitle: raw.subtitle ?? null,
    description: raw.description ?? null,
    image: safeMedia(raw.image),
    primaryAction: link(raw.primaryAction),
    secondaryAction: link(raw.secondaryAction),
    items: visibleSorted(parseEach(contentItemSchema, raw.items)).map((i) => ({
      ...i,
      image: safeMedia(i.image),
    })),
    limit: raw.limit ?? null,
  };
}

/** Single mapping point between the Django response and the public view model. */
export function normalizePublicContent(input: unknown): PublicContent {
  const raw = publicContentSchema.parse(input);
  const s = raw.site;
  const p = raw.pages.pricing;
  const categories = visibleSorted(raw.categories).map((c) => ({
    ...c,
    image: safeMedia(c.image),
  }));
  const categoryIds = new Set(categories.map((c) => c.id));
  return {
    site: {
      siteName: s.siteName,
      brandNameFa: s.brandNameFa,
      brandNameEn: s.brandNameEn ?? null,
      tagline: s.tagline ?? null,
      footerTagline: s.footerTagline ?? null,
      footerNote: s.footerNote ?? null,
      logo: safeMedia(s.logo),
      favicon: safeMedia(s.favicon),
      contact: {
        emails: s.contact.emails,
        phones: s.contact.phones,
        supportPhone: s.contact.supportPhone ?? null,
        businessHours: [...s.contact.businessHours]
          .sort((a, b) => a.order - b.order)
          .map((hours) => ({ ...hours, opens: hours.opens ?? null, closes: hours.closes ?? null })),
        address: s.contact.address ?? null,
      },
      social: visibleSorted(s.social)
        .filter((i) => safeExternalUrl(i.url))
        .map((i) => ({
          id: i.id,
          label: i.label,
          icon: i.icon ?? null,
          order: i.order,
          visible: true,
          destination: { type: "external" as const, url: i.url },
        })),
      headerNavigation: navigation(s.headerNavigation),
      footerNavigation: navigation(s.footerNavigation),
      copyright: s.copyright ?? null,
      announcements: visibleSorted(parseEach(announcementSchema, s.announcements)).map((a) => ({
        ...a,
        link: a.link && resolveDestination(a.link.destination) ? a.link : null,
      })),
    },
    homepage: {
      sections: visibleSorted(parseEach(homepageSectionSchema, raw.homepage.sections)).map(section),
      seo: normalizeSeo(raw.homepage.seo),
    },
    pages: {
      assessments: { ...raw.pages.assessments, seo: normalizeSeo(raw.pages.assessments.seo) },
      pricing: {
        ...p,
        seo: normalizeSeo(p.seo),
        note: p.note ?? null,
        faqEyebrow: p.faqEyebrow ?? null,
        faqTitle: p.faqTitle ?? null,
        comparison: p.comparison
          ? {
              eyebrow: p.comparison.eyebrow ?? null,
              title: p.comparison.title,
              columns: p.comparison.columns,
              rows: visibleSorted(p.comparison.rows),
            }
          : null,
        faqs: visibleSorted(parseEach(faqItemSchema, p.faqs)),
      },
      login: { ...raw.pages.login, audienceNote: raw.pages.login.audienceNote ?? null },
    },
    categories,
    // Hidden, deactivated or orphaned assessments are not listed publicly.
    assessments: visibleSorted(parseEach(assessmentSchema, raw.assessments))
      .filter((a) => categoryIds.has(a.categoryId))
      .map((a) => ({ ...a, image: safeMedia(a.image), seo: normalizeSeo(a.seo) })),
    plans: visibleSorted(parseEach(publicPlanSchema, raw.plans)).map(toPlanPresentation),
  };
}
