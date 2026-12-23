import { previewEnabled } from "@/config/preview";
export interface ApiConfig {
  useMocks: boolean;
  baseUrl: string;
  publicContentPath: string;
}
export function createApiConfig(
  development: boolean,
  mockFlag: unknown,
  baseUrl: unknown,
  path: unknown,
  previewMode?: unknown,
): ApiConfig {
  return {
    useMocks: previewEnabled(development, mockFlag, previewMode),
    baseUrl: typeof baseUrl === "string" ? baseUrl : "",
    publicContentPath: typeof path === "string" ? path : "",
  };
}
export const apiConfig = createApiConfig(
  import.meta.env.DEV,
  import.meta.env["VITE_USE_MOCK_DATA"],
  import.meta.env["VITE_API_BASE_URL"],
  import.meta.env["VITE_PUBLIC_CONTENT_PATH"],
  import.meta.env["VITE_PREVIEW_MODE"],
);
