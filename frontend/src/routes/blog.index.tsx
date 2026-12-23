import { createFileRoute, stripSearchParams, type SearchSchemaInput } from "@tanstack/react-router";
import { BlogPageView } from "@/features/editorial/blog";
import { pageNumber, text } from "@/features/workspace/search";
import { publicSeoHead } from "@/lib/page-head";
import { editorialQueries } from "@/services/editorial-api";
import { publicContentQueryOptions } from "@/features/public/use-public-content";
import { requirePublished } from "@/lib/editorial-route-loader";

export const Route = createFileRoute("/blog/")({
  validateSearch: (
    s: { q?: string; category?: string; featured?: boolean; page?: number } & SearchSchemaInput,
  ) => ({
    q: text(s.q),
    category: text(s.category),
    featured: s.featured === true,
    page: pageNumber(s.page),
  }),
  // Default values stay out of the address so article lists have clean, shareable links.
  search: { middlewares: [stripSearchParams({ q: "", category: "", featured: false, page: 1 })] },
  loaderDeps: ({ search }) => ({
    q: search.q,
    category: search.category,
    featured: search.featured,
    page: search.page,
  }),
  loader: ({ context, deps }) =>
    Promise.all([
      context.queryClient.ensureQueryData(publicContentQueryOptions()),
      requirePublished(context.queryClient.ensureQueryData(editorialQueries.blog())),
      context.queryClient.ensureQueryData(
        editorialQueries.articles({
          search: deps.q,
          category: deps.category,
          featured: deps.featured,
          page: deps.page,
        }),
      ),
    ]),
  head: ({ loaderData }) =>
    publicSeoHead(
      loaderData?.[1]?.seo,
      "وبلاگ روانچک",
      "یادداشت‌ها و مقاله‌های روانچک برای روان‌شناسان و کلینیک‌های روان‌شناسی.",
      "/blog",
      "website",
      loaderData?.[0]?.site?.favicon,
    ),
  component: BlogPageView,
});
