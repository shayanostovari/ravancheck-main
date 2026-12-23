import { afterEach, describe, expect, it, vi } from "vitest";
import { createApiConfig } from "@/config/api";
import { requestPublicContent } from "@/services/public-api";
import { publicPreview } from "@/mocks/public-content";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
describe("Development fixtures boundary", () => {
  it("never enables mocks in production even if the flag is true", () => {
    expect(createApiConfig(false, "true", "", "").useMocks).toBe(false);
  });
  it("requires an explicit true flag in development", () => {
    expect(createApiConfig(true, undefined, "", "").useMocks).toBe(false);
    expect(createApiConfig(true, "true", "", "").useMocks).toBe(true);
  });
  it("propagates API errors rather than falling back to preview data", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 503 })));
    await expect(
      requestPublicContent({
        useMocks: false,
        baseUrl: "https://api.example.test",
        publicContentPath: "/owner-configured",
      }),
    ).rejects.toThrow();
  });
  it("requests published Django content from the same origin when no API host is configured", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(publicPreview), {
      status: 200,
      headers: { "content-type": "application/json" },
    }));
    vi.stubGlobal("fetch", fetchMock);
    await requestPublicContent({ useMocks: false, baseUrl: "", publicContentPath: "" });
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/public/content/", expect.objectContaining({
      headers: { Accept: "application/json" },
    }));
  });
  it("marks SSR requests to the internal Django origin as HTTPS for Django security middleware", async () => {
    vi.stubGlobal("window", undefined);
    vi.stubEnv("DJANGO_ORIGIN", "http://backend:8000");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(publicPreview), {
      status: 200,
      headers: { "content-type": "application/json" },
    }));
    vi.stubGlobal("fetch", fetchMock);

    await requestPublicContent({ useMocks: false, baseUrl: "", publicContentPath: "" });

    expect(fetchMock).toHaveBeenCalledWith("http://backend:8000/api/v1/public/content/", expect.objectContaining({
      headers: { Accept: "application/json", "X-Forwarded-Proto": "https" },
      signal: expect.any(AbortSignal),
    }));
  });
  it("does not invent prices for preview plans", () => {
    expect(publicPreview.plans).toHaveLength(5);
    expect(publicPreview.plans.every((p) => (p as { price: unknown }).price === null)).toBe(true);
  });
  it("does not convert unavailable question counts to zero", () => {
    expect(
      (publicPreview.assessments as { id: string; questionCount: number | null }[]).find(
        (a) => a.id === "cognitive-preview",
      )?.questionCount,
    ).toBeNull();
  });
});
