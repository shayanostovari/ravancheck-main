import { AccountApiError, type AccountApi, type AccountProfile } from "@/types/account";
import {
  SupportApiError,
  type SupportApi,
  type SupportTicket,
  type SupportTicketDetail,
} from "@/types/support";
import { supportConfigurationPreview } from "./support";

// Synthetic clinic-manager account and the manager's own tickets, kept in memory only.
// Separate from the psychologist preview: no psychologist ticket or setting is reachable here.
let profile: AccountProfile = {
  firstName: "مهرداد",
  lastName: "صالحی",
  mobile: "09120000001",
  licenseNumber: null,
  // A manager is not a psychologist; Django decides whether a licence number applies.
  licenseField: "hidden",
  photo: null,
  capabilities: { canEditProfile: true, canChangePhoto: true, canRemovePhoto: true },
  guidance: "تغییر شماره موبایل فقط از طریق فرایند تأیید امن سرویس روانچک ممکن خواهد بود.",
};
let passwordConfigured = false;
const pause = async (onProgress?: (f: number) => void) => {
  for (const f of [0.4, 1]) {
    await new Promise((r) => setTimeout(r, 160));
    onProgress?.(f);
  }
};
const security = () => ({
  passwordConfigured,
  requirements: {
    minLength: 8,
    items: [
      { id: "r1", text: "حداقل ۸ نویسه (نمونه نمایشی؛ شرایط نهایی را سرویس روانچک تعیین می‌کند)" },
    ],
  },
  verificationNotice:
    "تعیین رمز عبور در نسخه نهایی نیازمند تأیید هویت از سوی سرویس روانچک است. در این نسخه نمایشی هیچ کد تأییدی ارسال نمی‌شود.",
  capabilities: { canSetPassword: true, canChangePassword: true },
});
const noBranding = () =>
  Promise.reject(
    new AccountApiError("denied", "لوگوی اختصاصی گزارش برای حساب مدیر کلینیک تعریف نشده است."),
  );
export const previewClinicAccountApi: AccountApi = {
  async getProfile() {
    await pause();
    return profile;
  },
  async updateProfile(request, onProgress) {
    await pause(onProgress);
    // The selected file is never stored; the preview only keeps text fields.
    profile = { ...profile, firstName: request.firstName, lastName: request.lastName };
    return profile;
  },
  async getSecurity() {
    await pause();
    return security();
  },
  async setPassword(request) {
    await pause();
    if (request.newPassword.length < 8)
      throw new AccountApiError("validation", "رمز عبور با شرایط اعلام‌شده مطابقت ندارد.", {
        newPassword: "رمز عبور جدید کوتاه‌تر از حد مجاز است.",
      });
    passwordConfigured = true;
    return security();
  },
  getBranding: noBranding,
  uploadLogo: noBranding,
  removeLogo: noBranding,
};

const you = { name: "شما", role: "user" as const, roleLabel: "مدیر کلینیک" };
const agent = {
  name: "کارشناس پشتیبانی (نمونه)",
  role: "support" as const,
  roleLabel: "پشتیبانی روانچک",
};
const caps = (open: boolean) => ({
  canReply: open,
  canAttach: open,
  canClose: false,
  canReopen: false,
  replyRestrictionReason: open
    ? null
    : "این تیکت بسته شده است و امکان ارسال پاسخ برای آن فعال نیست.",
});
let tickets: SupportTicketDetail[] = [
  {
    id: "ct-preview-1",
    reference: "RC-CLINIC-2002",
    subject: "درخواست افزودن روان‌شناس جدید به کلینیک",
    categoryId: "account",
    categoryTitle: "حساب کاربری",
    status: "awaitingUser",
    statusLabel: null,
    createdAt: "2026-12-04T09:00:00.000Z",
    updatedAt: "2026-12-05T13:00:00.000Z",
    lastReplyAt: "2026-12-05T13:00:00.000Z",
    participants: [
      { name: "شما", role: "user" },
      { name: agent.name, role: "support" },
    ],
    messages: [
      {
        id: "cm1",
        author: you,
        sentAt: "2026-12-04T09:00:00.000Z",
        body: "سلام،\nبرای افزودن یک روان‌شناس جدید به کلینیک چه مراحلی لازم است؟",
        attachments: [],
      },
      {
        id: "cm2",
        author: agent,
        sentAt: "2026-12-05T13:00:00.000Z",
        body: "سلام.\nاعضای کلینیک توسط پشتیبانی روانچک ثبت می‌شوند. لطفاً نام و شماره موبایل روان‌شناس را اعلام کنید.",
        attachments: [],
      },
    ],
    capabilities: caps(true),
  },
  {
    id: "ct-preview-2",
    reference: "RC-CLINIC-2001",
    subject: "پرسش درباره تاریخ پایان اشتراک کلینیک",
    categoryId: "billing",
    categoryTitle: "اشتراک و پرداخت",
    status: "closed",
    statusLabel: null,
    createdAt: "2026-11-20T09:00:00.000Z",
    updatedAt: "2026-11-21T13:00:00.000Z",
    lastReplyAt: "2026-11-21T13:00:00.000Z",
    participants: [
      { name: "شما", role: "user" },
      { name: agent.name, role: "support" },
    ],
    messages: [
      {
        id: "cm3",
        author: you,
        sentAt: "2026-11-20T09:00:00.000Z",
        body: "تاریخ پایان اشتراک کلینیک را از کجا ببینم؟",
        attachments: [],
      },
      {
        id: "cm4",
        author: agent,
        sentAt: "2026-11-21T13:00:00.000Z",
        body: "تاریخ پایان در بخش «اشتراک کلینیک» نمایش داده می‌شود. این تیکت بسته شد.",
        attachments: [],
      },
    ],
    capabilities: caps(false),
  },
];
const summary = (t: SupportTicketDetail): SupportTicket => {
  const { participants: _p, messages: _m, capabilities: _c, ...rest } = t;
  return rest;
};
let counter = 2003;
export const previewClinicSupportApi: SupportApi = {
  async getConfiguration() {
    await pause();
    return {
      ...supportConfigurationPreview,
      summary: {
        total: tickets.length,
        open: tickets.filter((t) => t.status !== "closed").length,
        awaitingSupport: tickets.filter((t) => t.status === "awaitingSupport").length,
        closed: tickets.filter((t) => t.status === "closed").length,
      },
    };
  },
  async listTickets(q) {
    await pause();
    const needle = q.search.trim().toLowerCase();
    const items = tickets
      .filter(
        (t) =>
          (q.status === "all" || t.status === q.status) &&
          (!q.category || t.categoryId === q.category),
      )
      .filter((t) => !needle || `${t.subject} ${t.reference}`.toLowerCase().includes(needle))
      .filter(
        (t) =>
          (!q.from || t.createdAt.slice(0, 10) >= q.from) &&
          (!q.to || t.createdAt.slice(0, 10) <= q.to),
      )
      .sort((a, b) =>
        q.sort === "oldest"
          ? a.createdAt.localeCompare(b.createdAt)
          : q.sort === "updated"
            ? b.updatedAt.localeCompare(a.updatedAt)
            : b.createdAt.localeCompare(a.createdAt),
      )
      .map(summary);
    return { items, total: items.length, page: 1, pageSize: 10 };
  },
  async getTicket(id) {
    await pause();
    const t = tickets.find((x) => x.id === id);
    if (!t)
      throw new SupportApiError("notFound", "این تیکت پیدا نشد یا اجازه مشاهده آن را ندارید.");
    return t;
  },
  async createTicket(request, onProgress) {
    await pause(onProgress);
    const category = supportConfigurationPreview.categories.find(
      (c) => c.id === request.categoryId && c.available !== false,
    );
    if (!category)
      throw new SupportApiError("validation", "دسته‌بندی انتخاب‌شده معتبر نیست.", {
        categoryId: "دسته‌بندی دیگری انتخاب کنید.",
      });
    const now = new Date().toISOString();
    const t: SupportTicketDetail = {
      id: `ct-preview-${counter}`,
      reference: `RC-CLINIC-${counter++}`,
      subject: request.subject,
      categoryId: category.id,
      categoryTitle: category.title,
      status: "awaitingSupport",
      statusLabel: null,
      createdAt: now,
      updatedAt: now,
      lastReplyAt: null,
      participants: [{ name: "شما", role: "user" }],
      messages: [
        {
          id: `cm-${counter}`,
          author: you,
          sentAt: now,
          body: request.body,
          attachments: request.attachments.map((f, i) => ({
            id: `n${i}`,
            name: f.name,
            sizeBytes: f.size,
            url: null,
          })),
        },
      ],
      capabilities: caps(true),
    };
    tickets = [t, ...tickets];
    return summary(t);
  },
  async reply(id, request, onProgress) {
    await pause(onProgress);
    const t = tickets.find((x) => x.id === id);
    if (!t) throw new SupportApiError("notFound", "این تیکت پیدا نشد.");
    if (!t.capabilities.canReply)
      throw new SupportApiError("denied", "امکان پاسخ به این تیکت فعال نیست.");
    const now = new Date().toISOString();
    t.messages = [
      ...t.messages,
      {
        id: `cr-${Date.now()}`,
        author: you,
        sentAt: now,
        body: request.body,
        attachments: request.attachments.map((f, i) => ({
          id: `ra${i}`,
          name: f.name,
          sizeBytes: f.size,
          url: null,
        })),
      },
    ];
    t.status = "awaitingSupport";
    t.updatedAt = now;
    return t;
  },
};
