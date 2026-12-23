import { previewEnabled } from "@/config/preview";
export interface RunnerConfig {
  preview: boolean;
}
/** The patient runner preview has its own flag and always requires development mode. */
export function createRunnerConfig(
  development: boolean,
  previewFlag: unknown,
  previewMode?: unknown,
): RunnerConfig {
  return { preview: previewEnabled(development, previewFlag, previewMode) };
}
export const runnerConfig = createRunnerConfig(
  import.meta.env.DEV,
  import.meta.env["VITE_RUNNER_PREVIEW"],
  import.meta.env["VITE_PREVIEW_MODE"],
);
