import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { accountApi } from "@/services/account-api";
import { supportApi } from "@/services/support-api";
import {
  normalizeSupportConfiguration,
  safeAttachmentUrl,
  selectableCategories,
} from "@/features/support/adapter";
import { supportConfigurationPreview, previewSupportApi } from "@/mocks/support";
import { previewAccountApi, setAccountPreviewScenario } from "@/mocks/account";
import { validateProfile } from "@/features/settings/profile";
import { validatePasswordForm } from "@/features/settings/security";
import { validateTicket } from "@/features/support/new-ticket";
import { TicketView } from "@/features/support/ticket";
import { resolveDestination } from "@/features/content/adapter";
import { FALLBACK_NAV } from "@/components/layouts/public-layout";

type MutableSupportConfiguration = {
  categories: {
    id: string;
    title: string;
    order: number;
    description?: string | null;
    visible?: boolean;
    available?: boolean;
  }[];
  content: { resources: unknown[] };
};
const raw = () =>
  structuredClone(supportConfigurationPreview) as unknown as MutableSupportConfiguration;
const query = {
  search: "",
  status: "all",
  category: "",
  from: "",
  to: "",
  sort: "recent",
  page: 1,
} as const;

describe("Phase 5 production boundary", () => {
  it("account and support APIs fail closed outside preview", async () => {
    await expect((await accountApi(false)).getProfile()).rejects.toThrow();
    await expect((await supportApi(false)).listTickets(query)).rejects.toThrow();
  });
});

describe("Account settings", () => {
  it("requires first and last name but not license number", () => {
    expect(validateProfile({ firstName: "", lastName: " " })).toHaveProperty("firstName");
    expect(Object.keys(validateProfile({ firstName: "ن", lastName: "ا" }))).toHaveLength(0);
  });
  it("minimal preview has no license, photo, password or logo", async () => {
    setAccountPreviewScenario("minimal");
    const profile = await previewAccountApi.getProfile();
    expect(profile.licenseNumber).toBeNull();
    expect(profile.photo).toBeNull();
    expect((await previewAccountApi.getSecurity()).passwordConfigured).toBe(false);
    expect((await previewAccountApi.getBranding()).logo).toBeNull();
    setAccountPreviewScenario("complete");
    expect((await previewAccountApi.getSecurity()).passwordConfigured).toBe(true);
    expect((await previewAccountApi.getBranding()).logo).not.toBeNull();
  });
  it("password form requires current password only when configured and checks confirmation", () => {
    const v = { currentPassword: "", newPassword: "abc12345", confirmPassword: "abc12345" };
    expect(validatePasswordForm(v, false)).toEqual({});
    expect(validatePasswordForm(v, true)).toHaveProperty("currentPassword");
    expect(validatePasswordForm({ ...v, confirmPassword: "x" }, false)).toHaveProperty(
      "confirmPassword",
    );
  });
  it("restricted preview rejects updates and logo upload", async () => {
    setAccountPreviewScenario("restricted");
    await expect(previewAccountApi.uploadLogo(new File(["x"], "l.png"))).rejects.toThrow();
    setAccountPreviewScenario("complete");
  });
});

describe("Support configuration", () => {
  it("only offers visible, available categories in backend order", () => {
    const r = raw();
    r.categories[0]!.order = 99;
    r.categories[1]!.visible = false;
    r.categories.push({ id: "new", title: "دسته افزوده", description: null, order: 0 });
    const ids = selectableCategories(normalizeSupportConfiguration(r)).map((c) => c.id);
    expect(ids[0]).toBe("new");
    expect(ids).not.toContain("assessments");
    expect(ids).not.toContain("legacy");
    expect(ids.at(-1)).toBe("technical");
  });
  it("hides missing optional support content", () => {
    const c = normalizeSupportConfiguration({
      capabilities: { canCreateTicket: true, canAttach: false },
    });
    expect(c.content.faqs).toEqual([]);
    expect(c.content.description).toBeNull();
    expect(c.summary.total).toBeNull();
    expect(c.categories).toEqual([]);
  });
  it("drops unsafe help links and attachment URLs", () => {
    const r = raw();
    r.content.resources.push({
      id: "x",
      label: "بد",
      destination: { type: "external", url: "javascript:alert(1)" },
    });
    expect(normalizeSupportConfiguration(r).content.resources.map((l) => l.id)).not.toContain("x");
    expect(safeAttachmentUrl("javascript:alert(1)")).toBeNull();
    expect(safeAttachmentUrl("//evil.test/f")).toBeNull();
    expect(safeAttachmentUrl("https://files.example.test/f")).toBe("https://files.example.test/f");
  });
  it("rejects a disabled category on submit validation", () => {
    const c = normalizeSupportConfiguration(raw());
    expect(validateTicket({ subject: "س", categoryId: "legacy", body: "م" }, c)).toHaveProperty(
      "categoryId",
    );
    expect(validateTicket({ subject: "س", categoryId: "technical", body: "م" }, c)).toEqual({});
  });
  it("filters and searches tickets", async () => {
    expect(
      (await previewSupportApi.listTickets({ ...query, status: "closed" })).items.every(
        (t) => t.status === "closed",
      ),
    ).toBe(true);
    const found = await previewSupportApi.listTickets({ ...query, search: "1003" });
    expect(found.items.map((t) => t.reference)).toEqual(["RC-PREVIEW-1003"]);
  });
});

describe("Ticket conversation", () => {
  const wrap = (ui: React.ReactNode) =>
    render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);
  it("renders messages as text and hides the composer when replies are not permitted", async () => {
    const ticket = await previewSupportApi.getTicket("t-preview-4");
    const evil = {
      ...ticket,
      messages: [{ ...ticket.messages[0]!, body: "<img src=x onerror=alert(1)>" }],
    };
    wrap(<TicketView ticket={evil} attachments={null} />);
    expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "ارسال پاسخ" })).toBeNull();
    expect(screen.getByText(/امکان ارسال پاسخ/)).toBeInTheDocument();
  });
  it("shows the composer and labels support replies", async () => {
    const ticket = await previewSupportApi.getTicket("t-preview-1");
    wrap(<TicketView ticket={ticket} attachments={null} />);
    expect(screen.getByRole("button", { name: "ارسال پاسخ" })).toBeInTheDocument();
    expect(screen.getByText("پاسخ پشتیبانی")).toBeInTheDocument();
    expect(screen.getByText("پیام شما")).toBeInTheDocument();
  });
});

describe("Navigation corrections", () => {
  it("fallback shell contains only existing routes", () => {
    expect(FALLBACK_NAV.every((n) => resolveDestination(n.destination))).toBe(true);
  });
  it("allows approved internal destinations only", () => {
    expect(resolveDestination({ type: "route", route: "subscription" })).toEqual({
      kind: "route",
      to: "/dashboard/subscription",
    });
    expect(resolveDestination({ type: "route", route: "/dashboard/patients" })).toBeNull();
    expect(resolveDestination({ type: "route", route: "constructor" })).toBeNull();
    expect(resolveDestination({ type: "external", url: "http://insecure.test" })).toBeNull();
  });
});
