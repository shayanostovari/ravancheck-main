import { createFileRoute } from "@tanstack/react-router";
import { PublicLayout } from "@/components/layouts/public-layout";
import { usePublicContent } from "@/features/public/use-public-content";
import { ContentLoading, ContentError } from "@/features/public/content-state";
import { HomeSections } from "@/features/content/home-sections";
import { publicSeoHead } from "@/lib/page-head";
import { publicContentQueryOptions } from "@/features/public/use-public-content";

export const Route = createFileRoute("/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(publicContentQueryOptions()),
  head: ({ loaderData }) =>
    publicSeoHead(
      loaderData?.homepage?.seo,
      "ارزیابی روان‌شناختی حرفه‌ای",
      "روانچک؛ پلتفرم ارزیابی روان‌شناختی، پرونده مراجعین و گزارش‌های حرفه‌ای برای روان‌شناسان و کلینیک‌ها.",
      "/",
      "website",
      loaderData?.site?.favicon,
    ),
  component: Index,
});

function Index() {
  const query = usePublicContent();
  const content = query.data;
  return (
    <PublicLayout>
      {query.isError ? (
        <ContentError error={query.error} retry={() => void query.refetch()} />
      ) : !content ? (
        <ContentLoading />
      ) : (
        <>
          <HomeSections content={content} />
        </>
      )}
    </PublicLayout>
  );
}
