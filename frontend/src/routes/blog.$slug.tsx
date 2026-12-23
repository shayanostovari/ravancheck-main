import { createFileRoute } from "@tanstack/react-router";
import { ArticlePageView } from "@/features/editorial/article";
import { publicSeoHead } from "@/lib/page-head";
import { editorialQueries } from "@/services/editorial-api";
import { publicContentQueryOptions } from "@/features/public/use-public-content";
import { requirePublished } from "@/lib/editorial-route-loader";

export const Route = createFileRoute("/blog/$slug")({
  loader: ({ context, params }) =>
    Promise.all([
      context.queryClient.ensureQueryData(publicContentQueryOptions()),
      requirePublished(context.queryClient.ensureQueryData(editorialQueries.article(params.slug))),
    ]),
  head: ({ params, loaderData }) =>
    publicSeoHead(
      loaderData?.[1]?.seo,
      loaderData?.[1]?.title ?? "مقاله وبلاگ",
      loaderData?.[1]?.summary ?? "مقاله‌ای از وبلاگ روانچک.",
      `/blog/${params.slug}`,
      "article",
      loaderData?.[0]?.site?.favicon,
    ),
  component: ArticlePageView,
});
