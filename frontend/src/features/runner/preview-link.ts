/**
 * Extracts the demonstration token from a synthetic preview link
 * (https://example.invalid/assessment/preview-…). Real Django links never match, so production
 * tokens are never parsed, generated or modified here.
 */
export function previewRunnerToken(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== "example.invalid") return null;
    return /^\/assessment\/(preview-[\w-]+)$/.exec(parsed.pathname)?.[1] ?? null;
  } catch {
    return null;
  }
}
