import { safeMedia } from "@/features/content/adapter";
import {
  QUESTION_TYPES,
  runnerAssessmentSchema,
  runnerEnvelopeSchema,
  runnerQuestionSchema,
  submissionEnvelopeSchema,
  type AssessmentQuestion,
  type AssessmentRunnerContext,
  type AssignedAssessmentVersion,
  type BlockedAccessState,
  type QuestionType,
  type RunnerContent,
  type SubmissionOutcome,
  type SubmissionResult,
} from "@/types/runner";
import type { MediaAsset } from "@/types/content";
import type { z } from "zod";

// All Django → runner mapping lives here. It only validates, orders and sanitizes; it never
// decides link validity, scores anything or repairs a malformed assessment by dropping questions.

const EMPTY_CONTENT: RunnerContent = {
  completionTitle: null,
  completionBody: null,
  help: null,
  contactNote: null,
};
const BLOCKED: readonly BlockedAccessState[] = [
  "invalid",
  "expired",
  "completed",
  "revoked",
  "unavailable",
  "temporarily_unavailable",
];
const OUTCOMES: readonly SubmissionOutcome[] = [
  "accepted",
  "validation_error",
  "temporary_failure",
  "invalid",
  "expired",
  "completed",
];

function content(raw: z.infer<typeof runnerEnvelopeSchema>["content"]): RunnerContent {
  return {
    completionTitle: raw?.completionTitle ?? null,
    completionBody: raw?.completionBody ?? null,
    help: raw?.help ?? null,
    contactNote: raw?.contactNote ?? null,
  };
}
/** Stable sort by the backend order; ties keep the delivered sequence. Never random. */
function ordered<T extends { order: number }>(items: T[]): T[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => a.item.order - b.item.order || a.index - b.index)
    .map(({ item }) => item);
}
const isSupported = (type: string): type is QuestionType =>
  (QUESTION_TYPES as readonly string[]).includes(type);

class Malformed extends Error {}

/** A stimulus image that is present but unsafe makes the question undeliverable. */
function requiredMedia(media: MediaAsset | null | undefined): MediaAsset | null {
  if (!media) return null;
  const safe = safeMedia(media);
  if (!safe) throw new Malformed();
  return safe;
}

function question(raw: unknown): AssessmentQuestion {
  const parsed = runnerQuestionSchema.safeParse(raw);
  if (!parsed.success) throw new Malformed();
  const q = parsed.data;
  if (!isSupported(q.type)) throw new Malformed();
  const image = requiredMedia(q.image);
  if (!q.text && !image) throw new Malformed();
  if (q.options.length < 1) throw new Malformed();
  const ids = new Set(q.options.map((o) => o.id));
  if (ids.size !== q.options.length) throw new Malformed();
  const options = ordered(q.options).map((o) => {
    const optionImage = q.type === "image_choice" ? requiredMedia(o.image) : null;
    if (q.type === "image_choice" ? !optionImage : !o.label) throw new Malformed();
    return { id: o.id, label: o.label ?? null, image: optionImage };
  });
  const multiple = q.type === "multiple_choice";
  const selectionMin = multiple ? (q.selectionMin ?? null) : null;
  const selectionMax = multiple ? (q.selectionMax ?? null) : null;
  if (selectionMax !== null && selectionMax > options.length) throw new Malformed();
  if (selectionMin !== null && selectionMin > (selectionMax ?? options.length)) throw new Malformed();
  return {
    id: q.id,
    type: q.type,
    text: q.text ?? null,
    instructions: q.instructions ?? null,
    image,
    options,
    required: q.required,
    selectionMin,
    selectionMax,
    presentation: { optionColumns: q.presentation?.optionColumns ?? null },
  };
}

function assessment(raw: unknown): AssignedAssessmentVersion {
  const parsed = runnerAssessmentSchema.safeParse(raw);
  if (!parsed.success) throw new Malformed();
  const a = parsed.data;
  // Order needs a parsed `order`, so questions are validated first and then sorted.
  const withOrder = a.questions.map((item) => {
    const order = runnerQuestionSchema.shape.order.safeParse(
      (item as { order?: unknown } | null)?.order,
    );
    if (!order.success) throw new Malformed();
    return { order: order.data, value: question(item) };
  });
  const questions = ordered(withOrder).map((x) => x.value);
  if (questions.length === 0) throw new Malformed();
  if (new Set(questions.map((q) => q.id)).size !== questions.length) throw new Malformed();
  if (a.questionCount != null && a.questionCount !== questions.length) throw new Malformed();
  const brand = (b: typeof a.psychologist) =>
    b ? { name: b.name, logo: safeMedia(b.logo) } : null;
  return {
    versionId: a.versionId,
    questions,
    introduction: {
      titleFa: a.titleFa,
      titleEn: a.titleEn ?? null,
      description: a.description ?? null,
      instructions: a.instructions ?? null,
      estimatedMinutes: a.estimatedMinutes ?? null,
      cover: safeMedia(a.cover),
      notices: a.notices.map((n) => n.trim()).filter(Boolean),
      psychologist: brand(a.psychologist),
      clinic: brand(a.clinic),
    },
  };
}

/**
 * Turns Django's access response into a renderable context. Anything unreadable becomes a
 * neutral blocked state; a single unsupported or malformed question blocks the whole assessment
 * (`unsupported`) instead of being skipped.
 */
export function normalizeRunnerAccess(raw: unknown): AssessmentRunnerContext {
  const envelope = runnerEnvelopeSchema.safeParse(raw);
  if (!envelope.success) return { state: "unavailable", content: EMPTY_CONTENT };
  const { state } = envelope.data;
  const editable = content(envelope.data.content);
  if (state === "valid") {
    try {
      return { state, assessment: assessment(envelope.data.assessment), content: editable };
    } catch (error) {
      if (error instanceof Malformed) return { state: "unsupported", content: editable };
      throw error;
    }
  }
  const blocked = BLOCKED.find((s) => s === state);
  return { state: blocked ?? "unavailable", content: editable };
}

/** Returns null when the response is unreadable: the caller must treat the outcome as unknown. */
export function normalizeSubmissionResult(raw: unknown): SubmissionResult | null {
  const parsed = submissionEnvelopeSchema.safeParse(raw);
  if (!parsed.success) return null;
  const outcome = OUTCOMES.find((o) => o === parsed.data.outcome);
  if (!outcome) return null;
  return {
    outcome,
    message: parsed.data.message ?? null,
    content: parsed.data.content ? content(parsed.data.content) : null,
  };
}
