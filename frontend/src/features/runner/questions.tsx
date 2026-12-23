import type { ComponentType, CSSProperties } from "react";
import { Check, ImageOff } from "lucide-react";
import type {
  AssessmentMediaAsset,
  AssessmentQuestion,
  AssessmentQuestionOption,
  QuestionType,
} from "@/types/runner";
import { fa } from "./layout";

export type MediaStatus = Readonly<Record<string, "loaded" | "failed">>;
export interface QuestionMedia {
  status: MediaStatus;
  /** Bumped by "retry" so failed images are requested again. */
  attempt: number;
  onLoad: (url: string) => void;
  onError: (url: string) => void;
}
export interface QuestionProps {
  question: AssessmentQuestion;
  value: readonly string[];
  disabled: boolean;
  labelledBy: string;
  describedBy: string | undefined;
  media: QuestionMedia;
  onToggle: (optionId: string) => void;
}

/**
 * Backend stimulus image. Keeps its own aspect ratio (object-fit: contain, never cropped) and is
 * replaced by an explicit failure box — never by a substitute picture — when it cannot load.
 */
export function QuestionImage({
  image,
  media,
  className,
}: {
  image: AssessmentMediaAsset;
  media: QuestionMedia;
  className?: string;
}) {
  const state = media.status[image.url];
  if (state === "failed")
    return (
      <span className={`rn-image-failed ${className ?? ""}`} role="img" aria-label="تصویر بارگذاری نشد">
        <ImageOff aria-hidden="true" />
        <span>تصویر بارگذاری نشد</span>
      </span>
    );
  return (
    <img
      key={media.attempt}
      src={image.url}
      alt={image.alt}
      width={image.width ?? undefined}
      height={image.height ?? undefined}
      decoding="async"
      draggable={false}
      referrerPolicy="no-referrer"
      className={`rn-image ${state === "loaded" ? "" : "rn-image-pending"} ${className ?? ""}`}
      onLoad={() => media.onLoad(image.url)}
      onError={() => media.onError(image.url)}
    />
  );
}

function OptionInput({
  question,
  option,
  checked,
  disabled,
  onToggle,
}: {
  question: AssessmentQuestion;
  option: AssessmentQuestionOption;
  checked: boolean;
  disabled: boolean;
  onToggle: (optionId: string) => void;
}) {
  return (
    <input
      className="rn-input"
      type={question.type === "multiple_choice" ? "checkbox" : "radio"}
      name={`rn-q-${question.id}`}
      value={option.id}
      checked={checked}
      disabled={disabled}
      onChange={() => onToggle(option.id)}
    />
  );
}
const Mark = ({ square }: { square?: boolean }) => (
  <span className={`rn-mark ${square ? "rn-mark-square" : ""}`} aria-hidden="true">
    <Check />
  </span>
);

export function AnswerOptionCard(props: Parameters<typeof OptionInput>[0]) {
  return (
    <label className="rn-option">
      <OptionInput {...props} />
      <Mark square={props.question.type === "multiple_choice"} />
      <span className="rn-option-label" dir="auto">
        {props.option.label}
      </span>
    </label>
  );
}
export function ImageOptionCard({
  media,
  ...props
}: Parameters<typeof OptionInput>[0] & { media: QuestionMedia }) {
  const { option } = props;
  return (
    <label className="rn-option rn-option-image">
      <OptionInput {...props} />
      <Mark />
      {option.image && <QuestionImage image={option.image} media={media} />}
      {option.label && (
        <span className="rn-option-label" dir="auto">
          {option.label}
        </span>
      )}
    </label>
  );
}

export function SingleChoiceQuestion({ question, value, disabled, labelledBy, describedBy, onToggle }: QuestionProps) {
  return (
    <div className="rn-options" role="radiogroup" aria-labelledby={labelledBy} aria-describedby={describedBy} aria-required={question.required}>
      {question.options.map((option) => (
        <AnswerOptionCard
          key={option.id}
          question={question}
          option={option}
          checked={value.includes(option.id)}
          disabled={disabled}
          onToggle={onToggle}
        />
      ))}
    </div>
  );
}

/** Guidance is built only from backend-provided limits; none are invented here. */
export function selectionGuidance(question: AssessmentQuestion): string {
  const { selectionMin: min, selectionMax: max } = question;
  if (min !== null && min > 0 && max !== null)
    return min === max
      ? `دقیقاً ${fa(min)} گزینه را انتخاب کنید.`
      : `بین ${fa(min)} تا ${fa(max)} گزینه را انتخاب کنید.`;
  if (max !== null) return `حداکثر ${fa(max)} گزینه را می‌توانید انتخاب کنید.`;
  if (min !== null && min > 0) return `دست‌کم ${fa(min)} گزینه را انتخاب کنید.`;
  return "می‌توانید بیش از یک گزینه را انتخاب کنید.";
}
export function MultipleChoiceQuestion({ question, value, disabled, labelledBy, describedBy, onToggle }: QuestionProps) {
  const full = question.selectionMax !== null && value.length >= question.selectionMax;
  return (
    <>
      <p className="rn-guidance" id={`rn-guide-${question.id}`}>
        {selectionGuidance(question)}
        <span aria-live="polite"> {fa(value.length)} گزینه انتخاب شده است.</span>
      </p>
      <div
        className="rn-options"
        role="group"
        aria-labelledby={labelledBy}
        aria-describedby={[describedBy, `rn-guide-${question.id}`].filter(Boolean).join(" ")}
      >
        {question.options.map((option) => {
          const checked = value.includes(option.id);
          return (
            <AnswerOptionCard
              key={option.id}
              question={question}
              option={option}
              checked={checked}
              disabled={disabled || (full && !checked)}
              onToggle={onToggle}
            />
          );
        })}
      </div>
    </>
  );
}
export function ImageChoiceQuestion({ question, value, disabled, labelledBy, describedBy, media, onToggle }: QuestionProps) {
  const columns = Math.min(4, Math.max(1, question.presentation.optionColumns ?? 2));
  return (
    <div
      className={`rn-options rn-options-image ${columns === 1 ? "rn-cols-1" : ""}`}
      style={{ "--rn-cols": columns } as CSSProperties}
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-required={question.required}
    >
      {question.options.map((option) => (
        <ImageOptionCard
          key={option.id}
          question={question}
          option={option}
          checked={value.includes(option.id)}
          disabled={disabled}
          media={media}
          onToggle={onToggle}
        />
      ))}
    </div>
  );
}

/** Controlled registry: exactly the supported types. The adapter blocks anything else. */
export const QUESTION_RENDERERS: Record<QuestionType, ComponentType<QuestionProps>> = {
  single_choice: SingleChoiceQuestion,
  multiple_choice: MultipleChoiceQuestion,
  image_choice: ImageChoiceQuestion,
};
export function QuestionRenderer(props: QuestionProps) {
  const Renderer = QUESTION_RENDERERS[props.question.type];
  return <Renderer {...props} />;
}
