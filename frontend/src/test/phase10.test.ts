import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { routeTree } from "@/routeTree.gen";
import { siteOriginFrom } from "@/config/site";
import { validatePatientInput } from "@/features/workspace/patient-form";
import { fileRuleProblem } from "@/lib/files";
import { publicHead, publicSeoHead } from "@/lib/page-head";
import { getSitemapResponse } from "@/lib/sitemap";
import { applyRouteSecurityHeaders } from "@/lib/route-security";
import { redactSensitiveText } from "@/lib/security-redaction";
import { disabledSitemapResponse, robotsTxt } from "@/lib/indexing-policy";

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState({}, "", "/");
});
const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

function colorToken(css: string, name: string): [number, number, number] {
  const match = css.match(new RegExp(`--${name}:\\s*oklch\\(([\\d.]+)\\s+([\\d.]+)\\s+([\\d.]+)`));
  if (!match) throw new Error(`Missing oklch color token: ${name}`);
  const [, lightness, chroma, hue] = match;
  const angle = (Number(hue) * Math.PI) / 180;
  const a = Number(chroma) * Math.cos(angle);
  const b = Number(chroma) * Math.sin(angle);
  const l = (Number(lightness) + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (Number(lightness) - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (Number(lightness) - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return linear.map(
    (channel) =>
      255 * (channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055),
  ) as [number, number, number];
}

function relativeLuminance(color: [number, number, number]): number {
  const linear = color.map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return linear[0]! * 0.2126 + linear[1]! * 0.7152 + linear[2]! * 0.0722;
}

function contrastRatio(
  foreground: [number, number, number],
  background: [number, number, number],
): number {
  const values = [relativeLuminance(foreground), relativeLuminance(background)].sort(
    (a, b) => b - a,
  );
  return (values[0]! + 0.05) / (values[1]! + 0.05);
}

describe("payment result address", () => {
  const validate = router.routesById["/dashboard/payment/result"].options.validateSearch as (
    s: Record<string, unknown>,
  ) => { scenario: string; reference?: string };
  it("keeps Django's opaque reference and never reads a status from it", () => {
    expect(validate({ reference: "RC-2001" })).toEqual({
      scenario: "success",
      reference: "RC-2001",
    });
    expect(validate({ reference: "" })).not.toHaveProperty("reference");
    expect(validate({ reference: 42, status: "success" })).toEqual({ scenario: "success" });
    expect(validate({ reference: "x".repeat(500) }).reference).toHaveLength(200);
  });
  it("uses the reference outside preview and shows sample wording only in preview", () => {
    const source = readFileSync("src/features/subscriptions/payment-result.tsx", "utf8");
    expect(source).toContain("dashboardConfig.preview ? scenario : reference");
    expect(source).toMatch(/dashboardConfig\.preview && \(\s*<div className="sub-preview-notice"/);
    expect(source).toMatch(
      /dashboardConfig\.preview && \(\s*<nav className="sub-result-scenarios"/,
    );
  });
});

describe("dashboard brand fallback", () => {
  it("uses a local brand asset and replaces failed images with a neutral text mark", () => {
    const shell = readFileSync("src/features/shell/app-shell.tsx", "utf8");
    const runner = readFileSync("src/features/runner/layout.tsx", "utf8");
    const styles = readFileSync("src/styles.css", "utf8");
    const asset = JSON.parse(readFileSync("src/assets/ravancheck-logo.jpg.asset.json", "utf8")) as {
      url: string;
    };
    expect(asset.url).toBe("/favicon.png");
    expect(existsSync(join("public", asset.url.slice(1)))).toBe(true);
    expect(shell).toContain("onError={() => setBrandLogoFailed(true)}");
    expect(shell).toContain('className="dash-brand-mark"');
    expect(styles).toContain(".dash-brand-mark {");
    expect(runner).toContain("onError={() => setLogoFailed(true)}");
    expect(runner).toContain('className="rn-brand-mark"');
    expect(styles).toContain(".rn-brand-mark {");
  });
});

describe("patient assessment token privacy", () => {
  it("redacts patient tokens, sensitive query values and mobile numbers in logs", () => {
    const safe = redactSensitiveText(
      "GET /assessment/one-time-secret-token?token=second-secret&mobile=09120001048 failed",
    );
    expect(safe).not.toContain("one-time-secret-token");
    expect(safe).not.toContain("second-secret");
    expect(safe).not.toContain("09120001048");
    expect(safe).toContain("/assessment/[redacted]");
  });
  it("does not leave Lovable telemetry hooks in the production error boundary", () => {
    const source = readFileSync("src/routes/__root.tsx", "utf8");
    expect(source).not.toContain("reportLovableError");
    expect(source).not.toContain("captureException");
  });
  it("redacts server middleware errors before logging", () => {
    const middleware = readFileSync("src/start.ts", "utf8");
    const server = readFileSync("src/server.ts", "utf8");
    expect(middleware).toContain('import { describeError } from "./lib/error-capture"');
    expect(middleware).toContain("console.error(describeError(error))");
    expect(server).toContain("console.error(describeError(error))");
    expect(server).toMatch(/console\.error\(\s*describeError\(consumeLastCapturedError\(\)/);
  });
  it("tells crawlers to stay out of private areas and patient links", () => {
    const robots = robotsTxt(true, "https://ravancheck.ir");
    for (const path of [
      "/dashboard",
      "/clinic",
      "/assessment/",
      "/login",
      "/register",
      "/reset-password",
    ])
      expect(robots).toContain(`Disallow: ${path}`);
    expect(robots).toContain("Allow: /");
    expect(robotsTxt(false, "https://ravancheck.ir")).toBe("User-agent: *\nDisallow: /\n");
  });
});

describe("locally chosen files", () => {
  const file = (name: string, type: string, size = 10) => {
    const f = new File(["x"], name, { type });
    Object.defineProperty(f, "size", { value: size });
    return f;
  };
  it("checks type and size against the rules supplied by Django", () => {
    const rules = { accept: "image/png,.pdf,audio/*", maxSizeBytes: 100 };
    expect(fileRuleProblem(file("a.png", "image/png"), rules)).toBeNull();
    expect(fileRuleProblem(file("A.PDF", ""), rules)).toBeNull();
    expect(fileRuleProblem(file("a.mp3", "audio/mpeg"), rules)).toBeNull();
    expect(fileRuleProblem(file("a.exe", "application/x-msdownload"), rules)).toBe("type");
    expect(fileRuleProblem(file("a.png", "image/png", 101), rules)).toBe("size");
  });
  it("accepts anything when Django supplies no rule", () => {
    expect(fileRuleProblem(file("a.bin", ""), { accept: null, maxSizeBytes: null })).toBeNull();
  });
});

describe("shared input and metadata helpers", () => {
  it("keeps all sensitive SSR routes private, noindex and no-referrer", () => {
    for (const path of [
      "/dashboard/patients",
      "/clinic/results",
      "/assessment/synthetic-token",
      "/login",
      "/register",
    ]) {
      const headers = applyRouteSecurityHeaders(new Headers(), path);
      expect(headers.get("cache-control"), path).toBe("private, no-store");
      expect(headers.get("x-robots-tag"), path).toBe("noindex, nofollow, noarchive");
      expect(headers.get("referrer-policy"), path).toBe("no-referrer");
    }
    const publicHeaders = applyRouteSecurityHeaders(new Headers(), "/blog");
    expect(publicHeaders.has("cache-control")).toBe(false);
    expect(publicHeaders.has("referrer-policy")).toBe(false);
  });
  it("fails closed when the sitemap is not configured or Django is unavailable", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const missingOrigin = await getSitemapResponse("", "https://django.example.test", fetcher);
    expect(missingOrigin.status).toBe(503);
    expect(missingOrigin.headers.get("cache-control")).toBe("no-store");
    expect(fetcher).not.toHaveBeenCalled();

    const unavailable = await getSitemapResponse("https://site.example.test", undefined, fetcher);
    expect(unavailable.status).toBe(503);
    expect(fetcher).not.toHaveBeenCalled();

    const failingFetch = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new Error("private upstream detail"));
    const upstreamFailure = await getSitemapResponse(
      "https://site.example.test",
      "https://django.example.test",
      failingFetch,
    );
    expect(upstreamFailure.status).toBe(503);
    expect(await upstreamFailure.text()).not.toContain("private upstream detail");
  });
  it("includes only configured-origin sitemap URLs and escapes XML values", async () => {
    const fetcher: typeof fetch = vi.fn().mockResolvedValue(
      Response.json({
        urls: [
          "https://site.example.test/blog/a?x=1&y=2",
          "https://attacker.example.test/leak",
          "http://site.example.test/insecure",
          "//attacker.example.test/relative",
          null,
        ],
      }),
    );
    const response = await getSitemapResponse(
      "https://site.example.test",
      "https://django.example.test",
      fetcher,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/xml");
    const xml = await response.text();
    expect(xml).toContain("https://site.example.test/blog/a?x=1&amp;y=2");
    expect(xml).not.toContain("attacker.example.test");
    expect(fetcher).toHaveBeenCalledWith(
      new URL("/api/v1/public/sitemap/", "https://django.example.test"),
      expect.objectContaining({
        cache: "no-store",
        signal: expect.any(AbortSignal),
        headers: { Accept: "application/json", "X-Forwarded-Proto": "https" },
        redirect: "error",
      }),
    );
  });
  it("accepts the configured HTTP protocol in local development", async () => {
    const fetcher: typeof fetch = vi
      .fn()
      .mockResolvedValue(Response.json({ urls: ["http://site.example.test/blog/a"] }));
    const response = await getSitemapResponse(
      "http://site.example.test",
      "http://django.example.test",
      fetcher,
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("http://site.example.test/blog/a");
  });
  it("keeps muted body text above 4.5:1 on the main light surfaces", () => {
    const css = readFileSync("src/styles.css", "utf8");
    const foreground = colorToken(css, "muted-foreground");
    const backgrounds = ["background", "card", "secondary", "surface-mint"].map((token) =>
      colorToken(css, token),
    );
    expect(
      Math.min(...backgrounds.map((background) => contrastRatio(foreground, background))),
    ).toBeGreaterThanOrEqual(4.5);
  });
  it("accepts Arabic and Persian digits in a patient's mobile number", () => {
    const base = { firstName: "الف", lastName: "ب", demographics: {} };
    expect(validatePatientInput({ ...base, mobile: "٠٩١٢٣٤٥٦٧٨٩" } as never)).not.toHaveProperty(
      "mobile",
    );
    expect(validatePatientInput({ ...base, mobile: "۰۹۱۲ ۳۴۵ ۶۷۸۹" } as never)).not.toHaveProperty(
      "mobile",
    );
    expect(validatePatientInput({ ...base, mobile: "0912" } as never)).toHaveProperty("mobile");
  });
  it("builds absolute page addresses only from a valid configured site origin", () => {
    expect(siteOriginFrom("https://example.test/path?q=1")).toBe("https://example.test");
    expect(siteOriginFrom("http://localhost:3000/path")).toBe("http://localhost:3000");
    expect(siteOriginFrom("http://127.0.0.1:3000/path")).toBe("http://127.0.0.1:3000");
    expect(siteOriginFrom("http://[::1]:3000/path")).toBe("http://[::1]:3000");
    expect(siteOriginFrom("http://public.example.test")).toBe("");
    expect(siteOriginFrom("javascript:alert(1)")).toBe("");
    expect(siteOriginFrom(undefined)).toBe("");
    const head = publicHead("وبلاگ", "شرح", "/blog", "website", "https://example.test");
    expect(head.links).toEqual([{ rel: "canonical", href: "https://example.test/blog" }]);
    expect(head.meta).toContainEqual({ property: "og:url", content: "https://example.test/blog" });
    // og:url must be absolute, so it is left out when the origin is unknown.
    expect(
      publicHead("وبلاگ", "شرح", "/blog", "website", "").meta.some(
        (m) => "property" in m && m.property === "og:url",
      ),
    ).toBe(false);
  });
  it("renders Django SEO values into server head metadata", () => {
    const head = publicSeoHead(
      {
        title: "عنوان مدیریت‌شده",
        description: "شرح مدیریت‌شده",
        canonicalUrl: "https://example.test/managed",
        ogTitle: "عنوان اشتراک",
        ogDescription: "شرح اشتراک",
        ogImage: null,
        robots: "index, follow",
      },
      "عنوان پیش‌فرض",
      "شرح پیش‌فرض",
      "/fallback",
      "website",
      { url: "https://cdn.example.test/favicon.ico", alt: "" },
    );
    expect(head.meta).toContainEqual({ title: "عنوان مدیریت‌شده | روانچک" });
    expect(head.meta).toContainEqual({ name: "description", content: "شرح مدیریت‌شده" });
    expect(head.meta).toContainEqual({ property: "og:title", content: "عنوان اشتراک" });
    expect(head.meta).toContainEqual({ property: "og:description", content: "شرح اشتراک" });
    expect(head.links).toEqual([
      { rel: "canonical", href: "https://example.test/managed" },
      { rel: "icon", href: "https://cdn.example.test/favicon.ico" },
    ]);
  });
  it("keeps preview pages noindex and tests future indexable metadata only as an explicit local option", () => {
    const seo = {
      title: "عنوان",
      description: "شرح",
      canonicalUrl: null,
      ogTitle: null,
      ogDescription: null,
      ogImage: null,
      robots: "index,follow",
    };
    const preview = publicSeoHead(seo, "پیش‌فرض", "شرح پیش‌فرض", "/sample", "website", null, false);
    expect(preview.meta).toContainEqual({ name: "robots", content: "noindex,nofollow,noarchive" });

    const futureIndexable = publicSeoHead(
      seo,
      "پیش‌فرض",
      "شرح پیش‌فرض",
      "/sample",
      "website",
      null,
      true,
    );
    expect(futureIndexable.meta).toContainEqual({ name: "robots", content: "index,follow" });
    expect(robotsTxt(false, "https://ravancheck.ir")).toBe("User-agent: *\nDisallow: /\n");
    expect(robotsTxt(true, "https://ravancheck.ir")).toContain(
      "Sitemap: https://ravancheck.ir/sitemap.xml",
    );
    const disabled = disabledSitemapResponse();
    expect(disabled.status).toBe(404);
    expect(disabled.headers.get("cache-control")).toBe("no-store");
    expect(disabled.headers.get("x-robots-tag")).toContain("noindex");
  });
  it("gives every public page a canonical address", () => {
    for (const path of [
      "/",
      "/assessments",
      "/pricing",
      "/about",
      "/contact",
      "/blog",
      "/terms",
      "/privacy",
    ] as const) {
      const head = router.routesByPath[path].options.head?.({ params: {} } as never) as {
        links?: { rel: string; href: string }[];
      };
      expect(head.links?.[0], path).toMatchObject({ rel: "canonical" });
      expect(head.links?.[0]?.href.endsWith(path), path).toBe(true);
    }
  });
});
