import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowRight, Image, Clock3, ListChecks } from "lucide-react";
import { PublicLayout } from "@/components/layouts/public-layout";
import { Button } from "@/components/ui/button";
import { usePublicContent } from "@/features/public/use-public-content";
import { ContentLoading, ContentError, ContentEmpty } from "@/features/public/content-state";
import { ContentImage } from "@/features/content/media";
import { publicSeoHead } from "@/lib/page-head";
import { publicContentQueryOptions } from "@/features/public/use-public-content";
export const Route = createFileRoute("/assessments/$id")({
  loader: async ({ context, params }) => {
    const content = await context.queryClient.ensureQueryData(publicContentQueryOptions());
    if (!content.assessments.some((assessment) => assessment.id === params.id)) throw notFound();
    return content;
  },
  head: ({ params, loaderData }) => {
    const assessment = loaderData?.assessments?.find((item) => item.id === params.id);
    return publicSeoHead(
      assessment?.seo,
      assessment?.title ?? "معرفی آزمون",
      assessment?.description ?? "معرفی ابزار ارزیابی، مشخصات و اطلاعات آزمون در روانچک.",
      `/assessments/${params.id}`,
      "website",
      loaderData?.site?.favicon,
    );
  },
  component: AssessmentDetail,
});
function AssessmentDetail() {
  const { id } = Route.useParams();
  const query = usePublicContent();
  const a = query.data?.assessments.find((item) => item.id === id);
  return (
    <PublicLayout>
      {query.isError ? (
        <ContentError error={query.error} retry={() => void query.refetch()} />
      ) : !query.data ? (
        <ContentLoading />
      ) : !a ? (
        <ContentEmpty
          title="این آزمون در دسترس نیست"
          text="برای مشاهده ابزارهای موجود، به بانک آزمون‌ها بازگردید."
        />
      ) : (
        <div className="page-width section-space">
          <Button asChild variant="link" className="mb-8">
            <Link to="/assessments">
              <ArrowRight />
              بازگشت به بانک آزمون‌ها
            </Link>
          </Button>
          <div className="grid gap-10 md:grid-cols-[1.4fr_1fr]">
            <div>
              <div className="eyebrow flex flex-wrap gap-2">
                <span>{query.data.categories.find((c) => c.id === a.categoryId)?.name}</span>
                {a.featured && <span>ویژه</span>}
              </div>
              <h1 className="section-heading mt-5 break-words">{a.title}</h1>
              <p className="text-primary my-4" dir="ltr">
                {a.code}
              </p>
              <p className="section-description">{a.description}</p>
              {!a.available && <p className="text-sm text-muted-foreground mt-3">این صفحه معرفی آزمون است؛ اجرای بالینی آن فعال نیست.</p>}
              <div className="assessment-meta">
                {a.questionCount !== null && (
                  <span>
                    <ListChecks />
                    {a.questionCount.toLocaleString("fa-IR")} سؤال
                  </span>
                )}
                {a.durationMinutes !== null && (
                  <span>
                    <Clock3 />
                    {a.durationMinutes.toLocaleString("fa-IR")} دقیقه
                  </span>
                )}
              </div>
              {a.targetPopulation && (
                <p className="text-sm text-muted-foreground mt-4">{a.targetPopulation}</p>
              )}
              <div className="mt-8 border-t pt-7">
                <h2 className="text-lg font-semibold mb-4">درباره این ابزار</h2>
                <p className="text-muted-foreground text-sm leading-8">{a.details}</p>
              </div>
              {a.instructions && (
                <div className="mt-8 border-t pt-7">
                  <h2 className="text-lg font-semibold mb-4">دستورالعمل مراجع</h2>
                  <p className="text-muted-foreground text-sm leading-8">{a.instructions}</p>
                </div>
              )}
              <Button asChild variant="brand" size="comfortable" className="mt-8">
                <Link to="/login">ورود برای مدیریت ارزیابی‌ها</Link>
              </Button>
            </div>
            <div className="bg-media rounded-t-full min-h-80 flex justify-center items-center overflow-hidden">
              <ContentImage
                media={a.image ? { ...a.image, alt: a.image.alt || a.title } : null}
                eager
                className="h-full w-full object-cover"
                fallback={
                  <div className="media-watermark">
                    <Image />
                    <span>تصویر آزمون</span>
                  </div>
                }
              />
            </div>
          </div>
        </div>
      )}
    </PublicLayout>
  );
}
