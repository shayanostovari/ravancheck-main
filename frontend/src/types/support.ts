import type { Announcement, FAQItem, NavigationItem } from "@/types/content";
import type { MediaUploadConfiguration } from "@/types/account";
import type { Paged } from "@/types/workspace";

// Phase 5 provisional support DTOs. Django owns ticket IDs, timestamps, statuses, transitions,
// ownership, attachments and every count.
export type SupportTicketStatus = "open" | "awaitingSupport" | "awaitingUser" | "closed";
export interface SupportCategory {
  id: string;
  title: string;
  description: string | null;
  order: number;
  visible: boolean;
  available: boolean;
}
export interface SupportPriority {
  id: string;
  label: string;
  order: number;
  visible: boolean;
}
export interface SupportAttachment {
  id: string;
  name: string;
  sizeBytes: number | null;
  /** Short-lived authorized URL supplied by Django; never public. */
  url: string | null;
}
export interface SupportTicketMessage {
  id: string;
  author: { name: string; role: "user" | "support"; roleLabel: string | null };
  sentAt: string;
  body: string;
  attachments: SupportAttachment[];
}
export interface SupportTicketCapabilities {
  canReply: boolean;
  canAttach: boolean;
  canClose: boolean;
  canReopen: boolean;
  replyRestrictionReason: string | null;
}
export interface SupportTicket {
  id: string;
  reference: string;
  subject: string;
  categoryId: string;
  categoryTitle: string;
  status: SupportTicketStatus;
  statusLabel: string | null;
  createdAt: string;
  updatedAt: string;
  lastReplyAt: string | null;
}
export interface SupportTicketDetail extends SupportTicket {
  participants: { name: string; role: "user" | "support" }[];
  messages: SupportTicketMessage[];
  capabilities: SupportTicketCapabilities;
}
export interface SupportCapabilities {
  canCreateTicket: boolean;
  canAttach: boolean;
  createRestrictionReason: string | null;
}
export interface SupportSummary {
  total: number | null;
  open: number | null;
  awaitingSupport: number | null;
  closed: number | null;
}
/** Django-managed editable support content. Raw collections are normalized by the adapter. */
export interface SupportContent {
  description: string | null;
  privacyNotice: string | null;
  instructions: string[];
  faqs: FAQItem[];
  contactMethods: NavigationItem[];
  workingHours: string | null;
  resources: NavigationItem[];
  announcements: Announcement[];
}
export interface SupportConfiguration {
  categories: SupportCategory[];
  priorities: SupportPriority[];
  attachments: MediaUploadConfiguration & { maxFiles: number | null };
  capabilities: SupportCapabilities;
  summary: SupportSummary;
  content: SupportContent;
}
export interface SupportTicketQuery {
  search: string;
  status: SupportTicketStatus | "all";
  category: string;
  from: string;
  to: string;
  sort: "recent" | "oldest" | "updated";
  page: number;
}
export interface NewTicketRequest {
  subject: string;
  categoryId: string;
  priorityId: string | null;
  body: string;
  attachments: File[];
}
export interface ReplyRequest {
  body: string;
  attachments: File[];
}
export type SupportErrorKind = "unavailable" | "denied" | "validation" | "notFound";
export class SupportApiError extends Error {
  readonly kind: SupportErrorKind;
  readonly fieldErrors: Record<string, string>;
  constructor(kind: SupportErrorKind, message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.kind = kind;
    this.fieldErrors = fieldErrors;
  }
}
export interface SupportApi {
  /** Raw configuration is passed through normalizeSupportConfiguration. */
  getConfiguration(): Promise<unknown>;
  listTickets(query: SupportTicketQuery): Promise<Paged<SupportTicket>>;
  getTicket(id: string): Promise<SupportTicketDetail>;
  createTicket(request: NewTicketRequest, onProgress?: (f: number) => void): Promise<SupportTicket>;
  reply(id: string, request: ReplyRequest, onProgress?: (f: number) => void): Promise<SupportTicketDetail>;
}
