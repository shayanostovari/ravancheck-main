import type { Paged } from "@/types/workspace";
import {
  SupportApiError,
  type SupportApi,
  type SupportTicket,
  type SupportTicketDetail,
  type SupportTicketMessage,
} from "@/types/support";

// Synthetic in-memory support preview. No real tickets, agents, patients or files.
// Agent replies below are fixed sample content and are never generated in response to users.
export const supportConfigurationPreview = {
  categories: [
    { id: "technical", title: "مشکلات فنی", description: "خطا در نمایش صفحات، ورود یا عملکرد سامانه.", order: 1 },
    { id: "assessments", title: "آزمون‌ها و تحلیل‌ها", description: "پرسش درباره ارسال آزمون، نتایج یا گزارش‌ها.", order: 2 },
    { id: "billing", title: "اشتراک و پرداخت", description: "خرید، تمدید یا وضعیت پرداخت.", order: 3 },
    { id: "account", title: "حساب کاربری", description: null, order: 4 },
    { id: "feedback", title: "پیشنهادها و انتقادات", description: "نظر شما به بهبود روانچک کمک می‌کند.", order: 5 },
    { id: "legacy", title: "دسته غیرفعال نمونه", description: null, order: 6, available: false },
  ],
  priorities: [],
  attachments: {
    accept: "image/png,image/jpeg,application/pdf",
    restrictions: ["تصویر یا PDF (نمونه نمایشی)", "حداکثر ۳ فایل، هر فایل تا ۵ مگابایت (نمونه نمایشی)"],
    maxSizeBytes: 5_000_000,
    maxFiles: 3,
  },
  capabilities: { canCreateTicket: true, canAttach: true, createRestrictionReason: null },
  summary: { total: 4, open: 1, awaitingSupport: 1, closed: 1 },
  content: {
    description: "درخواست‌های خود را ثبت کنید و پاسخ کارشناسان پشتیبانی روانچک را در همین بخش پیگیری کنید.",
    privacyNotice:
      "لطفاً اطلاعات هویتی یا بالینی غیرضروری مراجعین را در تیکت وارد نکنید. هیچ پرونده، پاسخ یا گزارشی به‌صورت خودکار پیوست نمی‌شود.",
    instructions: [
      "موضوع را کوتاه و روشن بنویسید.",
      "در صورت بروز خطا، مراحل رخ دادن آن را شرح دهید.",
    ],
    faqs: [
      { id: "sf1", question: "پاسخ تیکت را کجا ببینم؟", answer: "پاسخ‌ها در صفحه همان تیکت نمایش داده می‌شود.", order: 1 },
      { id: "sf2", question: "آیا پس از پایان اشتراک می‌توانم تیکت ثبت کنم؟", answer: "دسترسی به پشتیبانی مطابق اعلام سرویس روانچک تعیین می‌شود.", order: 2 },
    ],
    contactMethods: [],
    workingHours: null,
    resources: [
      { id: "res1", label: "اشتراک‌های روانچک", destination: { type: "route", route: "pricing" }, order: 1 },
    ],
    announcements: [],
  },
};

const iso = (days: number, hour = 10) => {
  const d = new Date(Date.UTC(2026, 11, 7, hour));
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString();
};
const you = { name: "شما", role: "user" as const, roleLabel: "روان‌شناس" };
const agent = { name: "کارشناس پشتیبانی (نمونه)", role: "support" as const, roleLabel: "پشتیبانی روانچک" };
const msg = (id: string, author: SupportTicketMessage["author"], days: number, body: string, files = 0): SupportTicketMessage => ({
  id,
  author,
  sentAt: iso(days, author.role === "user" ? 9 : 13),
  body,
  attachments: Array.from({ length: files }, (_, i) => ({
    id: `${id}-a${i}`,
    name: `نمونه-پیوست-${i + 1}.png`,
    sizeBytes: 240_000,
    url: null,
  })),
});
const caps = (open: boolean) => ({
  canReply: open,
  canAttach: open,
  canClose: false,
  canReopen: false,
  replyRestrictionReason: open ? null : "این تیکت بسته شده است و امکان ارسال پاسخ برای آن فعال نیست.",
});
let tickets: SupportTicketDetail[] = [
  {
    id: "t-preview-1", reference: "RC-PREVIEW-1004", subject: "نمایش نشدن نمودار در گزارش", categoryId: "technical", categoryTitle: "مشکلات فنی",
    status: "awaitingUser", statusLabel: null, createdAt: iso(3), updatedAt: iso(2), lastReplyAt: iso(2),
    participants: [{ name: "شما", role: "user" }, { name: agent.name, role: "support" }],
    messages: [
      msg("m1", you, 3, "سلام،\nدر صفحه گزارش یکی از آزمون‌ها، بخش نمودار خالی نمایش داده می‌شود. لطفاً راهنمایی کنید.", 1),
      msg("m2", agent, 2, "سلام، سپاس از گزارش شما.\nلطفاً مرورگر مورد استفاده و زمان تقریبی بروز مشکل را اعلام کنید."),
    ],
    capabilities: caps(true),
  },
  {
    id: "t-preview-2", reference: "RC-PREVIEW-1003", subject: "پرسش درباره تمدید اشتراک", categoryId: "billing", categoryTitle: "اشتراک و پرداخت",
    status: "awaitingSupport", statusLabel: null, createdAt: iso(5), updatedAt: iso(5), lastReplyAt: null,
    participants: [{ name: "شما", role: "user" }],
    messages: [msg("m3", you, 5, "آیا با تمدید اشتراک، سوابق گزارش‌های قبلی در دسترس می‌ماند؟")],
    capabilities: caps(true),
  },
  {
    id: "t-preview-3", reference: "RC-PREVIEW-1002", subject: "پیشنهاد افزودن دسته‌بندی جدید آزمون‌ها با عنوانی بسیار طولانی برای بررسی شکست خطوط در جدول", categoryId: "feedback", categoryTitle: "پیشنهادها و انتقادات",
    status: "open", statusLabel: null, createdAt: iso(9), updatedAt: iso(8), lastReplyAt: null,
    participants: [{ name: "شما", role: "user" }],
    messages: [msg("m4", you, 9, "پیشنهاد می‌کنم امکان مرتب‌سازی آزمون‌ها بر اساس مدت پاسخ‌گویی اضافه شود.")],
    capabilities: caps(true),
  },
  {
    id: "t-preview-4", reference: "RC-PREVIEW-1001", subject: "تغییر نام نمایشی حساب", categoryId: "account", categoryTitle: "حساب کاربری",
    status: "closed", statusLabel: null, createdAt: iso(20), updatedAt: iso(18), lastReplyAt: iso(18),
    participants: [{ name: "شما", role: "user" }, { name: agent.name, role: "support" }],
    messages: [
      msg("m5", you, 20, "نام نمایشی حساب من به‌اشتباه ثبت شده است."),
      msg("m6", agent, 18, "نام نمایشی از بخش «اطلاعات حساب کاربری» قابل ویرایش است. این تیکت بسته شد."),
    ],
    capabilities: caps(false),
  },
];
const summary = (t: SupportTicketDetail): SupportTicket => {
  const { participants: _p, messages: _m, capabilities: _c, ...rest } = t;
  return rest;
};
const wait = async (onProgress?: (f: number) => void) => {
  for (const f of [0.35, 0.75, 1]) {
    await new Promise((r) => setTimeout(r, 160));
    onProgress?.(f);
  }
};
let counter = 1005;
export const previewSupportApi: SupportApi = {
  async getConfiguration() {
    await wait();
    return supportConfigurationPreview;
  },
  async listTickets(q): Promise<Paged<SupportTicket>> {
    await wait();
    const needle = q.search.trim().toLowerCase();
    const items = tickets
      .filter((t) => (q.status === "all" || t.status === q.status) && (!q.category || t.categoryId === q.category))
      .filter((t) => !needle || `${t.subject} ${t.reference}`.toLowerCase().includes(needle))
      .filter((t) => (!q.from || t.createdAt.slice(0, 10) >= q.from) && (!q.to || t.createdAt.slice(0, 10) <= q.to))
      .sort((a, b) =>
        q.sort === "oldest" ? a.createdAt.localeCompare(b.createdAt) : q.sort === "updated" ? b.updatedAt.localeCompare(a.updatedAt) : b.createdAt.localeCompare(a.createdAt),
      )
      .map(summary);
    const pageSize = 10;
    return { items: items.slice((q.page - 1) * pageSize, q.page * pageSize), total: items.length, page: q.page, pageSize };
  },
  async getTicket(id) {
    await wait();
    const t = tickets.find((x) => x.id === id);
    if (!t) throw new SupportApiError("notFound", "این تیکت پیدا نشد یا اجازه مشاهده آن را ندارید.");
    return t;
  },
  async createTicket(request, onProgress) {
    await wait(onProgress);
    const category = supportConfigurationPreview.categories.find((c) => c.id === request.categoryId && c.available !== false);
    if (!category) throw new SupportApiError("validation", "دسته‌بندی انتخاب‌شده معتبر نیست.", { categoryId: "دسته‌بندی دیگری انتخاب کنید." });
    const now = new Date().toISOString();
    const t: SupportTicketDetail = {
      id: `t-preview-${counter}`, reference: `RC-PREVIEW-${counter++}`, subject: request.subject, categoryId: category.id, categoryTitle: category.title,
      status: "awaitingSupport", statusLabel: null, createdAt: now, updatedAt: now, lastReplyAt: null,
      participants: [{ name: "شما", role: "user" }],
      messages: [{ id: `m-${counter}`, author: you, sentAt: now, body: request.body, attachments: request.attachments.map((f, i) => ({ id: `n${i}`, name: f.name, sizeBytes: f.size, url: null })) }],
      capabilities: caps(true),
    };
    tickets = [t, ...tickets];
    return summary(t);
  },
  async reply(id, request, onProgress) {
    await wait(onProgress);
    const t = tickets.find((x) => x.id === id);
    if (!t) throw new SupportApiError("notFound", "این تیکت پیدا نشد.");
    if (!t.capabilities.canReply) throw new SupportApiError("denied", "امکان پاسخ به این تیکت فعال نیست.");
    const now = new Date().toISOString();
    t.messages = [...t.messages, { id: `r-${Date.now()}`, author: you, sentAt: now, body: request.body, attachments: request.attachments.map((f, i) => ({ id: `ra${i}`, name: f.name, sizeBytes: f.size, url: null })) }];
    t.status = "awaitingSupport";
    t.updatedAt = now;
    return t;
  },
};
