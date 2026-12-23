import { previewEnabled } from "@/config/preview";
export interface AuthConfig {
  preview: boolean;
}
/** Sign-in preview has its own flag and always requires development mode. */
export function createAuthConfig(
  development: boolean,
  previewFlag: unknown,
  previewMode?: unknown,
): AuthConfig {
  return { preview: previewEnabled(development, previewFlag, previewMode) };
}
export const authConfig = createAuthConfig(
  import.meta.env.DEV,
  import.meta.env["VITE_AUTH_PREVIEW"],
  import.meta.env["VITE_PREVIEW_MODE"],
);
