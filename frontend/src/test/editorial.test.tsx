import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { QueryClient } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { routeTree } from "@/routeTree.gen";
import { normalizeBlocks, resolveDestination } from "@/features/content/adapter";
import { RichText } from "@/features/content/rich-text";
import {
  normalizeAboutPage,
  normalizeArticle,
  normalizeArticleList,
  normalizeBlogConfig,
  normalizeContactPage,
  normalizeContactResult,
  normalizeLegalDocument,
  normalizeSeo,
} from "@/features/editorial/adapter";
import { AboutSections } from "@/features/editorial/about";
import { ArticleContent } from "@/features/editorial/article";
import { pageWindow } from "@/features/editorial/blog";
import {
  CONTACT_SUCCESS,
  ContactContent,
  ContactForm,
  validateContact,
} from "@/features/editorial/contact";
import { LegalContent } from "@/features/editorial/legal";
import { seoTags } from "@/features/editorial/seo";
import { createEditorialQueries, djangoEditorialApi, editorialApi, submitContact } from "@/services/editorial-api";
import {
  EDITORIAL_SCENARIOS,
  previewEditorialApi as api,
  resetEditorialScenarios,
  setEditorialPreviewDelay,
  setEditorialScenario,
} from "@/mocks/editorial";
import { publicPreview } from "@/mocks/public-content";
import { EditorialApiError, type ContactResult } from "@/types/editorial";
import { publicHead } from "@/lib/page-head";

beforeAll(() => setEditorialPreviewDelay(0));
afterEach(() => {
  cleanup();
  resetEditorialScenarios();
});
const all = { search: "", category: "", featured: false, page: 1 };
const list = async (q: Partial<typeof all> = {}) =>
  normalizeArticleList(await api.listArticles({ ...all, ...q }));
async function show(node: ReactNode) {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <>{node}</> }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(<RouterProvider router={router as never} />);
  await waitFor(() => expect(document.body.textContent).not.toBe(""));
}

describe("Phase 8 routes", () => {
  it("matches all six public routes on direct load", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const id = (path: string) => router.matchRoutes(path).at(-1)?.routeId;
    expect(id("/about")).toBe("/about");
    expect(id("/contact")).toBe("/contact");
    expect(id("/blog")).toBe("/blog/");
    expect(id("/blog/sample-complete-article")).toBe("/blog/$slug");
    expect(id("/terms")).toBe("/terms");
    expect(id("/privacy")).toBe("/privacy");
  });
  it("lets Django menus point at the new pages, and the preview menu uses them", () => {
    for (const key of ["about", "contact", "blog", "terms", "privacy"])
      expect(resolveDestination({ type: "route", route: key })).toEqual({
        kind: "route",
        to: `/${key}`,
      });
    const routes = [
      ...publicPreview.site.headerNavigation!,
      ...publicPreview.site.footerNavigation!,
    ].map((i) => (i as { destination: { route: string } }).destination.route);
    expect(routes).toEqual(
      expect.arrayContaining(["about", "contact", "blog", "terms", "privacy"]),
    );
  });
});

describe("Preview and production separation", () => {
  it("uses Django editorial APIs outside preview and maps unpublished pages to not-found", async () => {
    const live = await editorialApi(false);
    expect(live).toBe(djangoEditorialApi);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: "Not found" }), {
      status: 404,
      headers: { "content-type": "application/json" },
    })));
    await expect(live.getAboutPage()).rejects.toMatchObject({ kind: "notFound" });
  });
  it("reports unreadable or failed responses as errors instead of showing other content", async () => {
    const broken = createEditorialQueries(async () => ({
      ...api,
      getBlog: async () => ({ nope: true }),
    }));
    await expect(new QueryClient().fetchQuery(broken.blog())).rejects.toMatchObject({
      kind: "server",
    });
    setEditorialScenario("about", "error");
    const preview = createEditorialQueries(async () => api);
    await expect(new QueryClient().fetchQuery(preview.about())).rejects.toBeInstanceOf(
      EditorialApiError,
    );
  });
});

describe("About page", () => {
  const titles = async (scenario: string) => {
    setEditorialScenario("about", scenario);
    return normalizeAboutPage(await api.getAboutPage()).sections;
  };
  it("orders sections by Django order and drops hidden items", async () => {
    const complete = await titles("complete");
    expect(complete.map((s) => s.id).slice(0, 3)).toEqual(["hero", "story", "mission"]);
    expect(complete.find((s) => s.id === "values")!.items.map((i) => i.id)).toEqual([
      "v1",
      "v2",
      "v3",
    ]);
    const reordered = (await titles("reordered")).map((s) => s.id);
    expect(reordered.indexOf("how")).toBeLessThan(reordered.indexOf("story"));
  });
  it("hides optional sections and skips unknown section types when rendering", async () => {
    await show(<AboutSections sections={await titles("minimal")} />);
    expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
    expect(screen.queryByText("روانچک چگونه کار می‌کند")).toBeNull();
    expect(screen.queryByText("نوع بخش ناشناخته")).toBeNull();
    expect(screen.getByText("زمان بیشتر برای مراجع")).toBeTruthy();
  });
  it("shows a neutral placeholder when the optional image is missing", async () => {
    await show(<AboutSections sections={await titles("no-image")} />);
    expect(screen.getByRole("img", { name: "تصویر این بخش موجود نیست" })).toBeTruthy();
  });
  it("shows an empty state when no section is supplied", async () => {
    await show(<AboutSections sections={[]} />);
    expect(screen.getByText("محتوایی برای این صفحه ثبت نشده است")).toBeTruthy();
  });
});

describe("Contact page", () => {
  const page = async (scenario: string) => {
    setEditorialScenario("contact", scenario);
    return normalizeContactPage(await api.getContactPage());
  };
  it("takes fields, order and visibility from Django and drops unsupported ones", async () => {
    expect((await page("complete")).form!.fields.map((f) => f.id)).toEqual([
      "name",
      "mobile",
      "email",
      "topic",
      "message",
    ]);
    const minimal = await page("minimal");
    expect(minimal.form!.fields.map((f) => f.id)).toEqual(["name", "message"]);
    expect(minimal.phones).toEqual([]);
    expect(minimal.address).toBeNull();
    expect(minimal.map).toBeNull();
  });
  it("removes unsafe social and map links", () => {
    const p = normalizeContactPage({
      intro: { title: "t" },
      social: [
        { id: "1", label: "x", value: "javascript:alert(1)" },
        { id: "2", label: "y", value: "https://example.test/y" },
      ],
      map: { label: "m", url: "http://example.test" },
    });
    expect(p.social.map((s) => s.id)).toEqual(["2"]);
    expect(p.map).toBeNull();
  });
  it("shows contact details and an unavailable note instead of a broken form", async () => {
    await show(<ContactContent page={await page("no-form")} />);
    expect(screen.getByText(/فرم تماس در حال حاضر در دسترس نیست/)).toBeTruthy();
    expect(screen.getByText("preview@example.test")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "ارسال پیام" })).toBeNull();
  });
  it("checks required, email, phone and select values for usability only", async () => {
    const fields = (await page("complete")).form!.fields;
    expect(Object.keys(validateContact(fields, {}))).toEqual(["name", "topic", "message"]);
    const errors = validateContact(fields, {
      name: "ن",
      topic: "zzz",
      message: "م",
      email: "bad",
      mobile: "abc",
    });
    expect(Object.keys(errors).sort()).toEqual(["email", "mobile", "topic"]);
    expect(
      validateContact(fields, { name: "ن", topic: "general", message: "م", mobile: "۰۹۱۲۰۰۰۰۰۰۰" }),
    ).toEqual({});
  });
  const fill = () => {
    fireEvent.change(screen.getByLabelText(/نام و نام خانوادگی/), { target: { value: "نام" } });
    fireEvent.change(screen.getByLabelText(/متن پیام/), { target: { value: "پیام" } });
    fireEvent.click(screen.getByRole("button", { name: "ارسال پیام" }));
  };
  it("shows success only after a confirmed accepted response", async () => {
    let finish: (r: ContactResult) => void = () => {};
    const submit = vi.fn(() => new Promise<ContactResult>((r) => (finish = r)));
    render(<ContactForm form={(await page("minimal")).form!} submit={submit} />);
    fireEvent.click(screen.getByRole("button", { name: "ارسال پیام" }));
    expect(submit).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toBeTruthy();
    fill();
    expect(await screen.findByRole("button", { name: /در حال ارسال/ })).toHaveProperty(
      "disabled",
      true,
    );
    expect(screen.queryByText(CONTACT_SUCCESS)).toBeNull();
    expect(submit).toHaveBeenCalledWith({ values: { name: "نام", message: "پیام" } });
    finish({ status: "accepted", message: null });
    expect(await screen.findByText(CONTACT_SUCCESS)).toBeTruthy();
  });
  it("shows Django validation errors, network failures and server errors without claiming success", async () => {
    const form = (await page("minimal")).form!;
    for (const [scenario, expected] of [
      ["reject", /پذیرفته نشد/],
      ["network", /ارتباط با سرویس برقرار نشد/],
      ["server", /ثبت پیام در حال حاضر ممکن نیست/],
    ] as const) {
      setEditorialScenario("contact", scenario);
      render(<ContactForm form={form} submit={(r) => submitContact(r, async () => api)} />);
      fill();
      expect((await screen.findByRole("alert")).textContent).toMatch(expected);
      expect(screen.queryByText(CONTACT_SUCCESS)).toBeNull();
      expect((screen.getByLabelText(/متن پیام/) as HTMLTextAreaElement).value).toBe("پیام");
      cleanup();
    }
    expect(() => normalizeContactResult({ status: "ok" })).toThrow();
  });
});

describe("Blog", () => {
  it("uses Django categories, featured articles and section visibility", async () => {
    const config = normalizeBlogConfig(await api.getBlog());
    expect(config.categories.map((c) => c.slug)).toEqual([
      "assessment",
      "clinic",
      "practice",
      "product",
    ]);
    expect(config.featured).toHaveLength(2);
    setEditorialScenario("blog", "bare");
    const bare = normalizeBlogConfig(await api.getBlog());
    expect(bare.sections.featured).toBe(false);
    expect(bare.cta).toBeNull();
  });
  it("pages, searches and filters through the service and never lists hidden articles", async () => {
    const first = await list();
    expect([first.total, first.pageCount, first.items.length]).toEqual([14, 3, 6]);
    expect((await list({ page: 3 })).items).toHaveLength(2);
    const clinic = await list({ category: "clinic" });
    expect(clinic.items.every((a) => a.category?.slug === "clinic")).toBe(true);
    expect((await list({ featured: true })).total).toBe(2);
    expect((await list({ search: "طولاني" })).items.map((a) => a.slug)).toContain(
      "sample-long-article",
    );
    expect((await list({ search: "پنهان" })).total).toBe(0);
    expect((await list({ search: "یافت‌نشدنی" })).items).toEqual([]);
  });
  it("returns an empty collection in the empty scenario", async () => {
    setEditorialScenario("blog", "empty");
    expect((await list()).total).toBe(0);
    expect(normalizeBlogConfig(await api.getBlog()).featured).toEqual([]);
  });
  it("keeps long titles whole and tolerates missing covers and summaries", async () => {
    const items = (await list()).items;
    expect(items.find((a) => a.slug === "sample-article-4")!.title.length).toBeGreaterThan(120);
    expect(items.every((a) => a.cover === null)).toBe(true);
    expect(
      (await list({ page: 1 })).items.find((a) => a.slug === "sample-article-5")!.summary,
    ).toBeNull();
  });
  it("builds a compact page window", () => {
    expect(pageWindow(1, 3)).toEqual([1, 2, 3]);
    expect(pageWindow(5, 10)).toEqual([1, "gap", 4, 5, 6, "gap", 10]);
  });
});

describe("Article detail", () => {
  it("resolves slugs and reports unknown or hidden ones as not found", async () => {
    expect(normalizeArticle(await api.getArticle("sample-complete-article")).slug).toBe(
      "sample-complete-article",
    );
    await expect(api.getArticle("nope")).rejects.toMatchObject({ kind: "notFound" });
    await expect(api.getArticle("sample-hidden-article")).rejects.toMatchObject({
      kind: "notFound",
    });
  });
  it("derives the table of contents from headings and hides it for short articles", async () => {
    const full = normalizeArticle(await api.getArticle("sample-complete-article"));
    expect(full.toc.map((t) => t.level)).toEqual([2, 3, 2, 2, 2]);
    expect(new Set(full.toc.map((t) => t.id)).size).toBe(5);
    expect(normalizeArticle(await api.getArticle("sample-long-article")).toc).toHaveLength(18);
    const bare = normalizeArticle(await api.getArticle("sample-no-author"));
    expect([bare.toc, bare.related, bare.tags]).toEqual([[], [], []]);
    expect([bare.author, bare.previous, bare.next, bare.updatedAt]).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });
  it("renders an article without author, cover or related articles", async () => {
    await show(
      <ArticleContent article={normalizeArticle(await api.getArticle("sample-no-author"))} />,
    );
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("بدون نویسنده");
    expect(screen.getByRole("img", { name: "تصویر مقاله موجود نیست" })).toBeTruthy();
    expect(screen.queryByText("مقاله‌های مرتبط")).toBeNull();
    expect(screen.queryByText("فهرست مطالب")).toBeNull();
  });
});

describe("Rich content", () => {
  const blocks = normalizeBlocks([
    { type: "heading", text: "عنوان" },
    {
      type: "paragraph",
      segments: [
        { text: "امن", url: "https://example.test/a" },
        { text: "ناامن", url: "javascript:alert(1)" },
      ],
    },
    { type: "paragraph", text: "<img src=x onerror=alert(1)>" },
    { type: "list", ordered: true, items: ["یک", "دو"] },
    { type: "quote", text: "نقل" },
    { type: "image", media: { url: "javascript:alert(1)", alt: "بد" }, caption: "توضیح" },
    { type: "table", headers: ["الف"], rows: [["ب"]] },
    { type: "callout", text: "توجه" },
    { type: "video", provider: "aparat", videoId: "abc123" },
    { type: "video", provider: "unknown", videoId: "abc123" },
    { type: "video", provider: "aparat", videoId: "../evil" },
    { type: "html", html: "<script>alert(1)</script>" },
  ]);
  it("drops unknown blocks and unsafe links, media and video sources", () => {
    expect(blocks.map((b) => b.type)).toEqual([
      "heading",
      "paragraph",
      "paragraph",
      "list",
      "quote",
      "image",
      "table",
      "callout",
      "video",
    ]);
    expect(blocks[5]).toMatchObject({ type: "image", media: null });
  });
  it("renders text only, with safe external links and a placeholder for missing images", () => {
    const { container } = render(<RichText blocks={blocks} />);
    expect(container.querySelector("script, img[onerror]")).toBeNull();
    expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeTruthy();
    const link = screen.getByRole("link", { name: "امن" });
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(screen.queryByRole("link", { name: "ناامن" })).toBeNull();
    expect(screen.getByText("ناامن")).toBeTruthy();
    expect(screen.getByRole("img", { name: "تصویر در دسترس نیست" })).toBeTruthy();
    expect(screen.getByRole("table")).toBeTruthy();
    // The video provider is contacted only after the reader asks for it.
    expect(container.querySelector("iframe")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /نمایش ویدیو/ }));
    expect(container.querySelector("iframe")!.getAttribute("src")).toBe(
      "https://www.aparat.com/video/video/embed/videohash/abc123/vt/frame",
    );
  });
});

describe("Legal documents", () => {
  const doc = async (kind: "terms" | "privacy", scenario: string) => {
    setEditorialScenario("legal", scenario);
    return normalizeLegalDocument(await api.getLegalDocument(kind));
  };
  it("shows the version and dates Django supplies and changes with the document version", async () => {
    const v1 = await doc("terms", "complete");
    const v2 = await doc("terms", "version-2");
    expect([v1.version, v2.version]).toEqual(["۱٫۰ (نمونه)", "۲٫۰ (نمونه)"]);
    expect(v2.effectiveDate).not.toBe(v1.effectiveDate);
    await show(<LegalContent doc={v2} />);
    expect(screen.getByText("۲٫۰ (نمونه)")).toBeTruthy();
    expect(screen.getByText("تاریخ اجرا")).toBeTruthy();
  });
  it("hides hidden sections and subsections and handles missing optional content", async () => {
    const complete = await doc("privacy", "complete");
    expect(complete.sections).toHaveLength(5);
    expect(complete.sections[1]!.subsections.map((s) => s.title)).toEqual([
      "زیربخش نمونه الف",
      "زیربخش نمونه با جدول",
    ]);
    expect(complete.contactNote).not.toBeNull();
    const minimal = await doc("privacy", "minimal");
    expect([
      minimal.version,
      minimal.effectiveDate,
      minimal.updatedAt,
      minimal.intro,
      minimal.contactNote,
    ]).toEqual([null, null, null, null, null]);
    await show(<LegalContent doc={minimal} />);
    expect(screen.queryByText("نسخه سند")).toBeNull();
    expect(screen.queryByText("فهرست بخش‌ها")).toBeNull();
    expect((await doc("terms", "long")).sections).toHaveLength(14);
  });
  it("accepts only safe attachment addresses and shows an empty state without sections", async () => {
    const base = { title: "سند", sections: [] };
    expect(
      normalizeLegalDocument({ ...base, attachment: { label: "x", url: "javascript:alert(1)" } })
        .attachment,
    ).toBeNull();
    expect(
      normalizeLegalDocument({
        ...base,
        attachment: { label: "x", url: "https://example.test/a.pdf" },
      }).attachment,
    ).not.toBeNull();
    await show(<LegalContent doc={normalizeLegalDocument(base)} />);
    expect(screen.getByText("متن این سند هنوز منتشر نشده است")).toBeTruthy();
  });
});

describe("SEO metadata", () => {
  it("keeps only safe values from Django", () => {
    const seo = normalizeSeo({
      title: "عنوان",
      description: "شرح",
      canonicalUrl: "http://example.test/x",
      ogImage: { url: "/media/public/local.jpg", alt: "" },
      robots: "NoIndex, follow",
    });
    expect(seo).toMatchObject({
      title: "عنوان",
      canonicalUrl: null,
      ogImage: { url: "/media/public/local.jpg", alt: "" },
      robots: "noindex, follow",
    });
    expect(normalizeSeo({ robots: "<script>" }).robots).toBeNull();
    expect(normalizeSeo({ ogImage: { url: "/media/patients/private.jpg", alt: "" } }).ogImage).toBeNull();
  });
  it("presents title, description, share and robots values, falling back to the page title", () => {
    const seo = normalizeSeo({
      description: "شرح",
      canonicalUrl: "https://example.test/blog/a",
      ogImage: { url: "https://example.test/a.jpg", alt: "" },
      robots: "noindex",
    });
    const { title, tags } = seoTags(seo, "عنوان صفحه");
    expect(title).toBe("عنوان صفحه");
    expect(Object.fromEntries(tags.map((t) => [t.selector, t.value]))).toEqual({
      'meta[name="description"]': "شرح",
      'meta[property="og:title"]': "عنوان صفحه",
      'meta[property="og:description"]': "شرح",
      'meta[property="og:image"]': "https://example.test/a.jpg",
      'meta[name="twitter:image"]': "https://example.test/a.jpg",
      'meta[name="robots"]': "noindex",
      'link[rel="canonical"]': "https://example.test/blog/a",
    });
  });
  it("server-renders a self-referencing canonical address for each public page", () => {
    const head = publicHead("وبلاگ", "شرح", "/blog");
    expect(head.links).toEqual([{ rel: "canonical", href: "/blog" }]);
    // og:url must be an absolute address: it is rendered once the site origin is configured.
    const withOrigin = publicHead("وبلاگ", "شرح", "/blog", "website", "https://example.test");
    expect(withOrigin.meta).toContainEqual({ property: "og:url", content: "https://example.test/blog" });
  });
});

describe("Preview fixtures", () => {
  it("offers every required scenario and marks contact details as samples", async () => {
    expect(EDITORIAL_SCENARIOS.about.map(([k]) => k)).toEqual(
      expect.arrayContaining(["complete", "minimal", "long", "no-image", "reordered"]),
    );
    expect(EDITORIAL_SCENARIOS.contact.map(([k]) => k)).toEqual(
      expect.arrayContaining(["complete", "minimal", "reject", "network"]),
    );
    const contact = normalizeContactPage(await api.getContactPage());
    expect([...contact.phones, ...contact.emails].every((i) => i.label?.includes("نمونه"))).toBe(
      true,
    );
  });
});
