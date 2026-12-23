import { runnerConfig } from "@/config/runner";
import { normalizeRunnerAccess, normalizeSubmissionResult } from "@/features/runner/adapter";
import {
  RunnerApiError,
  type AssessmentRunnerContext,
  type RunnerApi,
  type RunnerSubmission,
  type SubmissionResult,
} from "@/types/runner";

const notConnected = () => Promise.reject(new RunnerApiError("unavailable"));
// Production fails closed until the owner wires the Django contract; it never loads fixtures
// and never shows questions for a link it could not load.
export const unconnectedRunnerApi: RunnerApi = { open: notConnected, submit: notConnected };

async function runnerRequest(token: string, suffix = "", body?: RunnerSubmission): Promise<unknown> {
  const path = `/api/v1/runner/${encodeURIComponent(token)}/${suffix}`;
  const response = await fetch(path, {
    method: body ? "POST" : "GET",
    credentials: "omit",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    ...(body ? { body: JSON.stringify(body) } : {}),
    headers: body ? { "Content-Type": "application/json" } : { Accept: "application/json" },
  });
  try { return await response.json(); } catch { throw new RunnerApiError("unknown"); }
}
export const djangoRunnerApi: RunnerApi = {
  open: (token) => runnerRequest(token),
  submit: (token, submission) => runnerRequest(token, "submit/", submission),
};

export async function runnerApi(preview = runnerConfig.preview): Promise<RunnerApi> {
  if (!import.meta.env.DEV || !preview) return djangoRunnerApi;
  const { previewRunnerApi } = await import("@/mocks/runner");
  return previewRunnerApi;
}

const asRunnerError = (error: unknown, fallback: RunnerApiError["kind"]) =>
  error instanceof RunnerApiError ? error : new RunnerApiError(fallback);

/** Asks Django for the authoritative link state. The token is never logged or stored. */
export async function openAssessment(
  token: string,
  api?: RunnerApi,
): Promise<AssessmentRunnerContext> {
  try {
    return normalizeRunnerAccess(await (api ?? (await runnerApi())).open(token));
  } catch (error) {
    throw asRunnerError(error, "unavailable");
  }
}

/**
 * Sends the final answers once. Any failure after sending, or an unreadable response, is an
 * unknown outcome — never reported as rejected or saved, and never retried automatically.
 */
export async function submitAssessment(
  token: string,
  submission: RunnerSubmission,
  api?: RunnerApi,
): Promise<SubmissionResult> {
  let raw: unknown;
  try {
    raw = await (api ?? (await runnerApi())).submit(token, submission);
  } catch (error) {
    throw asRunnerError(error, "unknown");
  }
  const result = normalizeSubmissionResult(raw);
  if (!result) throw new RunnerApiError("unknown");
  return result;
}
