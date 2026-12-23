import { useEffect, useState } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { PublicLayout } from "@/components/layouts/public-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ContentEmpty, ContentError } from "@/features/public/content-state";
import { ContentLink } from "@/features/content/links";
import { editorialQueries } from "@/services/editorial-api";
import type { BlogConfig } from "@/types/editorial";
import { ArticleCard, EditorialPreviewPanel, faNumber, QueryState } from "./ui";
import { useSeo } from "./seo";

const route = getRouteApi("/blog/");

/** Page numbers to show: first, last and the neighbours of the current page. */
export function pageWindow(page: number, pageCount: number): (number | "gap")[] {
  const wanted = [...new Set([1, page - 1, page, page + 1, pageCount])]
    .filter((n) => n >= 1 && n <= pageCount)
    .sort((a, b) => a - b);
  return wanted.flatMap((n, i) =>
    i > 0 && n - (wanted[i - 1] ?? 0) > 1 ? ["gap" as const, n] : [n],
  );
}

function Listing({ config }: { config: BlogConfig }) {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const [term, setTerm] = useState(search.q);
  // Keep the box in step with the address (back/forward, cleared filters).
  useEffect(() => setTerm(search.q), [search.q]);
  // Debounced: Django is asked once typing pauses, not on every key.
  useEffect(() => {
    if (term === search.q) return;
    const timer = setTimeout(
      () => void navigate({ search: (prev) => ({ ...prev, q: term, page: 1 }), replace: true }),
      350,
    );
    return () => clearTimeout(timer);
  }, [term, search.q, navigate]);

  const query = useQuery(
    editorialQueries.articles({
      search: search.q.trim(),
      category: search.category,
      featured: search.featured,
      page: search.page,
    }),
  );
  const filtered = !!search.q.trim() || !!search.category || search.featured;
  const data = query.data;
  const showFeatured =
    config.sections.featured && config.featured.length > 0 && !filtered && search.page === 1;
  const [lead, ...moreFeatured] = config.featured;
  const setFilter = (next: { category?: string; featured?: boolean }) =>
    void navigate({ search: (prev) => ({ ...prev, ...next, page: 1 }), resetScroll: false });
  const clear = () => {
    setTerm("");
    void navigate({
      search: { q: "", category: "", featured: false, page: 1 },
      resetScroll: false,
    });
  };

  return (
    <>
      {showFeatured && lead && (
        <section className="page-width ed-featured" aria-labelledby="featured-heading">
          <h2 id="featured-heading" className="ed-section-label">
            مقاله‌های منتخب
          </h2>
          <div className={moreFeatured.length ? "ed-featured-grid" : ""}>
            <ArticleCard article={lead} large />
            {moreFeatured.length > 0 && (
              <div className="ed-featured-side">
                {moreFeatured.map((a) => (
                  <ArticleCard key={a.id} article={a} />
                ))}
              </div>
            )}
          </div>
        </section>
      )}
      <section className="page-width pb-20" aria-labelledby="articles-heading">
        <h2 id="articles-heading" className="ed-section-label">
          همه مقاله‌ها
        </h2>
        <div className="ed-filters">
          {config.sections.categories && config.categories.length > 0 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="دسته‌بندی مقاله‌ها">
              <Button
                variant={!search.category ? "brand" : "soft"}
                aria-pressed={!search.category}
                onClick={() => setFilter({ category: "" })}
              >
                همه
              </Button>
              {config.categories.map((c) => (
                <Button
                  key={c.id}
                  variant={search.category === c.slug ? "brand" : "soft"}
                  aria-pressed={search.category === c.slug}
                  title={c.description ?? undefined}
                  onClick={() => setFilter({ category: c.slug })}
                >
                  {c.name}
                </Button>
              ))}
              {config.featured.length > 0 && (
                <Button
                  variant={search.featured ? "brand" : "soft"}
                  aria-pressed={search.featured}
                  onClick={() => setFilter({ featured: !search.featured })}
                >
                  فقط منتخب‌ها
                </Button>
              )}
            </div>
          )}
          {config.sections.search && (
            <div className="relative ed-search">
              <Search className="absolute right-3 top-3 size-4 text-muted-foreground" aria-hidden />
              <Input
                className="h-11 pr-10 pl-9 bg-card"
                type="search"
                aria-label="جست‌وجوی مقاله"
                placeholder="جست‌وجو در مقاله‌ها…"
                value={term}
                maxLength={80}
                onChange={(e) => setTerm(e.target.value)}
              />
              {term && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute left-1 top-1"
                  aria-label="پاک کردن جست‌وجو"
                  onClick={() => setTerm("")}
                >
                  <X />
                </Button>
              )}
            </div>
          )}
        </div>
        {query.isError ? (
          <ContentError error={query.error} retry={() => void query.refetch()} />
        ) : !data ? (
          <div className="ed-grid" role="status" aria-label="در حال دریافت مقاله‌ها">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-80 w-full rounded-3xl" />
            ))}
          </div>
        ) : (
          <>
            <div className="ed-result-line">
              <p aria-live="polite">{faNumber(data.total)} مقاله</p>
              {filtered && (
                <Button variant="link" size="sm" onClick={clear}>
                  <X />
                  حذف فیلترها
                </Button>
              )}
            </div>
            {data.items.length ? (
              <div className={`ed-grid ${query.isPlaceholderData ? "opacity-60" : ""}`}>
                {data.items.map((a) => (
                  <ArticleCard key={a.id} article={a} />
                ))}
              </div>
            ) : filtered ? (
              <ContentEmpty
                title="مقاله‌ای با این مشخصات پیدا نشد"
                text="عبارت یا دسته‌بندی دیگری را امتحان کنید."
              />
            ) : (
              <ContentEmpty
                title="هنوز مقاله‌ای منتشر نشده است"
                text="مقاله‌های روانچک به‌زودی در این صفحه قرار می‌گیرند."
              />
            )}
            {data.pageCount > 1 && (
              <nav className="ed-pagination" aria-label="صفحه‌بندی مقاله‌ها">
                <route.Link
                  search={(prev) => ({ ...prev, page: data.page - 1 })}
                  disabled={data.page <= 1}
                  aria-label="صفحه قبل"
                >
                  <ChevronRight aria-hidden />
                </route.Link>
                {pageWindow(data.page, data.pageCount).map((n, i) =>
                  n === "gap" ? (
                    <span key={`gap-${i}`} aria-hidden>
                      …
                    </span>
                  ) : (
                    <route.Link
                      key={n}
                      search={(prev) => ({ ...prev, page: n })}
                      aria-current={n === data.page ? "page" : undefined}
                      aria-label={`صفحه ${faNumber(n)}`}
                    >
                      {faNumber(n)}
                    </route.Link>
                  ),
                )}
                <route.Link
                  search={(prev) => ({ ...prev, page: data.page + 1 })}
                  disabled={data.page >= data.pageCount}
                  aria-label="صفحه بعد"
                >
                  <ChevronLeft aria-hidden />
                </route.Link>
              </nav>
            )}
          </>
        )}
      </section>
      {config.sections.cta && config.cta && (
        <section className="page-width pb-20">
          <div className="closing-card">
            <div className="min-w-0">
              <h2 className="break-words">{config.cta.title}</h2>
              {config.cta.description && <p>{config.cta.description}</p>}
            </div>
            {config.cta.action && (
              <Button asChild variant="mint" size="comfortable">
                <ContentLink destination={config.cta.action.destination}>
                  {config.cta.action.label}
                  <ArrowLeft />
                </ContentLink>
              </Button>
            )}
          </div>
        </section>
      )}
    </>
  );
}

export function BlogPageView() {
  const query = useQuery(editorialQueries.blog());
  useSeo(query.data?.seo);
  return (
    <PublicLayout>
      <QueryState query={query}>
        {(config) => (
          <>
            <div className="page-width interior-heading">
              <div className="intro-panel">
                <div className="min-w-0">
                  {config.hero.eyebrow && <div className="eyebrow mb-3">{config.hero.eyebrow}</div>}
                  <h1 className="section-heading break-words">{config.hero.title}</h1>
                  {config.hero.description && (
                    <p className="section-description max-w-xl">{config.hero.description}</p>
                  )}
                </div>
              </div>
            </div>
            <Listing config={config} />
          </>
        )}
      </QueryState>
      <EditorialPreviewPanel area="blog" articles />
    </PublicLayout>
  );
}
