import { z } from "zod";
import {
  faqItemSchema,
  homepageSectionSchema,
  mediaAssetSchema,
  pageIntroSchema,
  siteSettingsSchema,
  type Announcement,
  type FAQItem,
  type MediaAsset,
  type NavigationItem,
  type PageIntro,
  type ContentItem,
  type ContentLink,
} from "@/types/content";
import type { PlanPresentation } from "@/types/plan";
import { seoSchema, type SeoMeta } from "@/types/editorial";

// Wire shape of the owner-configured public content response (provisional).
const order = z.number().default(0);
const visible = z.boolean().default(true);
export const assessmentSchema = z.object({
  id: z.string(),
  code: z.string(),
  title: z.string(),
  categoryId: z.string(),
  description: z.string(),
  details: z.string(),
  questionCount: z.number().nullable(),
  durationMinutes: z.number().nullable(),
  image: mediaAssetSchema.nullish(),
  targetPopulation: z.string().nullish(),
  instructions: z.string().nullish(),
  featured: z.boolean().default(false),
  available: z.boolean().default(true),
  order,
  visible,
  seo: seoSchema,
});
export const categorySchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullish(),
  image: mediaAssetSchema.nullish(),
  icon: z.string().nullish(),
  order,
  visible,
});
const moneySchema = z.object({ amount: z.number(), currency: z.enum(["IRT", "IRR"]) });
export const publicPlanSchema = z.object({
  id: z.string(),
  name: z.string(),
  planType: z.enum(["individual", "clinic"]),
  durationLabel: z.string(),
  price: moneySchema.nullable(),
  originalPrice: moneySchema.nullish(),
  promotionalLabel: z.string().nullish(),
  description: z.string(),
  features: z.array(z.string()),
  available: z.boolean(),
  recommended: z.boolean().default(false),
  discountEligible: z.boolean().default(false),
  order,
  visible,
});
const comparisonSchema = z.object({
  eyebrow: z.string().nullish(),
  title: z.string(),
  columns: z.array(z.object({ id: z.string(), label: z.string() })),
  rows: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      values: z.record(z.string(), z.union([z.string(), z.boolean(), z.null()])),
      order,
      visible,
    }),
  ),
});
export const publicContentSchema = z.object({
  site: siteSettingsSchema,
  homepage: z.object({ sections: z.array(z.unknown()), seo: seoSchema.default({}) }),
  pages: z.object({
    assessments: pageIntroSchema.extend({ seo: seoSchema.default({}) }),
    pricing: pageIntroSchema.extend({
      seo: seoSchema.default({}),
      note: z.string().nullish(),
      comparison: comparisonSchema.nullish(),
      faqEyebrow: z.string().nullish(),
      faqTitle: z.string().nullish(),
      faqs: z.array(z.unknown()).default([]),
    }),
    login: pageIntroSchema.extend({ audienceNote: z.string().nullish() }),
  }),
  categories: z.array(categorySchema),
  assessments: z.array(z.unknown()),
  plans: z.array(z.unknown()),
});
export type PublicContentInput = z.input<typeof publicContentSchema>;
export type Assessment = z.infer<typeof assessmentSchema> & { seo: SeoMeta };
export type AssessmentCategory = z.infer<typeof categorySchema>;
export type PublicPlanInput = z.infer<typeof publicPlanSchema>;

export interface ResolvedSection {
  id: string;
  type: string;
  eyebrow: string | null;
  title: string | null;
  subtitle: string | null;
  description: string | null;
  image: MediaAsset | null;
  primaryAction: ContentLink | null;
  secondaryAction: ContentLink | null;
  items: ContentItem[];
  limit: number | null;
}
export interface ComparisonTable {
  eyebrow: string | null;
  title: string;
  columns: { id: string; label: string }[];
  rows: { id: string; label: string; values: Record<string, string | boolean | null> }[];
}
// Normalized view model consumed by public pages.
export interface PublicContent {
  site: {
    siteName: string;
    brandNameFa: string;
    brandNameEn: string | null;
    tagline: string | null;
    footerTagline: string | null;
    footerNote: string | null;
    logo: MediaAsset | null;
    favicon: MediaAsset | null;
    contact: { emails: string[]; phones: string[]; supportPhone: string | null; businessHours: { day: string; opens: string | null; closes: string | null; closed: boolean; order: number }[]; address: string | null };
    social: NavigationItem[];
    headerNavigation: NavigationItem[];
    footerNavigation: NavigationItem[];
    copyright: string | null;
    announcements: Announcement[];
  };
  homepage: { sections: ResolvedSection[]; seo: SeoMeta };
  pages: {
    assessments: PageIntro & { seo: SeoMeta };
    pricing: PageIntro & { seo: SeoMeta } & {
      note: string | null;
      comparison: ComparisonTable | null;
      faqEyebrow: string | null;
      faqTitle: string | null;
      faqs: FAQItem[];
    };
    login: PageIntro & { audienceNote: string | null };
  };
  categories: AssessmentCategory[];
  assessments: Assessment[];
  plans: PlanPresentation[];
}
