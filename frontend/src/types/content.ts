import { z } from "zod";

// Provisional CMS presentation models (not final Django models). Every editable collection
// carries `order` and `visible`; adapters drop hidden or unsafe items and sort the rest.
const order = z.number().default(0);
const visible = z.boolean().default(true);
const text = z.string().nullish();

export const mediaAssetSchema = z.object({
  url: z.string().min(1),
  alt: z.string().default(""),
  width: z.number().positive().nullish(),
  height: z.number().positive().nullish(),
});
export type MediaAsset = z.infer<typeof mediaAssetSchema>;

// Destinations: an approved public route key or an https/mailto/tel URL. Never javascript:/data:.
export const destinationSchema = z.union([
  z.object({ type: z.literal("route"), route: z.string() }),
  z.object({ type: z.literal("external"), url: z.string() }),
]);
export type Destination = z.infer<typeof destinationSchema>;
export const contentLinkSchema = z.object({
  label: z.string().min(1),
  destination: destinationSchema,
});
export type ContentLink = z.infer<typeof contentLinkSchema>;

export const navigationItemSchema = z.object({
  id: z.string(),
  label: z.string().min(1),
  destination: destinationSchema,
  icon: text,
  parentId: z.string().nullish(),
  order,
  visible,
});
export type NavigationItem = z.infer<typeof navigationItemSchema>;

export const announcementSchema = z.object({
  id: z.string(),
  title: text,
  text: z.string().min(1),
  tone: z.enum(["info", "notice"]).default("info"),
  link: contentLinkSchema.nullish(),
  order,
  visible,
});
export type Announcement = z.infer<typeof announcementSchema>;

export const siteSettingsSchema = z.object({
  siteName: z.string(),
  brandNameFa: z.string(),
  brandNameEn: text,
  tagline: text,
  footerTagline: text,
  footerNote: text,
  logo: mediaAssetSchema.nullish(),
  favicon: mediaAssetSchema.nullish(),
  contact: z
    .object({
      emails: z.array(z.string()).default([]),
      phones: z.array(z.string()).default([]),
      supportPhone: text,
      businessHours: z.array(z.object({ day: z.string(), opens: text, closes: text, closed: z.boolean().default(false), order })).default([]),
      address: text,
    })
    .default({ emails: [], phones: [], businessHours: [] }),
  social: z
    .array(
      z.object({ id: z.string(), label: z.string(), url: z.string(), icon: text, order, visible }),
    )
    .default([]),
  headerNavigation: z.array(z.unknown()).default([]),
  footerNavigation: z.array(z.unknown()).default([]),
  copyright: text,
  announcements: z.array(z.unknown()).default([]),
  seo: z
    .object({ titleSuffix: text, defaultDescription: text, shareImage: mediaAssetSchema.nullish() })
    .default({}),
});

export const contentItemSchema = z.object({
  id: z.string(),
  title: text,
  text,
  label: text,
  icon: text,
  image: mediaAssetSchema.nullish(),
  order,
  visible,
});
export type ContentItem = z.infer<typeof contentItemSchema>;

// Homepage sections arrive as loosely typed records; `type` selects a registered renderer.
export const homepageSectionSchema = z.object({
  id: z.string(),
  type: z.string(),
  order,
  visible,
  eyebrow: text,
  title: text,
  subtitle: text,
  description: text,
  image: mediaAssetSchema.nullish(),
  primaryAction: contentLinkSchema.nullish(),
  secondaryAction: contentLinkSchema.nullish(),
  items: z.array(z.unknown()).default([]),
  limit: z.number().int().positive().nullish(),
});
export type HomepageSectionInput = z.infer<typeof homepageSectionSchema>;

export const faqItemSchema = z.object({
  id: z.string(),
  question: z.string().min(1),
  answer: z.string().min(1),
  group: text,
  order,
  visible,
});
export type FAQItem = z.infer<typeof faqItemSchema>;

export const pageIntroSchema = z.object({ eyebrow: text, title: z.string(), description: text });
export type PageIntro = z.infer<typeof pageIntroSchema>;

// Structured rich content: typed blocks of plain text only, never HTML. Unknown block types are
// dropped by the adapter; links and media are checked there before anything renders.
const inlineSegmentSchema = z.object({
  text: z.string(),
  strong: z.boolean().default(false),
  url: z.string().nullish(),
});
export const richTextBlockSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("heading"),
    text: z.string().min(1),
    level: z.union([z.literal(2), z.literal(3)]).default(2),
  }),
  z.object({
    type: z.literal("paragraph"),
    text: z.string().default(""),
    segments: z.array(inlineSegmentSchema).default([]),
  }),
  z.object({ type: z.literal("quote"), text: z.string().min(1), cite: text }),
  z.object({
    type: z.literal("list"),
    ordered: z.boolean().default(false),
    items: z.array(z.string()),
  }),
  z.object({ type: z.literal("image"), media: mediaAssetSchema.nullish(), caption: text }),
  z.object({
    type: z.literal("table"),
    caption: text,
    headers: z.array(z.string()).default([]),
    rows: z.array(z.array(z.string())),
  }),
  z.object({
    type: z.literal("callout"),
    tone: z.enum(["info", "note", "warning"]).default("info"),
    title: text,
    text: z.string().min(1),
  }),
  // Video: an approved provider key plus an identifier; the frontend builds the embed address.
  z.object({
    type: z.literal("video"),
    provider: z.enum(["aparat"]),
    videoId: z.string().regex(/^[A-Za-z0-9]{3,32}$/),
    title: text,
  }),
]);
export type RichTextBlockInput = z.infer<typeof richTextBlockSchema>;
export type InlineSegment = { text: string; strong: boolean; url: string | null };
/** Normalized block: headings carry a unique anchor id, unsafe links and media are removed. */
export type RichTextBlock =
  | { type: "heading"; text: string; level: 2 | 3; id: string }
  | { type: "paragraph"; segments: InlineSegment[] }
  | { type: "quote"; text: string; cite: string | null }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "image"; media: MediaAsset | null; caption: string | null }
  | { type: "table"; caption: string | null; headers: string[]; rows: string[][] }
  | { type: "callout"; tone: "info" | "note" | "warning"; title: string | null; text: string }
  | { type: "video"; provider: "aparat"; videoId: string; title: string | null };

export const dashboardContentSchema = z.object({
  welcomeText: text,
  helpText: text,
  announcements: z.array(z.unknown()).default([]),
});
