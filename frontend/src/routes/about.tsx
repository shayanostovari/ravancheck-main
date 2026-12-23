import { createFileRoute } from "@tanstack/react-router";
import { AboutPageView } from "@/features/editorial/about";
import { publicSeoHead } from "@/lib/page-head";
import { editorialQueries } from "@/services/editorial-api";
import { publicContentQueryOptions } from "@/features/public/use-public-content";
import { requirePublished } from "@/lib/editorial-route-loader";

export const Route = createFileRoute("/about")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(publicContentQueryOptions()),
      requirePublished(context.queryClient.ensureQueryData(editorialQueries.about())),
    ]),
  head: ({ loaderData }) =>
    publicSeoHead(
      loaderData?.[1]?.seo,
      "درباره روانچک",
      "آشنایی با روانچک، هدف و شیوه کار آن برای روان‌شناسان و کلینیک‌ها.",
      "/about",
      "website",
      loaderData?.[0]?.site?.favicon,
    ),
  component: AboutPageView,
});
