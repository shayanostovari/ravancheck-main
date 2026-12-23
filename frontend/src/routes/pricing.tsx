import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, ArrowLeft, Minus, Plus } from "lucide-react";
import { PlanPrice } from "@/features/public/plan-price";
import { PublicLayout } from "@/components/layouts/public-layout";
import { Button } from "@/components/ui/button";
import { usePublicContent } from "@/features/public/use-public-content";
import { ContentLoading, ContentError, ContentEmpty } from "@/features/public/content-state";
import { publicSeoHead } from "@/lib/page-head";
import { publicContentQueryOptions } from "@/features/public/use-public-content";
export const Route = createFileRoute("/pricing")({
  loader: ({ context }) => context.queryClient.ensureQueryData(publicContentQueryOptions()),
  head: ({ loaderData }) =>
    publicSeoHead(
      loaderData?.pages?.pricing?.seo,
      "اشتراک‌های روانچک",
      "اشتراک‌های فردی و کلینیکی روانچک برای ارزیابی‌های روان‌شناختی حرفه‌ای.",
      "/pricing",
      "website",
      loaderData?.site?.favicon,
    ),
  component: Pricing,
});
function Pricing() {
  const query = usePublicContent();
  const page = query.data?.pages.pricing;
  return (
    <PublicLayout>
      {page && (
        <div className="page-width interior-heading text-center">
          {page.eyebrow && <p className="text-primary text-xs mb-4">{page.eyebrow}</p>}
          <h1 className="section-heading break-words">{page.title}</h1>
          {page.description && <p className="section-description">{page.description}</p>}
        </div>
      )}
      {query.isError ? (
        <ContentError error={query.error} retry={() => void query.refetch()} />
      ) : !query.data ? (
        <ContentLoading />
      ) : !query.data.plans.length ? (
        <div className="page-width pb-20">
          <ContentEmpty
            title="اشتراکی در دسترس نیست"
            text="اطلاعات اشتراک‌ها به‌زودی ارائه می‌شود."
          />
          {page?.note && (
            <p className="text-center text-xs text-muted-foreground mt-8">{page.note}</p>
          )}
          {page && page.faqs.length > 0 && (
            <section className="mt-24 max-w-3xl mx-auto" aria-labelledby="faq-heading">
              <div className="text-center mb-10">
                {page.faqEyebrow && (
                  <div className="eyebrow mb-3 justify-center">{page.faqEyebrow}</div>
                )}
                {page.faqTitle && (
                  <h2 id="faq-heading" className="section-heading">
                    {page.faqTitle}
                  </h2>
                )}
              </div>
              <div className="faq-list">
                {page.faqs.map((faq) => (
                  <details key={faq.id} className="faq-item">
                    <summary>
                      {faq.question}
                      <Plus className="faq-open" />
                      <Minus className="faq-close" />
                    </summary>
                    <p>{faq.answer}</p>
                  </details>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="page-width pb-20">
          <div className="pricing-grid">
            {query.data.plans.map((plan) => (
              <article key={plan.id} className={`price-card ${plan.recommended ? "featured" : ""}`}>
                {plan.promotionalLabel && (
                  <span className="plan-badge">{plan.promotionalLabel}</span>
                )}
                <p className="text-xs text-primary mb-3">{plan.name}</p>
                <h2 className="text-2xl font-semibold">{plan.durationLabel}</h2>
                <p className="text-xs text-muted-foreground mt-4 min-h-10">{plan.description}</p>
                <div className="border-y py-5 my-5">
                  <PlanPrice value={plan.price} />
                </div>
                <ul className="space-y-4 mb-7">
                  {plan.features.map((f, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs leading-6">
                      <Check className="size-4 shrink-0 mt-1 text-primary" />
                      {f}
                    </li>
                  ))}
                </ul>
                <Button
                  asChild
                  variant={plan.recommended ? "brand" : "soft"}
                  className="w-full mt-auto"
                >
                  <Link to="/login">
                    اطلاعات حساب
                    <ArrowLeft />
                  </Link>
                </Button>
                {!plan.available && (
                  <p className="text-[10px] text-muted-foreground text-center mt-4">
                    خرید در حال حاضر در دسترس نیست
                  </p>
                )}
              </article>
            ))}
          </div>
          {page?.note && (
            <p className="text-center text-xs text-muted-foreground mt-8">{page.note}</p>
          )}
          {page?.comparison && page.comparison.rows.length > 0 && (
            <section className="mt-24" aria-labelledby="compare-heading">
              <div className="text-center mb-10">
                {page.comparison.eyebrow && (
                  <div className="eyebrow mb-3 justify-center">{page.comparison.eyebrow}</div>
                )}
                <h2 id="compare-heading" className="section-heading">
                  {page.comparison.title}
                </h2>
              </div>
              <div className="compare-table">
                <div className="compare-row compare-head">
                  <span>امکان</span>
                  {page.comparison.columns.map((c) => (
                    <span key={c.id}>{c.label}</span>
                  ))}
                </div>
                {page.comparison.rows.map((row) => (
                  <div className="compare-row" key={row.id}>
                    <span>{row.label}</span>
                    {page.comparison!.columns.map((c) => (
                      <Cell key={c.id} value={row.values[c.id] ?? null} />
                    ))}
                  </div>
                ))}
              </div>
            </section>
          )}
          {page && page.faqs.length > 0 && (
            <section className="mt-24 max-w-3xl mx-auto" aria-labelledby="faq-heading">
              <div className="text-center mb-10">
                {page.faqEyebrow && (
                  <div className="eyebrow mb-3 justify-center">{page.faqEyebrow}</div>
                )}
                {page.faqTitle && (
                  <h2 id="faq-heading" className="section-heading">
                    {page.faqTitle}
                  </h2>
                )}
              </div>
              <div className="faq-list">
                {page.faqs.map((faq) => (
                  <details key={faq.id} className="faq-item">
                    <summary>
                      {faq.question}
                      <Plus className="faq-open" />
                      <Minus className="faq-close" />
                    </summary>
                    <p>{faq.answer}</p>
                  </details>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </PublicLayout>
  );
}

function Cell({ value }: { value: boolean | string | null }) {
  if (value === null) return <span>—</span>;
  if (typeof value === "string") return <span>{value}</span>;
  return value ? (
    <span>
      <Check className="size-4 text-primary" aria-label="دارد" />
    </span>
  ) : (
    <span>
      <Minus className="size-4 text-muted-foreground" aria-label="ندارد" />
    </span>
  );
}
