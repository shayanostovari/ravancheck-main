import { useEffect, useState } from "react";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, ChevronLeft, Link2, ListTree, Share2 } from "lucide-react";
import { PublicLayout } from "@/components/layouts/public-layout";
import { Button } from "@/components/ui/button";
import { ContentEmpty, ContentError, ContentLoading } from "@/features/public/content-state";
import { ContentImage } from "@/features/content/media";
import { RichText } from "@/features/content/rich-text";
import { editorialQueries } from "@/services/editorial-api";
import { EditorialApiError, type ArticleDetail } from "@/types/editorial";
import {
  ArticleCard,
  ArticleMeta,
  EditorialPreviewPanel,
  formatDate,
  MediaPlaceholder,
} from "./ui";
import { useSeo } from "./seo";

const route = getRouteApi("/blog/$slug");

function TocList({ toc }: { toc: ArticleDetail["toc"] }) {
  return (
    <ol>
      {toc.map((item) => (
        <li key={item.id} className={item.level === 3 ? "ed-toc-sub" : ""}>
          <a href={`#${item.id}`}>{item.text}</a>
        </li>
      ))}
    </ol>
  );
}

function Share({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);
  const [native, setNative] = useState(false);
  useEffect(() => setNative(typeof navigator.share === "function"), []);
  const [failed, setFailed] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };
  return (
    <div className="ed-share">
      <span>هم‌رسانی</span>
      <Button variant="soft" size="sm" onClick={() => void copy()}>
        {copied ? <Check aria-hidden /> : <Link2 aria-hidden />}
        کپی پیوند
      </Button>
      {native && (
        <Button
          variant="soft"
          size="sm"
          onClick={() =>
            void navigator.share({ title, url: window.location.href }).catch(() => undefined)
          }
        >
          <Share2 aria-hidden />
          ارسال
        </Button>
      )}
      <span role="status" className="ed-share-status">
        {copied ? "پیوند کپی شد." : failed ? "کپی پیوند ممکن نشد." : ""}
      </span>
    </div>
  );
}

export function ArticleContent({ article }: { article: ArticleDetail }) {
  const updated = formatDate(article.updatedAt);
  return (
    <article className="ed-article">
      <header className="page-width ed-article-header">
        <nav aria-label="مسیر صفحه" className="ed-breadcrumb">
          <Link to="/">خانه</Link>
          <ChevronLeft aria-hidden />
          <Link to="/blog" search={{ q: "", category: "", featured: false, page: 1 }}>
            وبلاگ
          </Link>
          {article.category && (
            <>
              <ChevronLeft aria-hidden />
              <Link
                to="/blog"
                search={{ q: "", category: article.category.slug, featured: false, page: 1 }}
              >
                {article.category.name}
              </Link>
            </>
          )}
        </nav>
        <h1 className="break-words">{article.title}</h1>
        {article.subtitle && <p className="ed-article-subtitle">{article.subtitle}</p>}
        <div className="ed-article-byline">
          {article.author && (
            <div className="ed-author">
              <ContentImage
                media={article.author.avatar}
                className="ed-avatar"
                fallback={
                  <span className="ed-avatar" aria-hidden>
                    {article.author.name.slice(0, 1)}
                  </span>
                }
              />
              <div className="min-w-0">
                <strong>{article.author.name}</strong>
                {article.author.role && <small>{article.author.role}</small>}
              </div>
            </div>
          )}
          <div>
            <ArticleMeta article={{ ...article, author: null }} />
            {updated && (
              <p className="ed-updated">
                به‌روزرسانی: <time dateTime={article.updatedAt ?? undefined}>{updated}</time>
              </p>
            )}
          </div>
        </div>
        <div className="ed-article-cover">
          <ContentImage
            media={article.cover}
            eager
            fallback={<MediaPlaceholder label="تصویر مقاله موجود نیست" />}
          />
        </div>
      </header>
      <div
        className={`page-width ed-article-layout ${article.toc.length ? "" : "ed-article-single"}`}
      >
        {article.toc.length > 0 && (
          <>
            <details className="ed-toc ed-toc-mobile">
              <summary>
                <ListTree aria-hidden />
                فهرست مطالب
              </summary>
              <TocList toc={article.toc} />
            </details>
            <nav className="ed-toc ed-toc-desktop" aria-label="فهرست مطالب">
              <strong>فهرست مطالب</strong>
              <TocList toc={article.toc} />
            </nav>
          </>
        )}
        <div className="ed-article-body min-w-0">
          {article.body.length ? (
            <RichText blocks={article.body} className="ed-prose" />
          ) : (
            <ContentEmpty title="متن این مقاله در دسترس نیست" text="لطفاً بعداً دوباره سر بزنید." />
          )}
          {article.tags.length > 0 && (
            <ul className="ed-tags" aria-label="برچسب‌ها">
              {article.tags.map((tag) => (
                <li key={tag}>{tag}</li>
              ))}
            </ul>
          )}
          {article.shareable && <Share title={article.title} />}
          {(article.previous || article.next) && (
            <nav className="ed-neighbours" aria-label="مقاله قبلی و بعدی">
              {article.previous ? (
                <Link to="/blog/$slug" params={{ slug: article.previous.slug }}>
                  <small>
                    <ArrowRight aria-hidden />
                    مقاله قبلی
                  </small>
                  <span>{article.previous.title}</span>
                </Link>
              ) : (
                <span />
              )}
              {article.next && (
                <Link
                  to="/blog/$slug"
                  params={{ slug: article.next.slug }}
                  className="ed-neighbour-next"
                >
                  <small>
                    مقاله بعدی
                    <ArrowLeft aria-hidden />
                  </small>
                  <span>{article.next.title}</span>
                </Link>
              )}
            </nav>
          )}
          <Button asChild variant="link" className="mt-8 px-0">
            <Link to="/blog" search={{ q: "", category: "", featured: false, page: 1 }}>
              <ArrowRight />
              بازگشت به وبلاگ
            </Link>
          </Button>
        </div>
      </div>
      {article.related.length > 0 && (
        <section className="page-width ed-related" aria-labelledby="related-heading">
          <h2 id="related-heading" className="ed-section-label">
            مقاله‌های مرتبط
          </h2>
          <div className="ed-grid">
            {article.related.map((a) => (
              <ArticleCard key={a.id} article={a} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
}

export function ArticleNotFound() {
  return (
    <div className="page-width status-block ed-not-found">
      <p className="ed-code">۴۰۴</p>
      <h1 className="text-xl font-semibold mb-2">مقاله پیدا نشد</h1>
      <p className="text-sm text-muted-foreground mb-6">این مقاله وجود ندارد یا دیگر منتشر نیست.</p>
      <Button asChild variant="brand" size="comfortable">
        <Link to="/blog" search={{ q: "", category: "", featured: false, page: 1 }}>
          بازگشت به وبلاگ
        </Link>
      </Button>
    </div>
  );
}

export function ArticlePageView() {
  const { slug } = route.useParams();
  const query = useQuery(editorialQueries.article(slug));
  useSeo(query.data?.seo, query.data?.title ?? null);
  const missing = query.error instanceof EditorialApiError && query.error.kind === "notFound";
  return (
    <PublicLayout>
      {missing ? (
        <ArticleNotFound />
      ) : query.isError ? (
        <ContentError error={query.error} retry={() => void query.refetch()} />
      ) : !query.data ? (
        <ContentLoading />
      ) : (
        <ArticleContent article={query.data} />
      )}
      <EditorialPreviewPanel articles />
    </PublicLayout>
  );
}
