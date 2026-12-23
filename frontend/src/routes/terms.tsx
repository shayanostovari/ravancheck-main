import { createFileRoute } from "@tanstack/react-router";
import { LegalPageView } from "@/features/editorial/legal";
import { publicSeoHead } from "@/lib/page-head";
import { editorialQueries } from "@/services/editorial-api";
import { publicContentQueryOptions } from "@/features/public/use-public-content";
import { requirePublished } from "@/lib/editorial-route-loader";

export const Route = createFileRoute("/terms")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(publicContentQueryOptions()),
      requirePublished(context.queryClient.ensureQueryData(editorialQueries.legal("terms"))),
    ]),
  head: ({ loaderData }) =>
    publicSeoHead(
      loaderData?.[1]?.seo,
      "قوانین و شرایط استفاده",
      "قوانین و شرایط استفاده از روانچک.",
      "/terms",
      "website",
      loaderData?.[0]?.site?.favicon,
    ),
  component: () => <LegalPageView kind="terms" />,
});
