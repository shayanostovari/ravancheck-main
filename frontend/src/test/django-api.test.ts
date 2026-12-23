import { afterEach, describe, expect, it, vi } from "vitest";
import { createRequestSignal, djangoRequest } from "@/lib/django-api";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Django request transport", () => {
  it("marks internal SSR requests as HTTPS when Django SSL redirect is enabled", async () => {
    vi.stubGlobal("window", undefined);
    vi.stubEnv("VITE_API_BASE_URL", "");
    vi.stubEnv("DJANGO_ORIGIN", "http://backend:8000");
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ sections: [] }));
    vi.stubGlobal("fetch", fetchMock);

    await djangoRequest("/api/v1/public/about/");

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("http://backend:8000/api/v1/public/about/");
    expect(new Headers(init?.headers).get("x-forwarded-proto")).toBe("https");
    expect(init?.redirect).toBe("error");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("bounds Django request waits with a timeout signal", async () => {
    vi.stubGlobal("window", {});
    vi.stubEnv("VITE_API_BASE_URL", "");
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    await djangoRequest("/api/v1/public/content/");
    const [, init] = fetchMock.mock.calls[0]!;
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(init?.signal?.aborted).toBe(false);
  });

  it("aborts a stalled request at the configured timeout", async () => {
    const signal = createRequestSignal(undefined, 20);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(signal.aborted).toBe(true);
  });

  it.each([
    "/api/v1/public/contact/",
    "/api/v1/public/blog/",
    "/api/v1/public/articles/",
    "/api/v1/public/articles/staging-article/",
    "/api/v1/public/legal/privacy/",
    "/api/v1/public/legal/terms/",
  ])("uses the internal HTTPS proxy contract for public CMS route %s", async (path) => {
    vi.stubGlobal("window", undefined);
    vi.stubEnv("VITE_API_BASE_URL", "");
    vi.stubEnv("DJANGO_ORIGIN", "http://backend:8000");
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({}));
    vi.stubGlobal("fetch", fetchMock);

    await djangoRequest(path);

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`http://backend:8000${path}`);
    expect(new Headers(init?.headers).get("x-forwarded-proto")).toBe("https");
    expect(init?.redirect).toBe("error");
  });

  it("does not add the proxy scheme header to browser requests", async () => {
    vi.stubGlobal("window", {});
    vi.stubEnv("VITE_API_BASE_URL", "");
    vi.stubEnv("DJANGO_ORIGIN", "http://backend:8000");
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ sections: [] }));
    vi.stubGlobal("fetch", fetchMock);

    await djangoRequest("/api/v1/public/about/");

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/v1/public/about/");
    expect(new Headers(init?.headers).has("x-forwarded-proto")).toBe(false);
    expect(init?.redirect).toBeUndefined();
  });

  it("does not override proxy metadata for an explicitly configured API origin", async () => {
    vi.stubGlobal("window", undefined);
    vi.stubEnv("VITE_API_BASE_URL", "https://api.example.test");
    vi.stubEnv("DJANGO_ORIGIN", "http://backend:8000");
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ sections: [] }));
    vi.stubGlobal("fetch", fetchMock);

    await djangoRequest("/api/v1/public/about/");

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.example.test/api/v1/public/about/");
    expect(new Headers(init?.headers).has("x-forwarded-proto")).toBe(false);
    expect(init?.redirect).toBeUndefined();
  });
});
