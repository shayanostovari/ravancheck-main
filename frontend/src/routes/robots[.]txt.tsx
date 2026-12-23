import { createFileRoute } from "@tanstack/react-router";
import { publicIndexingEnabled, siteOrigin } from "@/config/site";
import { robotsTxt } from "@/lib/indexing-policy";

export const Route = createFileRoute("/robots.txt")({
  component: () => null,
  server: {
    handlers: {
      GET: async () => {
        const text = robotsTxt(publicIndexingEnabled, siteOrigin);
        return new Response(text, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=300" } });
      },
    },
  },
});
