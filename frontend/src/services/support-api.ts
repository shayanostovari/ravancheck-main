import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { dashboardConfig } from "@/config/dashboard";
import { djangoRequest, DjangoHttpError } from "@/lib/django-api";
import { normalizeSupportConfiguration } from "@/features/support/adapter";
import { SupportApiError, type SupportApi, type SupportTicketQuery } from "@/types/support";

const notConnected = () =>
  Promise.reject(
    new SupportApiError(
      "unavailable",
      "سرویس پشتیبانی هنوز متصل نشده است. تیکت‌ها پس از اتصال سرویس روانچک نمایش داده می‌شوند.",
    ),
  );
// Production fails closed. Preview fixtures are never imported on this path.
export const unconnectedSupportApi: SupportApi = {
  getConfiguration: notConnected,
  listTickets: notConnected,
  getTicket: notConnected,
  createTicket: notConnected,
  reply: notConnected,
};
const attachment = z.object({ id: z.string(), name: z.string(), sizeBytes: z.number().nullable(), url: z.string().nullable() });
const ticket = z.object({ id: z.string(), reference: z.string(), subject: z.string(), categoryId: z.string(), categoryTitle: z.string(),
  status: z.enum(["open", "awaitingSupport", "awaitingUser", "closed"]), statusLabel: z.string().nullable(),
  createdAt: z.string(), updatedAt: z.string(), lastReplyAt: z.string().nullable() });
const detail = ticket.extend({
  participants: z.array(z.object({ name: z.string(), role: z.enum(["user", "support"]) })),
  messages: z.array(z.object({ id: z.string(), author: z.object({ name: z.string(), role: z.enum(["user", "support"]), roleLabel: z.string().nullable() }),
    sentAt: z.string(), body: z.string(), attachments: z.array(attachment) })),
  capabilities: z.object({ canReply: z.boolean(), canAttach: z.boolean(), canClose: z.boolean(), canReopen: z.boolean(), replyRestrictionReason: z.string().nullable() }),
});
const page = z.object({ items: z.array(ticket), total: z.number(), page: z.number(), pageSize: z.number() });
async function supportRequest<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
  try { return schema.parse(await djangoRequest(path, init)); }
  catch (error) {
    const kind = error instanceof DjangoHttpError && error.status === 403 ? "denied"
      : error instanceof DjangoHttpError && error.status === 404 ? "notFound"
      : error instanceof DjangoHttpError && error.status === 400 ? "validation" : "unavailable";
    throw new SupportApiError(kind, kind === "denied" ? "دسترسی به این درخواست مجاز نیست." : "سرویس پشتیبانی در دسترس نیست.");
  }
}
export const djangoSupportApi: SupportApi = {
  getConfiguration: () => djangoRequest("/api/v1/support/configuration/"),
  listTickets: (query) => {
    const params = new URLSearchParams({ page: String(query.page), status: query.status, sort: query.sort });
    for (const [key, value] of [["search", query.search], ["category", query.category], ["from", query.from], ["to", query.to]] as const) if (value) params.set(key, value);
    return supportRequest("/api/v1/support/tickets/?" + params, page);
  },
  getTicket: (id) => supportRequest("/api/v1/support/tickets/" + encodeURIComponent(id) + "/", detail),
  createTicket: async (request, onProgress) => {
    const form = new FormData();
    form.set("subject", request.subject); form.set("categoryId", request.categoryId); form.set("body", request.body);
    for (const file of request.attachments) form.append("attachments", file);
    onProgress?.(0);
    const result = await supportRequest("/api/v1/support/tickets/create/", ticket, { method: "POST", body: form });
    onProgress?.(100);
    return result;
  },
  reply: async (id, request, onProgress) => {
    const form = new FormData();
    form.set("body", request.body);
    for (const file of request.attachments) form.append("attachments", file);
    onProgress?.(0);
    const result = await supportRequest("/api/v1/support/tickets/" + encodeURIComponent(id) + "/messages/", detail, { method: "POST", body: form });
    onProgress?.(100);
    return result;
  },
};
export async function supportApi(preview = dashboardConfig.preview): Promise<SupportApi> {
  if (!import.meta.env.DEV || !preview) return djangoSupportApi;
  const { previewSupportApi } = await import("@/mocks/support");
  return previewSupportApi;
}
const base = { retry: false, gcTime: 5 * 60_000 } as const;
/** Query options bound to one support provider and cache prefix (one per authenticated role scope). */
export function createSupportQueries(root: readonly string[], api: () => Promise<SupportApi>) {
  return {
    root,
    configuration: () =>
      queryOptions({
        ...base,
        queryKey: [...root, "configuration"],
        queryFn: async () => normalizeSupportConfiguration(await (await api()).getConfiguration()),
      }),
    tickets: (query: SupportTicketQuery) =>
      queryOptions({
        ...base,
        queryKey: [...root, "tickets", query],
        queryFn: async () => (await api()).listTickets(query),
        placeholderData: keepPreviousData,
      }),
    ticket: (id: string) =>
      queryOptions({
        ...base,
        queryKey: [...root, "ticket", id],
        queryFn: async () => (await api()).getTicket(id),
      }),
  };
}
export type SupportQueries = ReturnType<typeof createSupportQueries>;
export const supportQueries = createSupportQueries(["support"], () => supportApi());
