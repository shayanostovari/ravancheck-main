import { contentItemSchema, type MediaAsset, type NavigationItem } from "@/types/content";
import {
  normalizeBlocks,
  parseEach,
  safeLink,
  safeMedia,
  safeMediaUrl,
  visibleSorted,
} from "@/features/content/adapter";
import {
  aboutPageSchema,
  aboutSectionSchema,
  articleDetailSchema,
  articleListSchema,
  articleSummarySchema,
  blogCategorySchema,
  blogConfigSchema,
  contactFieldSchema,
  contactPageSchema,
  contactResultSchema,
  labelledValueSchema,
  legalDocumentSchema,
  legalSectionSchema,
  legalSubsectionSchema,
  type AboutPage,
  type ArticleDetail,
  type ArticleList,
  type ArticleSummary,
  type BlogConfig,
  type ContactPage,
  type ContactResult,
  type LabelledValue,
  type LegalDocument,
  type SeoMeta,
} from "@/types/editorial";
import { normalizeSeo } from "@/features/editorial/seo-adapter";
export { normalizeSeo } from "@/features/editorial/seo-adapter";
import type { z } from "zod";

// Single mapping point between Django responses and the Phase 8 view models. Ordering, visibility,
// safe links and safe media are decided here so pages only render what they are given.

const httpsUrl = (value: string | null | undefined) => {
  if (!value) return null;
  try {
    return new URL(value).protocol === "https:" ? value : null;
  } catch {
    return null;
  }
};

export function normalizeAboutPage(input: unknown): AboutPage {
  const raw = aboutPageSchema.parse(input);
  return {
    seo: normalizeSeo(raw.seo),
    sections: visibleSorted(parseEach(aboutSectionSchema, raw.sections)).map((s) => ({
      id: s.id,
      type: s.type,
      eyebrow: s.eyebrow ?? null,
      title: s.title ?? null,
      subtitle: s.subtitle ?? null,
      description: s.description ?? null,
      body: normalizeBlocks(s.body, `about-${s.id}`),
      image: safeMedia(s.image),
      items: visibleSorted(parseEach(contentItemSchema, s.items)).map((i) => ({
        ...i,
        image: safeMedia(i.image),
      })),
      primaryAction: safeLink(s.primaryAction),
      secondaryAction: safeLink(s.secondaryAction),
      background: s.background,
      decoration: s.decoration,
    })),
  };
}

const labelled = (items: unknown[]): LabelledValue[] =>
  visibleSorted(parseEach(labelledValueSchema, items)).map((i) => ({
    id: i.id,
    label: i.label ?? null,
    value: i.value,
  }));
export function normalizeContactPage(input: unknown): ContactPage {
  const raw = contactPageSchema.parse(input);
  const social: NavigationItem[] = visibleSorted(parseEach(labelledValueSchema, raw.social))
    .filter((i) => i.label && httpsUrl(i.value))
    .map((i) => ({
      id: i.id,
      label: i.label ?? "",
      order: i.order,
      visible: true,
      destination: { type: "external" as const, url: i.value },
    }));
  // Fields with duplicate identifiers or a select without options cannot be submitted reliably.
  const seen = new Set<string>();
  const fields = raw.form
    ? visibleSorted(parseEach(contactFieldSchema, raw.form.fields)).filter((f) => {
        if (seen.has(f.id) || (f.type === "select" && !f.options.length)) return false;
        seen.add(f.id);
        return true;
      })
    : [];
  return {
    seo: normalizeSeo(raw.seo),
    intro: raw.intro,
    instructions: raw.instructions ?? null,
    image: safeMedia(raw.image),
    phones: labelled(raw.phones),
    emails: labelled(raw.emails),
    address: raw.address ?? null,
    workingHours: labelled(raw.workingHours),
    social,
    map: raw.map && httpsUrl(raw.map.url) ? raw.map : null,
    form:
      raw.form && fields.length
        ? {
            title: raw.form.title ?? null,
            description: raw.form.description ?? null,
            submitLabel: raw.form.submitLabel ?? null,
            fields,
          }
        : null,
  };
}
/** Success is reported only for Django's explicit `accepted` status. */
export function normalizeContactResult(input: unknown): ContactResult {
  const raw = contactResultSchema.parse(input);
  return raw.status === "accepted"
    ? { status: "accepted", message: raw.message ?? null }
    : { status: "rejected", message: raw.message ?? null, fieldErrors: raw.fieldErrors };
}

function summary(a: z.infer<typeof articleSummarySchema>): ArticleSummary {
  const avatar: MediaAsset | null = safeMedia(a.author?.avatar);
  return {
    id: a.id,
    slug: a.slug,
    title: a.title,
    summary: a.summary ?? null,
    cover: safeMedia(a.cover),
    category: a.category ?? null,
    author: a.author ? { name: a.author.name, role: a.author.role ?? null, avatar } : null,
    publishedAt: a.publishedAt ?? null,
    readingMinutes: a.readingMinutes ?? null,
    featured: a.featured,
  };
}
const summaries = (items: unknown[]) =>
  visibleSorted(parseEach(articleSummarySchema, items)).map(summary);

export function normalizeBlogConfig(input: unknown): BlogConfig {
  const raw = blogConfigSchema.parse(input);
  return {
    seo: normalizeSeo(raw.seo),
    hero: raw.hero,
    categories: visibleSorted(parseEach(blogCategorySchema, raw.categories)).map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      description: c.description ?? null,
      image: safeMedia(c.image),
    })),
    featured: summaries(raw.featured),
    sections: raw.sections,
    cta: raw.cta
      ? {
          title: raw.cta.title,
          description: raw.cta.description ?? null,
          action: safeLink(raw.cta.action),
        }
      : null,
  };
}
export function normalizeArticleList(input: unknown): ArticleList {
  const raw = articleListSchema.parse(input);
  return {
    items: summaries(raw.items),
    page: raw.page,
    pageCount: raw.pageCount,
    total: raw.total,
  };
}
export function normalizeArticle(input: unknown): ArticleDetail {
  const raw = articleDetailSchema.parse(input);
  const body = normalizeBlocks(raw.body, "sec");
  const headings = body.flatMap((b) =>
    b.type === "heading" ? [{ id: b.id, text: b.text, level: b.level }] : [],
  );
  // Django may force the table of contents on or off; otherwise it appears for longer articles.
  const showToc = raw.tableOfContents ?? headings.length >= 3;
  return {
    ...summary(raw),
    subtitle: raw.subtitle ?? null,
    updatedAt: raw.updatedAt ?? null,
    body,
    tags: raw.tags.filter(Boolean),
    toc: showToc ? headings : [],
    shareable: raw.shareable,
    related: summaries(raw.related),
    previous: raw.previous ?? null,
    next: raw.next ?? null,
    seo: normalizeSeo(raw.seo),
  };
}

export function normalizeLegalDocument(input: unknown): LegalDocument {
  const raw = legalDocumentSchema.parse(input);
  return {
    seo: normalizeSeo(raw.seo),
    title: raw.title,
    intro: raw.intro ?? null,
    version: raw.version ?? null,
    effectiveDate: raw.effectiveDate ?? null,
    updatedAt: raw.updatedAt ?? null,
    sections: visibleSorted(parseEach(legalSectionSchema, raw.sections)).map((s, i) => ({
      id: s.id,
      anchor: `part-${i + 1}`,
      title: s.title,
      body: normalizeBlocks(s.body, `part-${i + 1}-b`),
      subsections: visibleSorted(parseEach(legalSubsectionSchema, s.subsections)).map((sub, j) => ({
        id: sub.id,
        anchor: `part-${i + 1}-${j + 1}`,
        title: sub.title,
        body: normalizeBlocks(sub.body, `part-${i + 1}-${j + 1}-b`),
      })),
    })),
    contactNote: raw.contactNote ?? null,
    attachment:
      raw.attachment && (httpsUrl(raw.attachment.url) || isSameSitePath(raw.attachment.url))
        ? raw.attachment
        : null,
  };
}
const isSameSitePath = (value: string) => value.startsWith("/") && safeMediaUrl(value);
