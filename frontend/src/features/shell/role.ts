// The account role is supplied by Django with the authenticated account. It is never read from
// the URL, browser storage, plan names or CMS content.
export type AccountRole = "psychologist" | "clinicManager";

/**
 * Presentation check only: a shell renders its pages when the backend-supplied role matches.
 * A missing role is treated as "not confirmed" for the clinic shell and tolerated for the
 * psychologist shell until Django adds the field. Django still enforces every request.
 */
export function roleAllowsShell(shell: AccountRole, supplied: unknown): boolean {
  if (supplied === undefined || supplied === null) return shell === "psychologist";
  return supplied === shell;
}
