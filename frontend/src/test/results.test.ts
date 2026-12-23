import { describe, expect, it } from "vitest";
import { resultsApi } from "@/services/results-api";
import { previewResultsApi } from "@/mocks/results";
import { normalizeReport, NOTICE, splitInterpretation } from "@/features/results/adapter";
import type { ReportEnvelope } from "@/types/results";

const env = (analysis: Record<string, unknown>): ReportEnvelope => ({
  id: "x",
  assessmentId: "t",
  patient: { id: "p", name: "n", code: "c" },
  completedAt: "2026-01-01T00:00:00Z",
  generatedAt: null,
  capabilities: {
    canViewReport: true,
    canDownloadPdf: false,
    canViewAnswers: true,
    canViewPatient: true,
  },
  restriction: null,
  analysis,
});
describe("Phase 3 report presentation", () => {
  it("production never loads preview reports", async () => {
    const api = await resultsApi(false);
    await expect(api.getReport("a10")).rejects.toMatchObject({ kind: "unavailable" });
    await expect(api.downloadPdf("a10")).rejects.toMatchObject({ kind: "unavailable" });
  });
  it("keeps real submission metadata while analysis stays explicitly unavailable", () => {
    const m = normalizeReport({
      ...env({}),
      assessment: { id: "t", name: "فرم مصنوعی", code: "synthetic", versionId: "v1", versionNumber: 1, versionLabel: "1", questionCount: 2 },
      submission: { id: "s1", status: "submitted", submittedAt: "2026-01-01T01:00:00Z", answeredQuestionCount: 1, questionCount: 2 },
      analysisStatus: "unavailable",
      analysis: null,
    });
    expect(m.assessment?.versionId).toBe("v1");
    expect(m.submission?.answeredQuestionCount).toBe(1);
    expect(m.analysisAvailable).toBe(false);
    expect(m.resultTypeLabel).toBe("تحلیل در دسترس نیست");
    expect(m.scoringLabel).toBe("اطلاعات نمره‌گذاری موجود نیست");
    expect(m.primary).toBeNull();
    expect(m.interpretation).toBeNull();
  });
  it("keeps null scores null and never invents a total", () => {
    const m = normalizeReport(
      env({ clinician_contract: { scales: [{ code: "A", value: null, score_kind: "raw" }] } }),
    );
    expect(m.groups[0]?.scales[0]?.value).toBeNull();
    expect(m.primary).toBeNull();
  });
  it("Mini-Mult preview keeps raw and K-corrected scores distinct and validity undetermined", async () => {
    const m = normalizeReport(await previewResultsApi.getReport("a10"));
    const raw = m.groups.find((g) => g.id === "clinical_raw");
    const k = m.groups.find((g) => g.id === "clinical_k");
    expect(raw?.kindLabel).toBe("نمره خام");
    expect(k?.kindLabel).toBe("نمره خام اصلاح‌شده با K");
    expect(raw?.scales.find((s) => s.code === "Pt")?.value).toBe(9);
    expect(k?.scales.find((s) => s.code === "Pt")?.value).toBe(14);
    expect(m.validity?.status).toBe("undetermined");
    expect(m.notices).toContain(NOTICE.norms);
    expect(m.primary).toBeNull();
  });
  it("prefers the top-level contract and records conflicting duplicates", () => {
    const m = normalizeReport(
      env({
        primary_score: { value: 3 },
        clinician_contract: { primary_score: { value: 5 } },
        result: { clinician_contract: { primary_score: { value: 9 } } },
      }),
    );
    expect(m.contractSource).toBe("top");
    expect(m.primary?.value).toBe(5);
    expect(m.conflicts).toContain("primary_score");
  });
  it("uses result.clinician_contract only as a fallback", () => {
    expect(
      normalizeReport(env({ result: { clinician_contract: { scales: [] } } })).contractSource,
    ).toBe("nested");
  });
  it("shows no AI badge when the source is unknown", () => {
    expect(normalizeReport(env({ interpretation: "متن" })).interpretation?.source).toBe("unknown");
  });
  it("an empty risk_flags array stays a list, not a safety verdict", () => {
    expect(normalizeReport(env({ clinician_contract: { risk_flags: [] } })).riskFlags).toEqual([]);
    expect(normalizeReport(env({})).riskFlags).toBeNull();
  });
  it("preserves interpretation wording when splitting headings", () => {
    const s = splitInterpretation("## الف\nمتن یک.\n\n## ب\n- مورد");
    expect(s.map((x) => x.title)).toEqual(["الف", "ب"]);
    expect(s[0]?.body).toBe("متن یک.");
  });
  it("preview PDF download never fakes success", async () => {
    await expect(previewResultsApi.downloadPdf("a10")).rejects.toMatchObject({
      kind: "unavailable",
    });
  });
  it("comparison marks a different form version incompatible", async () => {
    const c = await previewResultsApi.getComparison("p1");
    const dass = c.instruments.find((i) => i.assessmentId === "dass-21");
    expect(dass?.results.find((r) => r.resultId === "a15")?.compatible).toBe(false);
    expect(dass?.comparable).toBe(true);
  });
});
