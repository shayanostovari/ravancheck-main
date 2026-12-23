import type { ComponentType } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { PublicLayout } from "@/components/layouts/public-layout";
import { Button } from "@/components/ui/button";
import { ContentEmpty } from "@/features/public/content-state";
import { contentIcon } from "@/features/content/icons";
import { ContentLink } from "@/features/content/links";
import { ContentImage } from "@/features/content/media";
import { RichText } from "@/features/content/rich-text";
import { editorialQueries } from "@/services/editorial-api";
import type { AboutSection } from "@/types/editorial";
import { EditorialPreviewPanel, faNumber, MediaPlaceholder, QueryState } from "./ui";
import { useSeo } from "./seo";

type Props = { section: AboutSection };
const surface = (s: AboutSection) => `ed-surface-${s.background}`;

function Intro({ section, center }: Props & { center?: boolean }) {
  if (!section.eyebrow && !section.title && !section.subtitle && !section.description) return null;
  return (
    <div
      className={`mb-10 max-w-2xl min-w-0 ${center ? "mx-auto text-center [&_.eyebrow]:justify-center" : ""}`}
    >
      {section.eyebrow && <div className="eyebrow mb-3">{section.eyebrow}</div>}
      {section.title && <h2 className="section-heading break-words">{section.title}</h2>}
      {section.subtitle && <p className="ed-subtitle">{section.subtitle}</p>}
      {section.description && <p className="section-description">{section.description}</p>}
    </div>
  );
}
function Actions({ section, light }: Props & { light?: boolean }) {
  if (!section.primaryAction && !section.secondaryAction) return null;
  return (
    <div className="flex flex-wrap gap-3">
      {section.primaryAction && (
        <Button asChild variant={light ? "mint" : "brand"} size="comfortable">
          <ContentLink destination={section.primaryAction.destination}>
            {section.primaryAction.label} <ArrowLeft />
          </ContentLink>
        </Button>
      )}
      {section.secondaryAction && (
        <Button asChild variant={light ? "ghost-light" : "soft"} size="comfortable">
          <ContentLink destination={section.secondaryAction.destination}>
            {section.secondaryAction.label}
          </ContentLink>
        </Button>
      )}
    </div>
  );
}

function Hero({ section }: Props) {
  return (
    <section className={`ed-hero ${section.decoration === "arc" ? "ed-hero-arc" : ""}`}>
      <div className="page-width">
        {section.eyebrow && <div className="eyebrow justify-center mb-5">{section.eyebrow}</div>}
        {section.title && <h1 className="break-words">{section.title}</h1>}
        {section.subtitle && <p className="ed-subtitle">{section.subtitle}</p>}
        {section.description && <p className="ed-hero-text">{section.description}</p>}
        <div className="mt-8 flex justify-center">
          <Actions section={section} />
        </div>
      </div>
    </section>
  );
}
function Story({ section }: Props) {
  return (
    <section className={`section-space ${surface(section)}`}>
      <div className="page-width ed-story">
        <div className="min-w-0">
          <Intro section={section} />
          <RichText blocks={section.body} />
          <div className="mt-8">
            <Actions section={section} />
          </div>
        </div>
        <div className="ed-story-media">
          <ContentImage
            media={section.image}
            fallback={<MediaPlaceholder label="تصویر این بخش موجود نیست" />}
          />
        </div>
      </div>
    </section>
  );
}
function TextSection({ section }: Props) {
  return (
    <section className={`ed-text-section ${surface(section)}`}>
      <div className="page-width ed-text-grid">
        <div className="min-w-0">
          {section.eyebrow && <div className="eyebrow mb-3">{section.eyebrow}</div>}
          {section.title && <h2 className="section-heading break-words">{section.title}</h2>}
          {section.subtitle && <p className="ed-subtitle">{section.subtitle}</p>}
        </div>
        <div className="min-w-0">
          {section.description && <p className="section-description mb-4">{section.description}</p>}
          <RichText blocks={section.body} />
          <div className="mt-6">
            <Actions section={section} />
          </div>
        </div>
      </div>
    </section>
  );
}
function Features({ section }: Props) {
  if (!section.items.length) return null;
  return (
    <section className={`section-space ${surface(section)}`}>
      <div className="page-width">
        <Intro section={section} />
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
      </div>
    </section>
  );
}
function Steps({ section }: Props) {
  if (!section.items.length) return null;
  return (
    <section className={`section-space ${surface(section)}`}>
      <div className="page-width">
        <Intro section={section} center />
        <ol className="grid gap-6 md:grid-cols-3">
          {section.items.map((step, i) => (
            <li className="step-card min-w-0" key={step.id}>
              <span className="step-number" aria-hidden>
                {faNumber(i + 1).padStart(2, "۰")}
              </span>
              {step.title && (
                <h3 className="text-lg font-semibold my-3 break-words">{step.title}</h3>
              )}
              {step.text && <p className="section-description">{step.text}</p>}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
function Statistics({ section }: Props) {
  const items = section.items.filter((i) => i.title && i.label);
  if (!items.length) return null;
  return (
    <section className={`section-space ${surface(section)}`}>
      <div className="page-width">
        <Intro section={section} center />
        <dl className="ed-stats">
          {items.map((item) => (
            <div key={item.id}>
              <dd>{item.title}</dd>
              <dt>{item.label}</dt>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
function CallToAction({ section }: Props) {
  if (!section.title) return null;
  return (
    <section className="page-width section-space">
      <div className="closing-card">
        <div className="min-w-0">
          <h2 className="break-words">{section.title}</h2>
          {section.description && <p>{section.description}</p>}
        </div>
        <Actions section={section} light />
      </div>
    </section>
  );
}

// Controlled registry: Django picks the type, order and visibility; unknown types are skipped.
export const ABOUT_SECTION_REGISTRY: Record<string, ComponentType<Props>> = {
  hero: Hero,
  story: Story,
  text: TextSection,
  features: Features,
  steps: Steps,
  statistics: Statistics,
  cta: CallToAction,
};
export function AboutSections({ sections }: { sections: AboutSection[] }) {
  const known = sections.filter((s) => ABOUT_SECTION_REGISTRY[s.type]);
  if (!known.length)
    return (
      <ContentEmpty
        title="محتوایی برای این صفحه ثبت نشده است"
        text="این صفحه به‌زودی تکمیل می‌شود."
      />
    );
  return (
    <>
      {known.map((section) => {
        const Component = ABOUT_SECTION_REGISTRY[section.type]!;
        return <Component key={section.id} section={section} />;
      })}
    </>
  );
}

export function AboutPageView() {
  const query = useQuery(editorialQueries.about());
  useSeo(query.data?.seo);
  return (
    <PublicLayout>
      <QueryState query={query}>{(page) => <AboutSections sections={page.sections} />}</QueryState>
      <EditorialPreviewPanel area="about" />
    </PublicLayout>
  );
}
