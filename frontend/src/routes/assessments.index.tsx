import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Search, X } from "lucide-react";
import { PublicLayout } from "@/components/layouts/public-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePublicContent } from "@/features/public/use-public-content";
import { ContentLoading, ContentError, ContentEmpty } from "@/features/public/content-state";
import { AssessmentCard } from "@/features/public/assessment-card";
import { publicSeoHead } from "@/lib/page-head";
import { publicContentQueryOptions } from "@/features/public/use-public-content";
export const Route = createFileRoute("/assessments/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(publicContentQueryOptions()),
  head: ({ loaderData }) =>
    publicSeoHead(
      loaderData?.pages?.assessments?.seo,
      "بانک آزمون‌های روان‌شناختی",
      "جست‌وجو و بررسی ابزارهای ارزیابی روان‌شناختی در بانک آزمون‌های روانچک.",
      "/assessments",
      "website",
      loaderData?.site?.favicon,
    ),
  component: Catalog,
});
function Catalog() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const query = usePublicContent();
  const data = query.data;
  const normalized = search.trim().toLocaleLowerCase().replaceAll("ي", "ی").replaceAll("ك", "ک");
  const results = data?.assessments.filter(
    (a) =>
      (category === "all" || a.categoryId === category) &&
      `${a.title} ${a.code}`.toLocaleLowerCase().includes(normalized),
  );
  return (
    <PublicLayout>
      <div className="page-width interior-heading">
        <div className="intro-panel">
          <div className="min-w-0">
            {data?.pages.assessments.eyebrow && (
              <div className="eyebrow mb-3">{data.pages.assessments.eyebrow}</div>
            )}
            {data && (
              <h1 className="section-heading break-words">{data.pages.assessments.title}</h1>
            )}
            {data?.pages.assessments.description && (
              <p className="section-description max-w-xl">{data.pages.assessments.description}</p>
            )}
          </div>
          {data && (
            <dl className="intro-stats">
              <div>
                <dt>آزمون</dt>
                <dd>{data.assessments.length.toLocaleString("fa-IR")}</dd>
              </div>
              <div>
                <dt>دسته‌بندی</dt>
                <dd>{data.categories.length.toLocaleString("fa-IR")}</dd>
              </div>
            </dl>
          )}
        </div>
      </div>
      {query.isError ? (
        <ContentError error={query.error} retry={() => void query.refetch()} />
      ) : !data ? (
        <ContentLoading />
      ) : (
        <div className="page-width pb-20">
          <div className="filter-layout">
            <div className="flex flex-wrap gap-2" aria-label="دسته‌بندی آزمون‌ها">
              <Button
                variant={category === "all" ? "brand" : "soft"}
                aria-pressed={category === "all"}
                onClick={() => setCategory("all")}
              >
                همه آزمون‌ها
              </Button>
              {data.categories.map((c) => (
                <Button
                  key={c.id}
                  variant={category === c.id ? "brand" : "soft"}
                  aria-pressed={category === c.id}
                  onClick={() => setCategory(c.id)}
                >
                  {c.name}
                </Button>
              ))}
            </div>
            <div className="relative min-w-56">
              <Search className="absolute right-3 top-3 size-4 text-muted-foreground" />
              <Input
                className="h-11 pr-10 pl-9 bg-card"
                aria-label="جست‌وجوی آزمون"
                placeholder="نام آزمون یا کد آن..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute left-1 top-1"
                  aria-label="پاک کردن جست‌وجو"
                  onClick={() => setSearch("")}
                >
                  <X />
                </Button>
              )}
            </div>
          </div>
          <p className="text-xs text-muted-foreground mb-5" aria-live="polite">
            {results?.length.toLocaleString("fa-IR")} آزمون
          </p>
          {results?.length ? (
            <div className="assessment-grid">
              {results.map((a) => (
                <AssessmentCard
                  key={a.id}
                  assessment={a}
                  category={data.categories.find((c) => c.id === a.categoryId)?.name ?? ""}
                />
              ))}
            </div>
          ) : (
            <ContentEmpty />
          )}
        </div>
      )}
    </PublicLayout>
  );
}
