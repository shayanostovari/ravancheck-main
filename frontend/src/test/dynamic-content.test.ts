import { describe, expect, it } from "vitest";
import { publicPreview } from "@/mocks/public-content";
import {
  normalizePublicContent,
  resolveDestination,
  safeMediaUrl,
  visibleSorted,
} from "@/features/content/adapter";
import { HOME_SECTION_REGISTRY } from "@/features/content/home-sections";

type DraftRecord = Record<string, unknown>;
type MutablePreview = {
  site: DraftRecord;
  homepage: DraftRecord & { sections: DraftRecord[] };
  pages: DraftRecord & {
    assessments: DraftRecord;
    pricing: DraftRecord & { faqs: DraftRecord[] };
  };
  categories: DraftRecord[];
  assessments: DraftRecord[];
  plans: DraftRecord[];
};
const clone = () => structuredClone(publicPreview) as unknown as MutablePreview;

describe("Dynamic public content adapter", () => {
  it("normalizes the preview fixture", () => {
    const c = normalizePublicContent(publicPreview);
    expect(c.homepage.sections.map((s) => s.type)[0]).toBe("hero");
    expect(c.site.headerNavigation).toHaveLength(6);
    expect(c.plans.every((p) => p.price === null)).toBe(true);
  });
  it("preserves safe Django-managed SEO for public pages and assessments", () => {
    const raw = clone();
    raw.site["favicon"] = { url: "https://cdn.example.test/favicon.ico", alt: "" };
    raw.homepage["seo"] = { title: "عنوان صفحه", canonicalUrl: "https://example.test/" };
    raw.pages.assessments["seo"] = { description: "شرح فهرست" };
    raw.assessments[0]!["seo"] = { title: "عنوان آزمون", ogTitle: "عنوان اشتراک" };
    const c = normalizePublicContent(raw);
    expect(c.homepage.seo.title).toBe("عنوان صفحه");
    expect(c.homepage.seo.canonicalUrl).toBe("https://example.test/");
    expect(c.site.favicon?.url).toBe("https://cdn.example.test/favicon.ico");
    expect(c.pages.assessments.seo.description).toBe("شرح فهرست");
    expect(c.assessments[0]?.seo).toMatchObject({ title: "عنوان آزمون", ogTitle: "عنوان اشتراک" });
  });
  it("normalizes public assessment category covers and approved icon keys", () => {
    const raw = clone();
    raw.categories[0]!["image"] = { url: "/media/public/categories/example.png", alt: "تصویر دسته", width: 120, height: 80 };
    raw.categories[0]!["icon"] = "users";
    const category = normalizePublicContent(raw).categories[0];
    expect(category).toMatchObject({ icon: "users", image: { url: "/media/public/categories/example.png", alt: "تصویر دسته" } });
    raw.categories[0]!["image"] = { url: "javascript:alert(1)", alt: "ناامن" };
    expect(normalizePublicContent(raw).categories[0]?.image).toBeNull();
  });
  it("reorders and hides homepage sections from backend order/visibility", () => {
    const raw = clone();
    const sections = raw.homepage.sections;
    sections.find((s) => s["id"] === "closing")!["order"] = -1;
    sections.find((s) => s["id"] === "trust")!["visible"] = false;
    const types = normalizePublicContent(raw).homepage.sections.map((s) => s.id);
    expect(types[0]).toBe("closing");
    expect(types).not.toContain("trust");
  });
  it("skips unknown and malformed sections without failing the page", () => {
    const raw = clone();
    raw.homepage.sections.push({ id: "x", type: "carousel3d" }, { type: "hero" });
    const c = normalizePublicContent(raw);
    expect(c.homepage.sections.find((s) => s.id === "x")).toBeDefined();
    expect(HOME_SECTION_REGISTRY["carousel3d"]).toBeUndefined();
  });
  it("accepts added, removed and long feature items", () => {
    const raw = clone();
    const features = raw.homepage.sections.find((s) => s["id"] === "features")!;
    const featureItems = features["items"] as DraftRecord[];
    features["items"] = [
      ...featureItems.slice(0, 2),
      { id: "n", title: "عنوان بسیار طولانی ".repeat(20), order: 0 },
    ];
    const items = normalizePublicContent(raw).homepage.sections.find(
      (s) => s.id === "features",
    )!.items;
    expect(items.map((i) => i.id)).toEqual(["n", "f1", "f2"]);
  });
  it("keeps published assessments visible when execution is unavailable and hides catalog-deactivated items", () => {
    const raw = clone();
    raw.categories.push({ id: "new", name: "دسته جدید", order: 99 });
    raw.assessments[0]!["available"] = false;
    raw.assessments[1]!["visible"] = false;
    raw.assessments.push({
      ...raw.assessments[1]!,
      id: "added",
      categoryId: "new",
    });
    const c = normalizePublicContent(raw);
    expect(c.categories.at(-1)?.id).toBe("new");
    expect(c.assessments.find((a) => a.id === "neo-preview")).toMatchObject({ available: false });
    expect(c.assessments.find((a) => a.id === "added")).toBeUndefined();
  });
  it("adds, hides and orders plans without a fixed count", () => {
    const raw = clone();
    const plans = raw.plans;
    plans[0]!["visible"] = false;
    plans.push({ ...plans[1]!, id: "individual-12", order: 0 });
    const c = normalizePublicContent(raw);
    expect(c.plans[0]?.id).toBe("individual-12");
    expect(c.plans).toHaveLength(5);
  });
  it("reorders FAQ items", () => {
    const raw = clone();
    raw.pages.pricing.faqs[3]!["order"] = 0;
    expect(normalizePublicContent(raw).pages.pricing.faqs[0]?.id).toBe("q4");
  });
  it("tolerates missing optional content and removed images", () => {
    const raw = clone();
    raw.site["logo"] = null;
    raw.site["tagline"] = undefined;
    raw.pages.pricing["comparison"] = null;
    const c = normalizePublicContent(raw);
    expect(c.site.logo).toBeNull();
    expect(c.pages.pricing.comparison).toBeNull();
  });
  it("normalizes Django-managed support phone and working hours", () => {
    const raw = clone();
    raw.site["contact"] = {
      emails: ["support@example.test"],
      phones: ["02112345678"],
      supportPhone: "02187654321",
      businessHours: [{ day: "شنبه", opens: "09:00", closes: "17:00", closed: false, order: 0 }],
      address: null,
    };
    const c = normalizePublicContent(raw);
    expect(c.site.contact.supportPhone).toBe("02187654321");
    expect(c.site.contact.businessHours[0]).toMatchObject({ day: "شنبه", opens: "09:00", closes: "17:00" });
  });
  it("rejects unsafe destinations and media", () => {
    expect(resolveDestination({ type: "external", url: "javascript:alert(1)" })).toBeNull();
    expect(resolveDestination({ type: "route", route: "patients" })).toBeNull();
    expect(resolveDestination({ type: "route", route: "pricing" })).toEqual({
      kind: "route",
      to: "/pricing",
    });
    expect(safeMediaUrl("//evil.test/a.png")).toBe(false);
    expect(safeMediaUrl("data:image/png;base64,AA")).toBe(false);
    expect(safeMediaUrl("https://cdn.example.test/a.png")).toBe(true);
    const raw = clone();
    (raw.site["headerNavigation"] as DraftRecord[]).push({
      id: "bad",
      label: "x",
      destination: { type: "external", url: "javascript:void(0)" },
    });
    expect(normalizePublicContent(raw).site.headerNavigation.map((n) => n.id)).not.toContain("bad");
  });
  it("keeps stable order for ties", () => {
    const items = [
      { id: "a", order: 1, visible: true },
      { id: "b", order: 1, visible: true },
    ];
    expect(visibleSorted(items).map((i) => i.id)).toEqual(["a", "b"]);
  });
});
