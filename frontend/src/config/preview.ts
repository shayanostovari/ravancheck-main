/**
 * Isolated preview mode.
 *
 * `VITE_PREVIEW_MODE=true` turns on synthetic fixtures for every area at once (public site,
 * psychologist dashboard, clinic manager, patient runner). Each area keeps its own flag, which
 * wins when set explicitly to "true" or "false", so one area can be pointed at Django while the
 * rest stay on fixtures. Development mode is always required: a production build can never
 * enable fixtures, whatever the flags say.
 */
export function previewEnabled(
  development: boolean,
  areaFlag: unknown,
  masterFlag: unknown,
): boolean {
  if (!development) return false;
  if (areaFlag === "true") return true;
  if (areaFlag === "false") return false;
  return masterFlag === "true";
}
