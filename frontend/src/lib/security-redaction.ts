const UNICODE_DIGIT = "[0-9۰-۹٠-٩]";
const MOBILE = new RegExp(
  `(?<!${UNICODE_DIGIT})(?:\\+?98|0)?9${UNICODE_DIGIT}{9}(?!${UNICODE_DIGIT})`,
  "g",
);
const SECRET_QUERY =
  /([?&](?:access_token|authorization|challenge|code|mobile|otp|password|phone|quote|recoverycontext|secret|session|token)=)[^&#\s]*/gi;

/** Redact secrets and personal identifiers before an error string reaches server logs. */
export function redactSensitiveText(value: string): string {
  return value
    .replace(/\/assessment\/[^/?#\s]+/g, "/assessment/[redacted]")
    .replace(SECRET_QUERY, "$1[redacted]")
    .replace(MOBILE, "[mobile redacted]");
}
