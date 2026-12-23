import type {
  AssessmentQuestion,
  AssignedAssessmentVersion,
  RunnerAnswers,
  RunnerSubmission,
} from "@/types/runner";

// Pure, in-memory answer helpers. Nothing here touches storage, the URL or the network.

export const EMPTY_ANSWERS: RunnerAnswers = Object.freeze({});
const NONE: readonly string[] = Object.freeze([]);

export const selected = (answers: RunnerAnswers, questionId: string): readonly string[] =>
  answers[questionId] ?? NONE;

/** Single-choice replaces; multiple-choice toggles and refuses to exceed the backend maximum. */
export function toggleOption(
  question: AssessmentQuestion,
  answers: RunnerAnswers,
  optionId: string,
): RunnerAnswers {
  if (!question.options.some((o) => o.id === optionId)) return answers;
  const current = selected(answers, question.id);
  if (question.type !== "multiple_choice") return { ...answers, [question.id]: [optionId] };
  if (current.includes(optionId))
    return { ...answers, [question.id]: current.filter((id) => id !== optionId) };
  if (question.selectionMax !== null && current.length >= question.selectionMax) return answers;
  return { ...answers, [question.id]: [...current, optionId] };
}

export type AnswerIssue = "required" | "min" | "max";
/**
 * Usability validation only (Django validates the full set). An optional question may stay
 * empty; once something is chosen, backend-provided selection limits apply.
 */
export function answerIssue(question: AssessmentQuestion, answers: RunnerAnswers): AnswerIssue | null {
  const count = selected(answers, question.id).length;
  if (count === 0) return question.required ? "required" : null;
  if (question.selectionMin !== null && count < question.selectionMin) return "min";
  if (question.selectionMax !== null && count > question.selectionMax) return "max";
  return null;
}
export const answeredCount = (questions: AssessmentQuestion[], answers: RunnerAnswers) =>
  questions.filter((q) => selected(answers, q.id).length > 0).length;
/** Index of the first question that fails usability validation, or -1. */
export const firstIssueIndex = (questions: AssessmentQuestion[], answers: RunnerAnswers) =>
  questions.findIndex((q) => answerIssue(q, answers) !== null);

/**
 * Progress is navigation position, never performance: current question number ÷ question count.
 */
export const progressPercent = (index: number, total: number) =>
  total <= 0 ? 0 : Math.round(((index + 1) / total) * 100);

/** Identifiers only, in delivered order. No scores, weights or derived values. */
export function buildSubmission(
  assessment: AssignedAssessmentVersion,
  answers: RunnerAnswers,
): RunnerSubmission {
  return {
    versionId: assessment.versionId,
    answers: assessment.questions.map((q) => ({
      questionId: q.id,
      optionIds: q.options.map((o) => o.id).filter((id) => selected(answers, q.id).includes(id)),
    })),
  };
}

/** Images the patient must actually see before answering this question. */
export function requiredImageUrls(question: AssessmentQuestion): string[] {
  const urls = question.options.flatMap((o) => (o.image ? [o.image.url] : []));
  return question.image ? [question.image.url, ...urls] : urls;
}
