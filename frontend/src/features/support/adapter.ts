import { z } from "zod";
import {
  announcementSchema,
  faqItemSchema,
  navigationItemSchema,
} from "@/types/content";
import { parseEach, resolveDestination, visibleSorted } from "@/features/content/adapter";
import type { SupportConfiguration } from "@/types/support";

const order = z.number().default(0);
const visible = z.boolean().default(true);
const nullableText = z.string().nullish().transform((v) => v ?? null);
const categorySchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  description: nullableText,
  order,
  visible,
  available: z.boolean().default(true),
});
const prioritySchema = z.object({ id: z.string(), label: z.string().min(1), order, visible });
const count = z.number().nullish().transform((v) => v ?? null);
const rawSchema = z.object({
  categories: z.array(z.unknown()).default([]),
  priorities: z.array(z.unknown()).default([]),
  attachments: z
    .object({
      accept: nullableText,
      restrictions: z.array(z.string()).default([]),
      maxSizeBytes: count,
      maxFiles: count,
    })
    .prefault({}),
  capabilities: z.object({
    canCreateTicket: z.boolean(),
    canAttach: z.boolean(),
    createRestrictionReason: nullableText,
  }),
  summary: z
    .object({ total: count, open: count, awaitingSupport: count, closed: count })
    .prefault({}),
  content: z
    .object({
      description: nullableText,
      privacyNotice: nullableText,
      instructions: z.array(z.string()).default([]),
      faqs: z.array(z.unknown()).default([]),
      contactMethods: z.array(z.unknown()).default([]),
      workingHours: nullableText,
      resources: z.array(z.unknown()).default([]),
      announcements: z.array(z.unknown()).default([]),
    })
    .prefault({}),
});
const links = (items: unknown[]) =>
  visibleSorted(parseEach(navigationItemSchema, items)).filter((i) =>
    resolveDestination(i.destination),
  );

/** Single mapping point for Django support configuration and editable support content. */
export function normalizeSupportConfiguration(input: unknown): SupportConfiguration {
  const raw = rawSchema.parse(input);
  return {
    categories: visibleSorted(parseEach(categorySchema, raw.categories)),
    priorities: visibleSorted(parseEach(prioritySchema, raw.priorities)),
    attachments: raw.attachments,
    capabilities: raw.capabilities,
    summary: raw.summary,
    content: {
      description: raw.content.description,
      privacyNotice: raw.content.privacyNotice,
      instructions: raw.content.instructions.filter((s) => s.trim()),
      faqs: visibleSorted(parseEach(faqItemSchema, raw.content.faqs)),
      contactMethods: links(raw.content.contactMethods),
      workingHours: raw.content.workingHours,
      resources: links(raw.content.resources),
      announcements: visibleSorted(parseEach(announcementSchema, raw.content.announcements)),
    },
  };
}
/** Only selectable categories: visible and available. */
export const selectableCategories = (config: SupportConfiguration) =>
  config.categories.filter((c) => c.available);
/** Attachment links are shown only for https or same-site relative URLs. */
export function safeAttachmentUrl(url: string | null): string | null {
  if (!url) return null;
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  try {
    return new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}
