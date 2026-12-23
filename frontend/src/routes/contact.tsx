import { createFileRoute } from "@tanstack/react-router";
import { ContactPageView } from "@/features/editorial/contact";
import { publicSeoHead } from "@/lib/page-head";
import { editorialQueries } from "@/services/editorial-api";
import { publicContentQueryOptions } from "@/features/public/use-public-content";
import { requirePublished } from "@/lib/editorial-route-loader";

export const Route = createFileRoute("/contact")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(publicContentQueryOptions()),
      requirePublished(context.queryClient.ensureQueryData(editorialQueries.contact())),
    ]),
  head: ({ loaderData }) =>
    publicSeoHead(
      loaderData?.[1]?.seo,
      "تماس با روانچک",
      "راه‌های ارتباط با روانچک و ارسال پیام.",
      "/contact",
      "website",
      loaderData?.[0]?.site?.favicon,
    ),
  component: ContactPageView,
});
