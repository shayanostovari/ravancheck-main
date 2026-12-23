import type { ComponentType } from "react";
import { ArrowLeft, ArrowUpLeft, ClipboardList, Image, Sparkles } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { AssessmentCard } from "@/features/public/assessment-card";
import { PlanPrice } from "@/features/public/plan-price";
import { ContentLink } from "@/features/content/links";
import { ContentImage } from "@/features/content/media";
import { contentIcon } from "@/features/content/icons";
import type { PublicContent, ResolvedSection } from "@/types/public";

type SectionProps = { section: ResolvedSection; content: PublicContent };
const fa = (n: number) => n.toLocaleString("fa-IR");

function SectionIntro({
  section,
  center,
  flush,
}: {
  section: ResolvedSection;
  center?: boolean;
  flush?: boolean;
}) {
  if (!section.eyebrow && !section.title && !section.description) return null;
  return (
    <div
      className={`${center ? "text-center mx-auto [&_.eyebrow]:justify-center" : ""} ${flush ? "" : "mb-12"} max-w-2xl min-w-0`}
    >
      {section.eyebrow && <div className="eyebrow mb-3">{section.eyebrow}</div>}
      {section.title && <h2 className="section-heading break-words">{section.title}</h2>}
      {section.description && <p className="section-description">{section.description}</p>}
    </div>
  );
}

function Hero({ section, content }: SectionProps) {
  const footnotes = section.items.filter((i) => i.label);
  const card = section.items.find((i) => i.title);
  const CardIcon = contentIcon(card?.icon);
  return (
    <section className="hero-v2">
      <div className="page-width hero-grid">
        <div className="hero-copy min-w-0">
          {section.eyebrow && (
            <div className="hero-badge">
              <Sparkles />
              {section.eyebrow}
            </div>
          )}
          <h1 className="break-words">
            {section.title}
            {section.subtitle && <span className="block">{section.subtitle}</span>}
          </h1>
          {section.description && <p className="hero-description">{section.description}</p>}
          {(section.primaryAction || section.secondaryAction) && (
            <div className="mt-9 flex flex-wrap gap-3">
              {section.primaryAction && (
                <Button asChild variant="brand" size="comfortable">
                  <ContentLink destination={section.primaryAction.destination}>
                    {section.primaryAction.label} <ArrowLeft />
                  </ContentLink>
                </Button>
              )}
              {section.secondaryAction && (
                <Button asChild variant="soft" size="comfortable">
                  <ContentLink destination={section.secondaryAction.destination}>
                    {section.secondaryAction.label} <ArrowUpLeft />
                  </ContentLink>
                </Button>
              )}
            </div>
          )}
          {footnotes.length > 0 && (
            <div className="hero-footnote">
              {footnotes.map((item) => {
                const Icon = contentIcon(item.icon);
                return (
                  <span key={item.id}>
                    <Icon />
                    {item.label}
                  </span>
                );
              })}
            </div>
          )}
        </div>
        <div className="hero-visual">
          <div className="hero-arch">
            <ContentImage
              media={section.image}
              eager
              fallback={
                <div className="media-watermark">
                  <Image />
                  <span>جای تصویر روانچک</span>
                </div>
              }
            />
          </div>
          {(content.assessments.length > 0 || content.categories.length > 0) && (
            <div className="float-card float-card-top">
              <span className="float-icon">
                <ClipboardList />
              </span>
              <div>
                <strong>{fa(content.assessments.length)} ابزار ارزیابی</strong>
                <small>در {fa(content.categories.length)} دسته</small>
              </div>
            </div>
          )}
          {card && (
            <div className="float-card float-card-bottom">
              <span className="float-icon">
                <CardIcon />
              </span>
              <div>
                <strong>{card.title}</strong>
                {card.text && <small>{card.text}</small>}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function Trust({ section }: SectionProps) {
  if (!section.items.length) return null;
  return (
    <section className="trust-band">
      <div className="page-width grid grid-cols-2 gap-6 md:grid-cols-4">
        {section.items.map((item) => {
          const Icon = contentIcon(item.icon);
          return (
            <div className="trust-item min-w-0" key={item.id}>
              <Icon />
              <span>{item.label ?? item.title}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Features({ section }: SectionProps) {
  return (
    <section className="section-space page-width">
      <SectionIntro section={section} />
      {section.items.length > 0 && (
        <div className="feature-grid">
          {section.items.map((item) => {
            const Icon = contentIcon(item.icon);
            return (
              <div className="feature-card min-w-0" key={item.id}>
                <span className="feature-icon">
                  <Icon />
                </span>
                {item.title && <h3 className="break-words">{item.title}</h3>}
                {item.text && <p>{item.text}</p>}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function Steps({ section }: SectionProps) {
  return (
    <section className="bg-surface-mint section-space">
      <div className="page-width">
        <SectionIntro section={section} center />
        <div className="grid gap-6 md:grid-cols-3">
          {section.items.map((step, i) => (
            <div className="step-card min-w-0" key={step.id}>
              <span className="step-number">{fa(i + 1).padStart(2, "۰")}</span>
              {step.title && <h3 className="text-lg font-semibold my-3">{step.title}</h3>}
              {step.text && <p className="section-description">{step.text}</p>}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Categories({ section, content }: SectionProps) {
  if (!content.categories.length) return null;
  return (
    <section className="section-space page-width">
      <SectionIntro section={section} />
      <div className="category-grid">
        {content.categories.map((c) => {
          const count = content.assessments.filter((a) => a.categoryId === c.id).length;
          const CategoryIcon = contentIcon(c.icon);
          return (
            <Link key={c.id} to="/assessments" className="category-tile">
              <span className="category-title min-w-0 break-words">
                <ContentImage media={c.image ?? null} className="category-image" fallback={<CategoryIcon aria-hidden="true" />} />
                <span>{c.name}</span>
              </span>
              <small>{fa(count)} آزمون</small>
              <ArrowLeft />
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function FeaturedAssessments({ section, content }: SectionProps) {
  const featured = content.assessments.filter((a) => a.featured);
  const list = (featured.length ? featured : content.assessments).slice(0, section.limit ?? 3);
  if (!list.length) return null;
  return (
    <section className="section-space page-width pt-0">
      <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
        <SectionIntro section={section} flush />
        {section.primaryAction && (
          <Button asChild variant="soft">
            <ContentLink destination={section.primaryAction.destination}>
              {section.primaryAction.label}
              <ArrowLeft />
            </ContentLink>
          </Button>
        )}
      </div>
      <div className="assessment-grid">
        {list.map((a) => (
          <AssessmentCard
            key={a.id}
            assessment={a}
            category={content.categories.find((c) => c.id === a.categoryId)?.name ?? ""}
          />
        ))}
      </div>
    </section>
  );
}

function Plans({ section, content }: SectionProps) {
  const plans = content.plans.slice(0, section.limit ?? 3);
  if (!plans.length) return null;
  return (
    <section className="bg-secondary section-space">
      <div className="page-width">
        <SectionIntro section={section} center />
        <div className="plan-preview-grid">
          {plans.map((plan) => (
            <div key={plan.id} className={`price-card ${plan.recommended ? "featured" : ""}`}>
              {plan.promotionalLabel && (
                <span className="plan-badge">{plan.promotionalLabel}</span>
              )}
              <p className="text-xs text-primary mb-2">{plan.name}</p>
              <h3 className="text-xl font-semibold">{plan.durationLabel}</h3>
              <div className="my-5">
                <PlanPrice value={plan.price} />
              </div>
              <p className="text-xs text-muted-foreground">{plan.description}</p>
            </div>
          ))}
        </div>
        {section.primaryAction && (
          <div className="mt-10 text-center">
            <Button asChild variant="brand" size="comfortable">
              <ContentLink destination={section.primaryAction.destination}>
                {section.primaryAction.label} <ArrowLeft />
              </ContentLink>
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

function CallToAction({ section }: SectionProps) {
  return (
    <section className="page-width section-space">
      <div className="closing-card">
        <div className="min-w-0">
          {section.title && <h2 className="break-words">{section.title}</h2>}
          {section.description && <p>{section.description}</p>}
        </div>
        <div className="flex flex-wrap gap-3">
          {section.primaryAction && (
            <Button asChild variant="mint" size="comfortable">
              <ContentLink destination={section.primaryAction.destination}>
                {section.primaryAction.label}
                <ArrowLeft />
              </ContentLink>
            </Button>
          )}
          {section.secondaryAction && (
            <Button asChild variant="ghost-light" size="comfortable">
              <ContentLink destination={section.secondaryAction.destination}>
                {section.secondaryAction.label}
              </ContentLink>
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}

function Faq({ section }: SectionProps) {
  if (!section.items.length) return null;
  return (
    <section className="section-space page-width max-w-3xl">
      <SectionIntro section={section} center />
      <div className="faq-list">
        {section.items.map((item) => (
          <details key={item.id} className="faq-item">
            <summary>{item.title}</summary>
            {item.text && <p>{item.text}</p>}
          </details>
        ))}
      </div>
    </section>
  );
}

function Announcement({ section }: SectionProps) {
  if (!section.title && !section.description) return null;
  return (
    <section className="page-width pt-6">
      <div className="rounded-lg border bg-surface-mint px-5 py-4 text-sm leading-7" role="note">
        {section.title && <strong className="ml-2">{section.title}</strong>}
        {section.description}
        {section.primaryAction && (
          <ContentLink
            destination={section.primaryAction.destination}
            className="mr-3 text-primary underline-offset-4 hover:underline"
          >
            {section.primaryAction.label}
          </ContentLink>
        )}
      </div>
    </section>
  );
}

// Controlled registry: only these section types render. Unknown types are skipped silently.
export const HOME_SECTION_REGISTRY: Record<string, ComponentType<SectionProps>> = {
  hero: Hero,
  trust: Trust,
  features: Features,
  steps: Steps,
  categories: Categories,
  featuredAssessments: FeaturedAssessments,
  plans: Plans,
  clinic: Features,
  faq: Faq,
  testimonials: Features,
  cta: CallToAction,
  announcement: Announcement,
};

export function HomeSections({ content }: { content: PublicContent }) {
  return (
    <>
      {content.homepage.sections.map((section) => {
        const Component = HOME_SECTION_REGISTRY[section.type];
        return Component ? <Component key={section.id} section={section} content={content} /> : null;
      })}
    </>
  );
}
