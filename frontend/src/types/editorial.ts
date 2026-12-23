import { z } from "zod";
import {
  contentLinkSchema,
  mediaAssetSchema,
  pageIntroSchema,
  type ContentItem,
  type ContentLink,
  type MediaAsset,
  type NavigationItem,
  type PageIntro,
  type RichTextBlock,
} from "@/types/content";

// Phase 8 presentation models for the editorial public pages (provisional, not Django models).
// Raw responses are validated here and mapped only in src/features/editorial/adapter.ts.
const order = z.number().default(0);
const visible = z.boolean().default(true);
const text = z.string().nullish();
const blocks = z.array(z.unknown()).default([]);

export const seoSchema = z
  .object({
    title: text,
    description: text,
    canonicalUrl: text,
    ogTitle: text,
    ogDescription: text,
    ogImage: mediaAssetSchema.nullish(),
    robots: text,
  })
  .default({});
export interface SeoMeta {
  title: string | null;
  description: string | null;
  canonicalUrl: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  ogImage: MediaAsset | null;
  robots: string | null;
}

// ---- About ----
export const aboutSectionSchema = z.object({
  id: z.string(),
  type: z.string(),
  order,
  visible,
  eyebrow: text,
  title: text,
  subtitle: text,
  description: text,
  body: blocks,
  image: mediaAssetSchema.nullish(),
  items: z.array(z.unknown()).default([]),
  primaryAction: contentLinkSchema.nullish(),
  secondaryAction: contentLinkSchema.nullish(),
  background: z.enum(["plain", "tint", "card"]).default("plain"),
  decoration: z.enum(["none", "arc"]).default("none"),
});
export const aboutPageSchema = z.object({ seo: seoSchema, sections: z.array(z.unknown()) });
export interface AboutSection {
  id: string;
  type: string;
  eyebrow: string | null;
  title: string | null;
  subtitle: string | null;
  description: string | null;
  body: RichTextBlock[];
  image: MediaAsset | null;
  items: ContentItem[];
  primaryAction: ContentLink | null;
  secondaryAction: ContentLink | null;
  background: "plain" | "tint" | "card";
  decoration: "none" | "arc";
}
export interface AboutPage {
  seo: SeoMeta;
  sections: AboutSection[];
}

// ---- Contact ----
const labelled = z.object({
  id: z.string(),
  label: text,
  value: z.string().min(1),
  order,
  visible,
});
export const contactFieldSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["text", "phone", "email", "textarea", "select"]),
  label: z.string().min(1),
  placeholder: text,
  helpText: text,
  required: z.boolean().default(false),
  maxLength: z.number().int().positive().nullish(),
  options: z.array(z.object({ value: z.string(), label: z.string() })).default([]),
  order,
  visible,
});
export type ContactField = z.infer<typeof contactFieldSchema>;
export const contactPageSchema = z.object({
  seo: seoSchema,
  intro: pageIntroSchema,
  instructions: text,
  image: mediaAssetSchema.nullish(),
  phones: z.array(z.unknown()).default([]),
  emails: z.array(z.unknown()).default([]),
  address: text,
  workingHours: z.array(z.unknown()).default([]),
  social: z.array(z.unknown()).default([]),
  map: z.object({ label: z.string().min(1), url: z.string() }).nullish(),
  form: z
    .object({
      title: text,
      description: text,
      submitLabel: text,
      fields: z.array(z.unknown()),
    })
    .nullish(),
});
export const labelledValueSchema = labelled;
export type LabelledValue = { id: string; label: string | null; value: string };
export interface ContactPage {
  seo: SeoMeta;
  intro: PageIntro;
  instructions: string | null;
  image: MediaAsset | null;
  phones: LabelledValue[];
  emails: LabelledValue[];
  address: string | null;
  workingHours: LabelledValue[];
  social: NavigationItem[];
  map: { label: string; url: string } | null;
  /** null when Django supplies no usable form: contact details still render. */
  form: {
    title: string | null;
    description: string | null;
    submitLabel: string | null;
    fields: ContactField[];
  } | null;
}
export interface ContactSubmission {
  /** Field identifier → entered text. Django validates, stores and notifies. */
  values: Record<string, string>;
}
export const contactResultSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("accepted"), message: text }),
  z.object({
    status: z.literal("rejected"),
    message: text,
    fieldErrors: z.record(z.string(), z.string()).default({}),
  }),
]);
export type ContactResult =
  | { status: "accepted"; message: string | null }
  | { status: "rejected"; message: string | null; fieldErrors: Record<string, string> };

// ---- Blog ----
export const blogCategorySchema = z.object({
  id: z.string(),
  slug: z.string().min(1),
  name: z.string().min(1),
  description: text,
  image: mediaAssetSchema.nullish(),
  order,
  visible,
});
export interface BlogCategory {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  image: MediaAsset | null;
}
const authorSchema = z.object({
  name: z.string().min(1),
  role: text,
  avatar: mediaAssetSchema.nullish(),
});
export const articleSummarySchema = z.object({
  id: z.string(),
  slug: z.string().min(1),
  title: z.string().min(1),
  summary: text,
  cover: mediaAssetSchema.nullish(),
  category: z.object({ slug: z.string(), name: z.string() }).nullish(),
  author: authorSchema.nullish(),
  publishedAt: text,
  readingMinutes: z.number().positive().nullish(),
  featured: z.boolean().default(false),
  order,
  visible,
});
export interface ArticleSummary {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  cover: MediaAsset | null;
  category: { slug: string; name: string } | null;
  author: { name: string; role: string | null; avatar: MediaAsset | null } | null;
  publishedAt: string | null;
  readingMinutes: number | null;
  featured: boolean;
}
export const blogConfigSchema = z.object({
  seo: seoSchema,
  hero: pageIntroSchema,
  categories: z.array(z.unknown()).default([]),
  featured: z.array(z.unknown()).default([]),
  sections: z
    .object({
      featured: z.boolean().default(true),
      search: z.boolean().default(true),
      categories: z.boolean().default(true),
      cta: z.boolean().default(true),
    })
    .default({ featured: true, search: true, categories: true, cta: true }),
  cta: z
    .object({ title: z.string().min(1), description: text, action: contentLinkSchema.nullish() })
    .nullish(),
});
export interface BlogConfig {
  seo: SeoMeta;
  hero: PageIntro;
  categories: BlogCategory[];
  featured: ArticleSummary[];
  sections: { featured: boolean; search: boolean; categories: boolean; cta: boolean };
  cta: { title: string; description: string | null; action: ContentLink | null } | null;
}
/** Filtering and paging are done by Django; the page size is its decision. */
export interface BlogQuery {
  search: string;
  category: string;
  featured: boolean;
  page: number;
}
export const articleListSchema = z.object({
  items: z.array(z.unknown()),
  page: z.number().int().positive(),
  pageCount: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
});
export interface ArticleList {
  items: ArticleSummary[];
  page: number;
  pageCount: number;
  total: number;
}
const neighbour = z.object({ slug: z.string().min(1), title: z.string().min(1) }).nullish();
export const articleDetailSchema = articleSummarySchema.extend({
  subtitle: text,
  updatedAt: text,
  body: blocks,
  tags: z.array(z.string()).default([]),
  tableOfContents: z.boolean().nullish(),
  shareable: z.boolean().default(true),
  related: z.array(z.unknown()).default([]),
  previous: neighbour,
  next: neighbour,
  seo: seoSchema,
});
export interface ArticleDetail extends ArticleSummary {
  subtitle: string | null;
  updatedAt: string | null;
  body: RichTextBlock[];
  tags: string[];
  toc: { id: string; text: string; level: 2 | 3 }[];
  shareable: boolean;
  related: ArticleSummary[];
  previous: { slug: string; title: string } | null;
  next: { slug: string; title: string } | null;
  seo: SeoMeta;
}

// ---- Legal documents ----
export type LegalKind = "terms" | "privacy";
const legalPart = z.object({
  id: z.string(),
  title: z.string().min(1),
  body: blocks,
  order,
  visible,
});
export const legalSubsectionSchema = legalPart;
export const legalSectionSchema = legalPart.extend({
  subsections: z.array(z.unknown()).default([]),
});
export const legalDocumentSchema = z.object({
  seo: seoSchema,
  title: z.string().min(1),
  intro: text,
  version: text,
  effectiveDate: text,
  updatedAt: text,
  sections: z.array(z.unknown()),
  contactNote: text,
  attachment: z.object({ label: z.string().min(1), url: z.string() }).nullish(),
});
export interface LegalSection {
  id: string;
  anchor: string;
  title: string;
  body: RichTextBlock[];
  subsections: { id: string; anchor: string; title: string; body: RichTextBlock[] }[];
}
export interface LegalDocument {
  seo: SeoMeta;
  title: string;
  intro: string | null;
  version: string | null;
  effectiveDate: string | null;
  updatedAt: string | null;
  sections: LegalSection[];
  contactNote: string | null;
  attachment: { label: string; url: string } | null;
}

// ---- Service boundary ----
export type EditorialErrorKind = "unavailable" | "notFound" | "network" | "server";
export class EditorialApiError extends Error {
  readonly kind: EditorialErrorKind;
  constructor(kind: EditorialErrorKind, message: string) {
    super(message);
    this.kind = kind;
  }
}
/** Raw responses; every one is validated and mapped by the editorial adapter before rendering. */
export interface EditorialApi {
  getAboutPage(): Promise<unknown>;
  getContactPage(): Promise<unknown>;
  submitContact(request: ContactSubmission): Promise<unknown>;
  getBlog(): Promise<unknown>;
  listArticles(query: BlogQuery): Promise<unknown>;
  getArticle(slug: string): Promise<unknown>;
  getLegalDocument(kind: LegalKind): Promise<unknown>;
}
