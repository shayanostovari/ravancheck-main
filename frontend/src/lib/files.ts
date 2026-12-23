import { toast } from "sonner";

export interface FileRules {
  /** Value of a file input `accept` attribute (MIME types, `type/*` or `.ext`), or null. */
  accept: string | null;
  maxSizeBytes: number | null;
}
/**
 * Usability check of a locally chosen file against rules supplied by Django, for both the file
 * picker and drag-and-drop. It is not a security control: Django validates every upload again.
 */
export function fileRuleProblem(file: File, rules: FileRules): "type" | "size" | null {
  const accepted = (rules.accept ?? "")
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  const type = file.type.toLowerCase();
  const matches =
    accepted.length === 0 ||
    accepted.some((a) =>
      a.endsWith("/*")
        ? type.startsWith(a.slice(0, -1))
        : a.startsWith(".")
          ? file.name.toLowerCase().endsWith(a)
          : a === type,
    );
  if (!matches) return "type";
  if (rules.maxSizeBytes !== null && file.size > rules.maxSizeBytes) return "size";
  return null;
}
const MESSAGES = {
  type: "قالب این فایل پذیرفته نمی‌شود.",
  size: "حجم این فایل بیشتر از حد مجاز است.",
} as const;
/** Returns true when the file may be used; otherwise tells the user why it was not taken. */
export function acceptFile(file: File, rules: FileRules): boolean {
  const problem = fileRuleProblem(file, rules);
  if (problem) toast.error(MESSAGES[problem]);
  return problem === null;
}
