import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { Clock3, Image, Star } from "lucide-react";
import { apiConfig } from "@/config/api";
import { ContentError, ContentLoading } from "@/features/public/content-state";
import { ContentImage } from "@/features/content/media";
import { editorialQueries } from "@/services/editorial-api";
import type { ArticleSummary } from "@/types/editorial";
import type { EditorialArea } from "@/mocks/editorial";

export const faNumber = (n: number) => n.toLocaleString("fa-IR");
/** Persian calendar date for a Django ISO date; unreadable values are simply not shown. */
export function formatDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("fa-IR", {
    calendar: "persian",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

/** Loading and error states shared by every editorial page; errors never show other content. */
export function QueryState<T>({
  query,
  children,
}: {
  query: UseQueryResult<T, Error>;
  children: (data: T) => ReactNode;
}) {
  if (query.isError) return <ContentError error={query.error} retry={() => void query.refetch()} />;
  if (!query.data) return <ContentLoading />;
  return <>{children(query.data)}</>;
}

export function MediaPlaceholder({ label = "جای تصویر" }: { label?: string }) {
  return (
    <div className="ed-placeholder" role="img" aria-label={label}>
      <Image aria-hidden />
    </div>
  );
}

export function ArticleMeta({ article }: { article: ArticleSummary }) {
  const date = formatDate(article.publishedAt);
  return (
    <div className="ed-meta">
      {article.author && <span>{article.author.name}</span>}
      {date && <time dateTime={article.publishedAt ?? undefined}>{date}</time>}
      {article.readingMinutes !== null && (
        <span>
          <Clock3 aria-hidden />
          {faNumber(article.readingMinutes)} دقیقه مطالعه
        </span>
      )}
    </div>
  );
}

export function ArticleCard({
  article,
  large,
  heading: Heading = "h3",
}: {
  article: ArticleSummary;
  large?: boolean;
  heading?: "h2" | "h3";
}) {
  return (
    <article className={`ed-card ${large ? "ed-card-large" : ""}`}>
      <div className="ed-card-cover">
        <ContentImage
          media={article.cover}
          eager={!!large}
          fallback={<MediaPlaceholder label="تصویر مقاله موجود نیست" />}
        />
        {article.featured && (
          <span className="ed-badge">
            <Star aria-hidden />
            منتخب
          </span>
        )}
      </div>
      <div className="ed-card-body">
        {article.category && <span className="ed-card-category">{article.category.name}</span>}
        <Heading className="ed-card-title">
          <Link to="/blog/$slug" params={{ slug: article.slug }}>
            {article.title}
          </Link>
        </Heading>
        {article.summary && <p className="ed-card-summary">{article.summary}</p>}
        <ArticleMeta article={article} />
      </div>
    </article>
  );
}

/** Development-only switcher for the synthetic fixtures; absent from production builds' pages. */
export function EditorialPreviewPanel({
  area,
  articles,
}: {
  area?: EditorialArea;
  articles?: boolean;
}) {
  const client = useQueryClient();
  const [mocks, setMocks] = useState<typeof import("@/mocks/editorial") | null>(null);
  const [, refresh] = useState(0);
  useEffect(() => {
    if (import.meta.env.DEV && apiConfig.useMocks) void import("@/mocks/editorial").then(setMocks);
  }, []);
  if (!mocks) return null;
  return (
    <details className="ed-preview page-width">
      <summary>نسخه نمایشی — سناریوهای ساختگی</summary>
      <p>
        این بخش فقط در حالت توسعه دیده می‌شود. همه محتوا ساختگی است و چیزی ذخیره یا ارسال نمی‌شود.
      </p>
      {area && (
        <ul>
          {mocks.EDITORIAL_SCENARIOS[area].map(([key, label]) => (
            <li key={key}>
              <button
                type="button"
                aria-pressed={mocks.editorialScenario(area) === key}
                onClick={() => {
                  mocks.setEditorialScenario(area, key);
                  refresh((n) => n + 1);
                  void client.invalidateQueries({ queryKey: editorialQueries.root });
                }}
              >
                {label}
              </button>
            </li>
          ))}
        </ul>
      )}
      {articles && (
        <ul>
          {mocks.PREVIEW_ARTICLE_LINKS.map(([slug, label]) => (
            <li key={slug}>
              <Link to="/blog/$slug" params={{ slug }}>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
