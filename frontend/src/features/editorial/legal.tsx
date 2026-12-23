import { useQuery } from "@tanstack/react-query";
import { Download, ListTree } from "lucide-react";
import { PublicLayout } from "@/components/layouts/public-layout";
import { ContentEmpty } from "@/features/public/content-state";
import { RichText } from "@/features/content/rich-text";
import { editorialQueries } from "@/services/editorial-api";
import type { LegalDocument, LegalKind } from "@/types/editorial";
import { EditorialPreviewPanel, faNumber, formatDate, QueryState } from "./ui";
import { useSeo } from "./seo";

function Contents({ doc }: { doc: LegalDocument }) {
  return (
    <ol>
      {doc.sections.map((s, i) => (
        <li key={s.id}>
          <a href={`#${s.anchor}`}>
            <span aria-hidden>{faNumber(i + 1)}.</span> {s.title}
          </a>
        </li>
      ))}
    </ol>
  );
}

export function LegalContent({ doc }: { doc: LegalDocument }) {
  const effective = formatDate(doc.effectiveDate);
  const updated = formatDate(doc.updatedAt);
  const withContents = doc.sections.length >= 3;
  return (
    <article className="ed-legal">
      <header className="page-width interior-heading">
        <div className="intro-panel ed-legal-head">
          <div className="min-w-0">
            <h1 className="section-heading break-words">{doc.title}</h1>
            {doc.intro && <p className="section-description max-w-2xl">{doc.intro}</p>}
          </div>
          {(doc.version || effective || updated) && (
            <dl className="ed-legal-meta">
              {doc.version && (
                <div>
                  <dt>نسخه سند</dt>
                  <dd>{doc.version}</dd>
                </div>
              )}
              {effective && (
                <div>
                  <dt>تاریخ اجرا</dt>
                  <dd>
                    <time dateTime={doc.effectiveDate ?? undefined}>{effective}</time>
                  </dd>
                </div>
              )}
              {updated && (
                <div>
                  <dt>آخرین به‌روزرسانی</dt>
                  <dd>
                    <time dateTime={doc.updatedAt ?? undefined}>{updated}</time>
                  </dd>
                </div>
              )}
            </dl>
          )}
        </div>
      </header>
      {!doc.sections.length ? (
        <ContentEmpty
          title="متن این سند هنوز منتشر نشده است"
          text="این صفحه پس از ثبت متن نهایی تکمیل می‌شود."
        />
      ) : (
        <div
          className={`page-width ed-article-layout pb-20 ${withContents ? "" : "ed-article-single"}`}
        >
          {withContents && (
            <>
              <details className="ed-toc ed-toc-mobile">
                <summary>
                  <ListTree aria-hidden />
                  فهرست بخش‌ها
                </summary>
                <Contents doc={doc} />
              </details>
              <nav className="ed-toc ed-toc-desktop" aria-label="فهرست بخش‌ها">
                <strong>فهرست بخش‌ها</strong>
                <Contents doc={doc} />
              </nav>
            </>
          )}
          <div className="ed-legal-body min-w-0">
            {doc.sections.map((s, i) => (
              <section key={s.id} aria-labelledby={s.anchor}>
                <h2 id={s.anchor} tabIndex={-1}>
                  <span aria-hidden>{faNumber(i + 1)}.</span> {s.title}
                </h2>
                <RichText blocks={s.body} className="ed-prose" />
                {s.subsections.map((sub, j) => (
                  <div key={sub.id} className="ed-legal-sub">
                    <h3 id={sub.anchor} tabIndex={-1}>
                      <span aria-hidden>
                        {faNumber(i + 1)}.{faNumber(j + 1)}
                      </span>{" "}
                      {sub.title}
                    </h3>
                    <RichText blocks={sub.body} className="ed-prose" />
                  </div>
                ))}
              </section>
            ))}
            {doc.contactNote && (
              <aside className="rt-callout rt-callout-info" role="note">
                <div>
                  <strong>ارتباط با ما</strong>
                  <p>{doc.contactNote}</p>
                </div>
              </aside>
            )}
            {doc.attachment && (
              <a
                className="ed-download"
                href={doc.attachment.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Download aria-hidden />
                {doc.attachment.label}
              </a>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

export function LegalPageView({ kind }: { kind: LegalKind }) {
  const query = useQuery(editorialQueries.legal(kind));
  useSeo(query.data?.seo, query.data?.title ?? null);
  return (
    <PublicLayout>
      <QueryState query={query}>{(doc) => <LegalContent doc={doc} />}</QueryState>
      <EditorialPreviewPanel area="legal" />
    </PublicLayout>
  );
}
