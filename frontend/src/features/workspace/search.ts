// Tolerant URL search parsers: unknown values fall back to defaults instead of failing.
export const text = (v: unknown) => (typeof v === "string" ? v.slice(0, 80) : "");
export const pick = <T extends string>(v: unknown, options: readonly T[], fallback: T): T =>
  options.includes(v as T) ? (v as T) : fallback;
export const pageNumber = (v: unknown) => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isInteger(n) && n > 0 && n < 1000 ? n : 1;
};
export const isoDay = (v: unknown) =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "";
