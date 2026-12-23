import type { ReportEnvelope, RawAnalysis } from "@/types/results";

/*
 * Presentation mapping for Django analysis JSON (documented in .lovable/dashboard-phase-3.md).
 * 1. Contract source: top-level `clinician_contract`; otherwise `result.clinician_contract`.
 * 2. Duplicated fields (primary_score, classification, scoring_status): the contract wins and
 *    any differing top-level copy is listed as a conflict in technical details — never merged.
 * 3. Interpretation state: `interpretation_status`, else `analysis_status`.
 * 4. AI badge only when the backend names the source "ai"; unknown sources get no badge.
 * 5. Notices are fixed wording for explicit false/null flags. Nothing here computes a score,
 *    severity, cutoff, validity or diagnosis.
 */
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : null;
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const bool = (v: unknown) => (typeof v === "boolean" ? v : null);
const arr = (v: unknown) => (Array.isArray(v) ? v : []);
const strings = (v: unknown) =>
  arr(v)
    .map(str)
    .filter((s): s is string => s !== null);

export type InterpretationState = "ready" | "processing" | "unavailable" | "failed" | "restricted";
export interface Score {
  code: string | null;
  name: string;
  value: number | null;
  kind: string | null;
  kindLabel: string;
  range: string | null;
  classification: string | null;
  interpretation: string | null;
}
export interface ScaleGroup {
  id: string;
  title: string;
  kindLabel: string | null;
  chart: boolean;
  scales: Score[];
}
export interface InterpretationSection {
  id: string;
  title: string | null;
  body: string;
}
export interface ReportModel {
  id: string;
  assessment: NonNullable<ReportEnvelope["assessment"]> | null;
  submission: NonNullable<ReportEnvelope["submission"]> | null;
  analysisAvailable: boolean;
  patient: ReportEnvelope["patient"];
  psychologist: { id: string; name: string } | null;
  completedAt: string;
  generatedAt: string | null;
  capabilities: ReportEnvelope["capabilities"];
  restriction: ReportEnvelope["restriction"];
  contractSource: "top" | "nested" | "none";
  contractVersion: string | null;
  instrument: { name: string | null; englishName: string | null; code: string | null };
  resultType: string | null;
  resultTypeLabel: string;
  scoringStatus: string | null;
  scoringLabel: string;
  interpretationState: InterpretationState;
  interpretationMessage: string | null;
  primary: Score | null;
  personality: { code: string | null; label: string | null; description: string | null } | null;
  classification: string | null;
  groups: ScaleGroup[];
  validity: {
    status: "valid" | "invalid" | "undetermined" | "unavailable";
    label: string | null;
    scales: Score[];
  } | null;
  responses: { total: number | null; items: { label: string; value: number | null }[] } | null;
  notices: string[];
  limitations: string[];
  riskFlags: string[] | null;
  interpretation: {
    source: "ai" | "deterministic" | "unknown";
    sections: InterpretationSection[];
  } | null;
  scientific: { label: string; value: string }[];
  references: { citation: string; doi: string | null }[];
  technical: { label: string; value: string }[];
  conflicts: string[];
  unknownFields: string[];
}
export const KIND_LABELS: Record<string, string> = {
  raw: "نمره خام",
  k_corrected_raw: "نمره خام اصلاح‌شده با K",
  corrected: "نمره اصلاح‌شده",
  standard: "نمره استاندارد",
  t_score: "نمره استاندارد (T)",
  percentile: "رتبه درصدی",
};
export const RESULT_TYPE_LABELS: Record<string, string> = {
  single_score: "نمره واحد",
  multidimensional_profile: "پروفایل چندبعدی",
  personality_type: "تیپ شخصیتی",
  subscales: "زیرمقیاس‌ها",
  text_only: "تحلیل متنی",
};
const SCORING_LABELS: Record<string, string> = {
  COMPLETE: "نمره‌گذاری کامل",
  PROFILE: "پروفایل خام محاسبه شده",
  PARTIAL: "نمره‌گذاری ناقص",
  PENDING: "در انتظار نمره‌گذاری",
  UNAVAILABLE: "نمره‌گذاری در دسترس نیست",
};
export const NOTICE = {
  norms: "نمرات این آزمون به‌صورت خام گزارش شده‌اند و هنجار جمعیتی بر آن‌ها اعمال نشده است.",
  cutoffs: "نقاط برش بالینی بر این نمرات اعمال نشده است.",
  standardized: "نمره‌گذاری استاندارد برای این گزارش در دسترس نیست.",
  validity:
    "اعتبار پروفایل تعیین نشده است؛ وجود نمرات مقیاس‌های اعتبار به معنای معتبر بودن پروفایل نیست.",
  review: "این گزارش نیازمند بازبینی علمی است.",
  diagnostic: "این آزمون به‌تنهایی برای تشخیص روان‌پزشکی به کار نمی‌رود.",
  risk: "نبود هشدار خطر در این گزارش به معنای نبود خطر بالینی نیست.",
};
const kindLabel = (kind: string | null, label: unknown) =>
  str(label) ?? (kind ? (KIND_LABELS[kind] ?? kind) : "نوع نمره مشخص نشده");
function score(v: unknown, fallbackKind: string | null = null): Score | null {
  const o = obj(v);
  if (!o) return null;
  const kind = str(o["score_kind"]) ?? fallbackKind;
  return {
    code: str(o["code"]),
    name: str(o["name"]) ?? str(o["label"]) ?? str(o["code"]) ?? "مقیاس بدون نام",
    value: num(o["value"]),
    kind,
    kindLabel: kindLabel(kind, o["score_kind_label"]),
    range: str(o["range_label"]),
    classification: str(o["classification_label"]),
    interpretation: str(o["interpretation"]),
  };
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const KNOWN_RESULT_KEYS = new Set(["clinician_contract", "responses", "answers_summary"]);

/** Splits backend plain text into sections at `#`/`##` headings without changing wording. */
export function splitInterpretation(text: string): InterpretationSection[] {
  const sections: InterpretationSection[] = [];
  let current: InterpretationSection = { id: "s0", title: null, body: "" };
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const heading = /^#{1,3}\s+(.+)$/.exec(line.trim());
    if (heading?.[1]) {
      if (current.title || current.body.trim()) sections.push(current);
      current = { id: `s${sections.length + 1}`, title: heading[1].trim(), body: "" };
    } else current.body += `${line}\n`;
  }
  if (current.title || current.body.trim()) sections.push(current);
  return sections.map((s) => ({ ...s, body: s.body.trim() }));
}
export type Block = { type: "p"; text: string } | { type: "ul" | "ol"; items: string[] };
/** Turns plain text into paragraphs and lists for safe React rendering (no HTML is parsed). */
export function textBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const line of text.split("\n")) {
    const t = line.trim();
    const bullet = /^[-•*]\s+(.+)$/.exec(t);
    const numbered = /^[0-9۰-۹]+[.)]\s+(.+)$/.exec(t);
    const last = blocks[blocks.length - 1];
    if (bullet?.[1] || numbered?.[1]) {
      const type = bullet ? "ul" : "ol";
      const item = (bullet?.[1] ?? numbered?.[1]) as string;
      if (last && last.type === type) last.items.push(item);
      else blocks.push({ type, items: [item] });
    } else if (!t) blocks.push({ type: "p", text: "" });
    else if (last && last.type === "p" && last.text) last.text += `\n${t}`;
    else blocks.push({ type: "p", text: t });
  }
  return blocks.filter((b) => b.type !== "p" || b.text);
}

export function normalizeReport(env: ReportEnvelope): ReportModel {
  const a: RawAnalysis = env.analysis ?? {};
  const result = obj(a["result"]);
  const top = obj(a["clinician_contract"]);
  const nested = obj(result?.["clinician_contract"]);
  const c: Obj = top ?? nested ?? {};
  const contractSource = top ? "top" : nested ? "nested" : "none";
  const conflicts: string[] = [];
  const pick = (key: string) => {
    if (c[key] !== undefined && a[key] !== undefined && !same(c[key], a[key])) conflicts.push(key);
    return c[key] !== undefined ? c[key] : a[key];
  };
  const instrument = obj(c["instrument"]) ?? {};
  const presentation = obj(c["presentation"]) ?? {};
  const scientific = obj(c["scientific"]) ?? {};
  const resultType = str(presentation["result_type"]);
  const scoringStatus = str(pick("scoring_status"));
  const classificationRaw = pick("classification");
  const classification = str(obj(classificationRaw)?.["label"]) ?? str(classificationRaw);

  const groupDefs = arr(presentation["groups"])
    .map(obj)
    .filter((g): g is Obj => g !== null);
  const scales = arr(c["scales"]).map((s) => ({
    group: str(obj(s)?.["group"]) ?? "main",
    s: score(s),
  }));
  const groups: ScaleGroup[] = [];
  for (const def of groupDefs.length ? groupDefs : [{ id: "main" }]) {
    const id = str(def["id"]) ?? "main";
    const items = scales
      .filter((x) => x.group === id)
      .map((x) => x.s)
      .filter((s): s is Score => !!s);
    if (!items.length) continue;
    groups.push({
      id,
      title: str(def["title"]) ?? "مقیاس‌ها",
      kindLabel:
        items[0] && items.every((s) => s.kind === items[0]?.kind) ? items[0].kindLabel : null,
      chart: def["chart"] === "bar",
      scales: items,
    });
  }
  const validityRaw = obj(c["validity"]);
  const vStatus = str(validityRaw?.["status"]);
  const validity = validityRaw
    ? {
        status: (["valid", "invalid", "undetermined"].includes(vStatus ?? "")
          ? vStatus
          : "unavailable") as "valid" | "invalid" | "undetermined" | "unavailable",
        label: str(validityRaw["label"]),
        scales: arr(validityRaw["scales"])
          .map((s) => score(s))
          .filter((s): s is Score => !!s),
      }
    : null;
  const profile = obj(c["profile"]);
  const responsesRaw = obj(result?.["responses"]);
  const normsApplied = bool(c["norms_applied"]);
  const cutoffsApplied = bool(c["cutoffs_applied"]);
  const standardized = bool(scientific["standardized_scoring_applied"]);
  const diagnosticUse = bool(scientific["diagnostic_use"]);
  const notices = [
    ...(normsApplied === false ? [NOTICE.norms] : []),
    ...(cutoffsApplied === false ? [NOTICE.cutoffs] : []),
    ...(standardized === false ? [NOTICE.standardized] : []),
    ...(validity && validity.status !== "valid" && validity.status !== "invalid"
      ? [NOTICE.validity]
      : []),
    ...(scientific["review_required"] === true ? [NOTICE.review] : []),
    ...(diagnosticUse === false ? [NOTICE.diagnostic] : []),
    ...strings(presentation["notices"]),
  ];
  const statusRaw = env.analysisStatus ?? str(a["interpretation_status"]) ?? str(a["analysis_status"]);
  const interpretationState: InterpretationState = (
    ["ready", "processing", "failed", "restricted"].includes(statusRaw ?? "")
      ? statusRaw
      : "unavailable"
  ) as InterpretationState;
  const interp = a["interpretation"];
  const interpObj = obj(interp);
  const policy = obj(c["ai_policy"]);
  const sourceRaw = str(interpObj?.["source"]) ?? str(policy?.["interpretation_source"]);
  const source = sourceRaw === "ai" || sourceRaw === "deterministic" ? sourceRaw : "unknown";
  let sections: InterpretationSection[] = [];
  if (typeof interp === "string") sections = splitInterpretation(interp);
  else if (interpObj) {
    const list = arr(interpObj["sections"])
      .map(obj)
      .filter((s): s is Obj => !!s);
    sections = list.length
      ? list.map((s, i) => ({ id: `s${i}`, title: str(s["title"]), body: str(s["body"]) ?? "" }))
      : splitInterpretation(str(interpObj["text"]) ?? "");
  }
  const det = str(a["deterministic_interpretation"]);
  if (!sections.length && det) sections = splitInterpretation(det);
  const label = (v: boolean | null, yes: string, no: string) =>
    v === null ? "اعلام نشده" : v ? yes : no;
  const sciRows: [string, string | null][] = [
    ["نام رسمی آزمون", str(instrument["name"])],
    ["نسخه آزمون", str(instrument["form_version"])],
    ["نسخه ترجمه", str(instrument["translation_version"])],
    ["نسخه کلید نمره‌گذاری", str(instrument["scoring_key_version"])],
    ["نسخه هنجار", str(instrument["norm_version"])],
    ["روش نمره‌گذاری", str(scientific["scoring_method_label"])],
    ["نوع نمره", str(scientific["tier_label"])],
    ["هنجار جمعیتی", normsApplied === null ? null : label(normsApplied, "اعمال شده", "اعمال نشده")],
    [
      "نقاط برش بالینی",
      cutoffsApplied === null ? null : label(cutoffsApplied, "اعمال شده", "اعمال نشده"),
    ],
    ["وضعیت بازبینی علمی", str(scientific["review_status_label"])],
  ];
  const tech: [string, string | null][] = [
    ["contract_version", str(c["contract_version"])],
    ["test_code", str(a["test_code"])],
    ["canonical_test_code", str(a["canonical_test_code"])],
    ["score_type", str(scientific["score_type"])],
    ["scoring_status", scoringStatus],
    ["scientific_status", str(c["scientific_status"])],
    ["interpretation_error_code", str(a["interpretation_error_code"])],
  ];
  const risk = c["risk_flags"];
  return {
    id: env.id,
    assessment: env.assessment ?? null,
    submission: env.submission ?? null,
    analysisAvailable: env.analysis !== null,
    patient: env.patient,
    psychologist: env.psychologist ?? null,
    completedAt: env.completedAt,
    generatedAt: env.generatedAt,
    capabilities: env.capabilities,
    restriction: env.restriction,
    contractSource,
    contractVersion: str(c["contract_version"]),
    instrument: {
      name: str(instrument["name"]) ?? env.assessment?.name ?? null,
      englishName: str(instrument["english_name"]),
      code: str(instrument["code"]) ?? env.assessment?.code ?? str(a["canonical_test_code"]) ?? str(a["test_code"]),
    },
    resultType,
    resultTypeLabel: !env.analysis ? "تحلیل در دسترس نیست" : resultType
      ? (RESULT_TYPE_LABELS[resultType] ?? "نوع نتیجه تعریف‌شده در سامانه")
      : "نامشخص",
    scoringStatus,
    scoringLabel: scoringStatus ? (SCORING_LABELS[scoringStatus] ?? scoringStatus) : env.analysis ? "اعلام نشده" : "اطلاعات نمره‌گذاری موجود نیست",
    interpretationState,
    interpretationMessage: str(a["interpretation_message"]),
    primary: score(pick("primary_score")),
    personality:
      profile && (str(profile["type_code"]) || str(profile["label"]))
        ? {
            code: str(profile["type_code"]),
            label: str(profile["label"]),
            description: str(profile["description"]),
          }
        : null,
    classification,
    groups,
    validity,
    responses: responsesRaw
      ? {
          total: num(responsesRaw["total"]),
          items: arr(responsesRaw["breakdown"])
            .map(obj)
            .filter((x): x is Obj => !!x)
            .map((x) => ({ label: str(x["label"]) ?? "", value: num(x["value"]) })),
        }
      : null,
    notices,
    limitations: [...strings(c["limitations"]), ...strings(scientific["limitations"])],
    riskFlags: Array.isArray(risk) ? strings(risk) : null,
    interpretation: sections.length ? { source, sections } : null,
    scientific: sciRows
      .filter((r): r is [string, string] => r[1] !== null)
      .map(([l, v]) => ({ label: l, value: v })),
    references: arr(scientific["references"])
      .map(obj)
      .filter((r): r is Obj => !!r && !!str(r["citation"]))
      .map((r) => ({ citation: str(r["citation"]) as string, doi: str(r["doi"]) })),
    technical: tech
      .filter((r): r is [string, string] => r[1] !== null)
      .map(([l, v]) => ({ label: l, value: v })),
    conflicts,
    unknownFields: result ? Object.keys(result).filter((k) => !KNOWN_RESULT_KEYS.has(k)) : [],
  };
}
