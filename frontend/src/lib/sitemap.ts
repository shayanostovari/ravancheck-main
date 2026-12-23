function unavailable(message: string) {
  return new Response(message, {
    status: 503,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/** Fetch the Django-managed public sitemap and keep only URLs on the configured site origin. */
export async function getSitemapResponse(
  siteOrigin: string,
  djangoOrigin: string | undefined,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  if (!siteOrigin || !djangoOrigin) return unavailable("Sitemap is not configured.\n");

  try {
    const configuredSite = new URL(siteOrigin);
    if (!/^https?:$/.test(configuredSite.protocol))
      return unavailable("Sitemap is not configured.\n");
    const origin = configuredSite.origin;
    const headers: Record<string, string> = { Accept: "application/json" };
    if (configuredSite.protocol === "https:") headers["X-Forwarded-Proto"] = "https";
    const response = await fetcher(new URL("/api/v1/public/sitemap/", djangoOrigin), {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
      ...(configuredSite.protocol === "https:" ? { redirect: "error" } : {}),
    });
    if (!response.ok) throw new Error("sitemap unavailable");
    const payload: unknown = await response.json();
    if (
      !payload ||
      typeof payload !== "object" ||
      !("urls" in payload) ||
      !Array.isArray(payload.urls)
    )
      throw new Error("invalid sitemap response");

    const urls = payload.urls.filter((url): url is string => {
      if (typeof url !== "string") return false;
      try {
        const parsed = new URL(url);
        return parsed.origin === origin && parsed.protocol === configuredSite.protocol;
      } catch {
        return false;
      }
    });
    const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls
      .map((url) => `<url><loc>${escapeXml(url)}</loc></url>`)
      .join("")}</urlset>`;
    return new Response(xml, {
      headers: {
        "content-type": "application/xml; charset=utf-8",
        "cache-control": "public, max-age=300, stale-while-revalidate=600",
      },
    });
  } catch {
    return unavailable("Sitemap temporarily unavailable.\n");
  }
}
