import { Link } from "@tanstack/react-router";
import { ArrowLeft, Clock3, ListChecks, Image } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ContentImage } from "@/features/content/media";
import type { Assessment } from "@/types/public";
export function AssessmentCard({
  assessment,
  category,
}: {
  assessment: Assessment;
  category: string;
}) {
  return (
    <article className="assessment-card">
      <div className="assessment-cover">
        <ContentImage
          media={assessment.image ? { ...assessment.image, alt: assessment.image.alt || assessment.title } : null}
          fallback={<Image aria-label="تصویر آزمون هنوز بارگذاری نشده است" />}
        />
        <span className="assessment-code" dir="ltr">
          {assessment.code}
        </span>
      </div>
      <div className="p-6">
        <div className="flex flex-wrap gap-2">
          <span className="assessment-category">{category}</span>
          {assessment.featured && <span className="assessment-category">ویژه</span>}
          {!assessment.available && <span className="assessment-category">اجرای بالینی فعال نیست</span>}
        </div>
        <h3 className="assessment-title break-words">{assessment.title}</h3>
        <p className="assessment-desc">{assessment.description}</p>
        {assessment.targetPopulation && <p className="text-xs text-muted-foreground">جامعهٔ هدف: {assessment.targetPopulation}</p>}
        <div className="assessment-meta">
          {assessment.questionCount !== null && (
            <span>
              <ListChecks />
              {assessment.questionCount.toLocaleString("fa-IR")} سؤال
            </span>
          )}
          {assessment.durationMinutes !== null && (
            <span>
              <Clock3 />
              {assessment.durationMinutes.toLocaleString("fa-IR")} دقیقه
            </span>
          )}
        </div>
        <div className="border-t pt-3">
          <Button asChild variant="link" className="w-full justify-between px-0">
            <Link to="/assessments/$id" params={{ id: assessment.id }}>
              مشاهده آزمون
              <ArrowLeft />
            </Link>
          </Button>
        </div>
      </div>
    </article>
  );
}
