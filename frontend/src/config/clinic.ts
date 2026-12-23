import { previewEnabled } from "@/config/preview";
export interface ClinicConfig {
  preview: boolean;
}
/** Clinic preview has its own flag and always requires development mode. */
export function createClinicConfig(
  development: boolean,
  previewFlag: unknown,
  previewMode?: unknown,
): ClinicConfig {
  return { preview: previewEnabled(development, previewFlag, previewMode) };
}
export const clinicConfig = createClinicConfig(
  import.meta.env.DEV,
  import.meta.env["VITE_CLINIC_PREVIEW"],
  import.meta.env["VITE_PREVIEW_MODE"],
);
