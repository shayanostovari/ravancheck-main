export function robotsTxt(indexingEnabled: boolean, siteOrigin: string): string {
  if (!indexingEnabled) return "User-agent: *\nDisallow: /\n";
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /dashboard",
    "Disallow: /clinic",
    "Disallow: /assessment/",
    "Disallow: /login",
    "Disallow: /register",
    "Disallow: /forgot-password",
    "Disallow: /reset-password",
    ...(siteOrigin ? [`Sitemap: ${siteOrigin}/sitemap.xml`] : []),
    "",
  ].join("\n");
}

export function disabledSitemapResponse(): Response {
  return new Response("Sitemap is disabled for the noindex preview.\n", {
    status: 404,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow, noarchive",
    },
  });
}
