import { createFileRoute } from "@tanstack/react-router";
import { publicIndexingEnabled, siteOrigin } from "@/config/site";
import { disabledSitemapResponse } from "@/lib/indexing-policy";
import { getSitemapResponse } from "@/lib/sitemap";

export const Route = createFileRoute("/sitemap.xml")({
  component: () => null,
  server: {
    handlers: {
      GET: async () => {
        if (!publicIndexingEnabled) return disabledSitemapResponse();
        const djangoOrigin =
          typeof process !== "undefined" ? process.env["DJANGO_ORIGIN"] : undefined;
        return getSitemapResponse(siteOrigin, djangoOrigin);
      },
    },
  },
});
