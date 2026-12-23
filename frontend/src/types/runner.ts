import { z } from "zod";
import { mediaAssetSchema, type MediaAsset } from "@/types/content";

// Provisional patient-runner presentation models. Field names are frontend interfaces, not the
// final Django contract. This is a dedicated sanitized delivery model: schemas are closed, so
// scoring weights, keys, scales or interpretation rules sent by mistake never reach components.

const text = z.string().trim().min(1).nullish();

export const QUESTION_TYPES = ["single_choice", "multiple_choice", "image_choice"] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const runnerOptionSchema = z.object({
  id: z.string().min(1),
  label: text,
  image: mediaAssetSchema.nullish(),
  order: z.number(),
});
export const runnerQuestionSchema = z.object({
  id: z.string().min(1),
  /** Kept open here; the adapter rejects the whole assessment for an unsupported type. */
  type: z.string().min(1),
  text,
  instructions: text,
  image: mediaAssetSchema.nullish(),
  options: z.array(runnerOptionSchema),
  required: z.boolean(),
  order: z.number(),
  selectionMin: z.number().int().nonnegative().nullish(),
  selectionMax: z.number().int().positive().nullish(),
  presentation: z.object({ optionColumns: z.number().int().positive().nullish() }).nullish(),
});
const brandSchema = z.object({ name: z.string().trim().min(1), logo: mediaAssetSchema.nullish() });
export const runnerAssessmentSchema = z.object({
  /** Authoritative assigned version / question snapshot identifier, echoed on submission. */
  versionId: z.string().min(1),
  titleFa: z.string().trim().min(1),
  titleEn: text,
  description: text,
  instructions: text,
  estimatedMinutes: z.number().positive().nullish(),
  /** Optional declared count; when supplied it must equal the delivered questions. */
  questionCount: z.number().int().positive().nullish(),
  cover: mediaAssetSchema.nullish(),
  notices: z.array(z.string()).default([]),
  /** Only present when Django authorizes showing them to the patient. */
  psychologist: brandSchema.nullish(),
  clinic: brandSchema.nullish(),
  questions: z.array(z.unknown()),
});
/** Editable texts. Plain text only; security and safeguard messages stay in the application. */
export const runnerContentSchema = z.object({
  completionTitle: text,
  completionBody: text,
  help: text,
  /** Authorized contact guidance for expired / unavailable links. */
  contactNote: text,
});
export const runnerEnvelopeSchema = z.object({
  state: z.string(),
  assessment: z.unknown().optional(),
  content: runnerContentSchema.nullish(),
});
export const submissionEnvelopeSchema = z.object({
  outcome: z.string(),
  message: text,
  content: runnerContentSchema.nullish(),
});

export type AssessmentMediaAsset = MediaAsset;
export interface AssessmentQuestionOption {
  id: string;
  label: string | null;
  image: AssessmentMediaAsset | null;
}
export interface QuestionPresentation {
  optionColumns: number | null;
}
export interface AssessmentQuestion {
  id: string;
  type: QuestionType;
  text: string | null;
  instructions: string | null;
  image: AssessmentMediaAsset | null;
  options: AssessmentQuestionOption[];
  required: boolean;
  selectionMin: number | null;
  selectionMax: number | null;
  presentation: QuestionPresentation;
}
export interface RunnerBrand {
  name: string;
  logo: AssessmentMediaAsset | null;
}
export interface AssessmentIntroduction {
  titleFa: string;
  titleEn: string | null;
  description: string | null;
  instructions: string | null;
  estimatedMinutes: number | null;
  cover: AssessmentMediaAsset | null;
  notices: string[];
  psychologist: RunnerBrand | null;
  clinic: RunnerBrand | null;
}
export interface AssignedAssessmentVersion {
  versionId: string;
  introduction: AssessmentIntroduction;
  questions: AssessmentQuestion[];
}
export interface RunnerContent {
  completionTitle: string | null;
  completionBody: string | null;
  help: string | null;
  contactNote: string | null;
}
/** Terminal, non-runnable link states. `unsupported` is decided by the adapter, not Django. */
export type BlockedAccessState =
  | "invalid"
  | "expired"
  | "completed"
  | "revoked"
  | "unavailable"
  | "temporarily_unavailable"
  | "unsupported";
export type AssessmentAccessState = "valid" | BlockedAccessState;
export type AssessmentRunnerContext =
  | { state: "valid"; assessment: AssignedAssessmentVersion; content: RunnerContent }
  | { state: BlockedAccessState; content: RunnerContent };

/** questionId → selected option ids. Lives only in component memory. */
export type RunnerAnswers = Readonly<Record<string, readonly string[]>>;
export interface RunnerAnswer {
  questionId: string;
  optionIds: string[];
}
/** Final payload. No scores, weights or client-calculated results — identifiers only. */
export interface RunnerSubmission {
  versionId: string;
  answers: RunnerAnswer[];
}
export type SubmissionOutcome =
  "accepted" | "validation_error" | "temporary_failure" | "invalid" | "expired" | "completed";
export interface SubmissionResult {
  outcome: SubmissionOutcome;
  message: string | null;
  content: RunnerContent | null;
}

/**
 * - `unavailable`: service not connected or failing; nothing was sent.
 * - `network`: the request could not be sent.
 * - `unknown`: the request may have reached Django but no confirmed response arrived.
 */
export type RunnerErrorKind = "unavailable" | "network" | "unknown";
export class RunnerApiError extends Error {
  constructor(public readonly kind: RunnerErrorKind) {
    // Never carries the token, answers or backend details.
    super(`runner:${kind}`);
    this.name = "RunnerApiError";
  }
}
/** Transport boundary: returns raw backend-shaped data; the service normalizes it. */
export interface RunnerApi {
  open(token: string): Promise<unknown>;
  submit(token: string, submission: RunnerSubmission): Promise<unknown>;
}
