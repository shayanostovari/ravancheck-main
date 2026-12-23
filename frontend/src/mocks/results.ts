import { WorkspaceApiError } from "@/types/workspace";
import type {
  AnswerRow,
  ComparisonData,
  ComparisonInstrument,
  RawAnalysis,
  ReportEnvelope,
  ResultRow,
  ResultStatus,
  ResultsApi,
} from "@/types/results";
import { previewMatch, previewPage, previewRecords, previewWait } from "./workspace";

/*
 * SYNTHETIC preview reports for interface review only. Every number below is example data
 * typed by hand; nothing is scored, classified or interpreted here, and no real person exists.
 */
const DEMO = "داده نمونه — فقط برای بازبینی ظاهر رابط کاربری؛ گزارش بالینی معتبر نیست.";
const para = (topic: string) =>
  `این بند، متن نمایشی غیربالینی برای بخش «${topic}» است و فقط برای بررسی خوانایی پاراگراف‌های بلند در رابط کاربری نوشته شده است. در نسخه واقعی، متن این بخش به‌طور کامل از سامانه روانچک دریافت می‌شود و رابط کاربری هیچ واژه‌ای از آن را تغییر، خلاصه یا تکمیل نمی‌کند. فاصله سطرها، طول سطر و اندازه قلم باید حتی برای گزارش‌هایی با چند هزار واژه نیز خواندن را آسان نگه دارد. این متن درباره هیچ فرد یا نمره‌ای نتیجه‌ای بیان نمی‌کند.`;
const longDemo = [
  "خلاصه نتیجه",
  "تحلیل نمره یا پروفایل",
  "ابعاد و الگوهای برجسته",
  "برداشت‌ها و نکات قابل بررسی",
  "محورهای مصاحبه تخصصی",
  "منابع و نقاط قوت",
  "پیشنهادهای عملی",
  "داده‌های تکمیلی موردنیاز",
  "جمع‌بندی و اولویت‌های اقدام",
]
  .map((t, i) =>
    [
      `## ${t}`,
      para(t),
      i % 3 === 1 ? `- نمونه فهرست نشانه‌دار اول برای بخش ${t}\n- نمونه فهرست نشانه‌دار دوم` : "",
      i % 3 === 2 ? "1. نمونه مورد شماره‌دار نخست\n2. نمونه مورد شماره‌دار دوم" : "",
      i < 2 ? para(`${t} — ادامه`) : "",
    ]
      .filter(Boolean)
      .join("\n\n"),
  )
  .join("\n\n");
const scale =
  (group: string, kind: string) => (code: string, name: string, value: number | null) => ({
    group,
    code,
    name,
    value,
    score_kind: kind,
  });
const miniMultScales = [
  ...(
    [
      ["Hs", "خودبیمارانگاری", 5],
      ["D", "افسردگی", 9],
      ["Hy", "هیستری", 9],
      ["Pd", "انحراف روانی‌اجتماعی", 8],
      ["Pa", "پارانویا", 5],
      ["Pt", "ضعف روانی", 9],
      ["Sc", "اسکیزوفرنی", 9],
      ["Ma", "هیپومانیا", 5],
    ] as const
  ).map(([c, n, v]) => scale("clinical_raw", "raw")(c, n, v)),
  ...(
    [
      ["Hs", "خودبیمارانگاری", 8],
      ["D", "افسردگی", 9],
      ["Hy", "هیستری", 9],
      ["Pd", "انحراف روانی‌اجتماعی", 10],
      ["Pa", "پارانویا", 5],
      ["Pt", "ضعف روانی", 14],
      ["Sc", "اسکیزوفرنی", 14],
      ["Ma", "هیپومانیا", 6],
    ] as const
  ).map(([c, n, v]) => scale("clinical_k", "k_corrected_raw")(c, n, v)),
];
function miniMult(interpretation: "ready" | "processing"): RawAnalysis {
  return {
    success: true,
    test_code: "mini_mult_71",
    canonical_test_code: "mini_mult_71",
    analysis_status: interpretation === "ready" ? "ready" : "processing",
    scoring_status: "PROFILE",
    interpretation_status: interpretation,
    interpretation:
      interpretation === "ready"
        ? { source: "ai", text: `# یادداشت نمایشی\n${DEMO}\n\n${longDemo}` }
        : null,
    clinician_contract: {
      contract_version: "preview-1",
      instrument: {
        code: "Mini-Mult 71",
        name: "Mini-Mult کینکانون – فرم ۷۱ آیتمی",
        english_name: "Mini-Mult (Kincannon), 71-item form",
        form_version: "mini_mult_71_fa_ravancheck_wp_v2",
      },
      scoring_status: "PROFILE",
      ai_policy: { interpretation_source: "ai" },
      primary_score: null,
      total_score: null,
      t_scores: null,
      scales: miniMultScales,
      validity: {
        status: "undetermined",
        label: "اعتبار پروفایل تعیین نشده است",
        scales: [
          { code: "L", name: "دروغ‌سنجی", value: 1, score_kind: "raw" },
          { code: "F", name: "بسامد نامتعارف", value: 8, score_kind: "raw" },
          { code: "K", name: "تصحیح", value: 5, score_kind: "raw" },
        ],
      },
      norms_applied: false,
      cutoffs_applied: false,
      risk_flags: [],
      scientific: {
        score_type: "mini_mult_71_source_pinned_raw_profile",
        tier_label: "نمره/پروفایل خام؛ هنجار کامل اعمال نشده است",
        standardized_scoring_applied: false,
        diagnostic_use: false,
        scoring_method_label: "نمره خام و نمره خام اصلاح‌شده با K (مقادیر نمونه)",
        review_status_label: "داده نمونه — بدون بازبینی",
        references: [],
      },
      limitations: [DEMO],
      presentation: {
        result_type: "multidimensional_profile",
        groups: [
          { id: "clinical_raw", title: "مقیاس‌های بالینی — نمره خام", chart: "bar" },
          { id: "clinical_k", title: "مقیاس‌های بالینی — نمره خام اصلاح‌شده با K", chart: "bar" },
        ],
      },
    },
    result: {
      responses: {
        total: 71,
        breakdown: [
          { label: "پاسخ «درست»", value: 36 },
          { label: "پاسخ «نادرست»", value: 35 },
        ],
      },
      form_variant: "wp_v2",
    },
  };
}
function contract(extra: Record<string, unknown>, top: Record<string, unknown> = {}): RawAnalysis {
  return {
    success: true,
    interpretation_status: "ready",
    ...top,
    clinician_contract: {
      contract_version: "preview-1",
      limitations: [DEMO],
      ...extra,
    },
  };
}
const dassValues: Record<string, [number, number, number]> = {
  a15: [12, 8, 14],
  a16: [10, 9, 12],
  a17: [9, 7, 13],
  a18: [8, 7, 11],
};
const dass = (id: string) => {
  const [d, a, s] = dassValues[id] ?? [0, 0, 0];
  return contract(
    {
      instrument: {
        code: "DASS-21",
        name: "مقیاس افسردگی، اضطراب و استرس",
        english_name: "Depression Anxiety Stress Scales (21-item)",
        form_version: id === "a15" ? "dass21_fa_v1" : "dass21_fa_v2",
      },
      scoring_status: "COMPLETE",
      ai_policy: { interpretation_source: "deterministic" },
      scales: [
        { group: "sub", code: "D", name: "افسردگی", value: d, score_kind: "raw" },
        { group: "sub", code: "A", name: "اضطراب", value: a, score_kind: "raw" },
        { group: "sub", code: "S", name: "استرس", value: s, score_kind: "raw" },
      ],
      norms_applied: false,
      cutoffs_applied: false,
      risk_flags: [],
      scientific: { tier_label: "نمره خام زیرمقیاس‌ها", diagnostic_use: false },
      presentation: {
        result_type: "subscales",
        groups: [{ id: "sub", title: "زیرمقیاس‌ها — نمره خام", chart: "bar" }],
      },
    },
    {
      interpretation: {
        source: "deterministic",
        sections: [{ title: "توضیح نمایشی", body: `${DEMO}\n\n${para("زیرمقیاس‌ها")}` }],
      },
    },
  );
};
const reports: Record<string, RawAnalysis> = {
  a10: miniMult("ready"),
  a3: miniMult("processing"),
  a1: contract(
    {
      instrument: {
        code: "NEO",
        name: "پرسشنامه شخصیت پنج‌عاملی",
        english_name: "NEO Personality Inventory",
        form_version: "neo60_fa_preview",
      },
      scoring_status: "COMPLETE",
      ai_policy: { interpretation_source: "ai" },
      scales: [
        ["N", "روان‌رنجورخویی", 24],
        ["E", "برون‌گرایی", 31],
        ["O", "گشودگی به تجربه", 28],
        ["A", "توافق‌پذیری", 33],
        ["C", "وظیفه‌شناسی", 35],
      ].map(([c, n, v]) => ({ group: "domains", code: c, name: n, value: v, score_kind: "raw" })),
      norms_applied: false,
      cutoffs_applied: false,
      risk_flags: [],
      scientific: {
        tier_label: "نمره خام ابعاد",
        diagnostic_use: false,
        review_required: true,
        limitations: ["هنجار ایرانی برای این فرم نمایشی در دسترس نیست (محدودیت نمونه)."],
      },
      presentation: {
        result_type: "multidimensional_profile",
        groups: [{ id: "domains", title: "ابعاد پنج‌گانه — نمره خام", chart: "bar" }],
      },
    },
    { interpretation: { source: "ai", text: longDemo } },
  ),
  a6: contract(
    {
      instrument: {
        code: "BAI",
        name: "پرسشنامه اضطراب بک",
        english_name: "Beck Anxiety Inventory",
        form_version: "bai_fa_preview",
      },
      scoring_status: "COMPLETE",
      primary_score: {
        label: "نمره کل",
        value: 17,
        score_kind: "raw",
        classification_label: "طبقه نمونه از سامانه",
      },
      classification: { label: "طبقه نمونه از سامانه" },
      norms_applied: false,
      cutoffs_applied: true,
      risk_flags: [],
      scientific: { tier_label: "نمره کل خام", diagnostic_use: false },
      presentation: { result_type: "single_score" },
    },
    {
      interpretation: {
        source: "unknown",
        sections: [{ title: "توضیح نمایشی", body: `${DEMO}\n\n${para("نمره کل")}` }],
      },
    },
  ),
  a11: contract(
    {
      instrument: {
        code: "MBTI",
        name: "نشانگر تیپ‌های شخصیتی",
        english_name: "Myers–Briggs Type Indicator",
        form_version: "mbti_fa_preview",
      },
      scoring_status: "COMPLETE",
      ai_policy: { interpretation_source: "ai" },
      profile: {
        type_code: "INFJ",
        label: "تیپ نمونه از سامانه",
        description: "توضیح تیپ در نسخه واقعی از سامانه دریافت می‌شود (متن نمونه).",
      },
      scales: [
        ["E–I", "برون‌گرایی – درون‌گرایی", 14],
        ["S–N", "حسی – شهودی", 18],
        ["T–F", "فکری – احساسی", 12],
        ["J–P", "داوری – ادراکی", 16],
      ].map(([c, n, v]) => ({ group: "pref", code: c, name: n, value: v, score_kind: "raw" })),
      risk_flags: [],
      scientific: { tier_label: "ترجیحات خام", diagnostic_use: false },
      presentation: {
        result_type: "personality_type",
        groups: [{ id: "pref", title: "ترجیحات — نمره خام" }],
      },
    },
    {
      interpretation: {
        source: "ai",
        text: `## خلاصه نتیجه\n${para("تیپ شخصیتی")}\n\n## پیشنهادهای عملی\n${para("پیشنهادها")}`,
      },
    },
  ),
  a12: contract(
    {
      instrument: { code: "RS-Preview", name: "رضایت از رابطه (نمونه)", english_name: null },
      scoring_status: "COMPLETE",
      presentation: { result_type: "text_only" },
    },
    {
      interpretation: `## جمع‌بندی\n${DEMO}\n\n${para("جمع‌بندی")}\n\n- مورد نمونه اول\n- مورد نمونه دوم`,
    },
  ),
  a8: contract(
    {
      instrument: {
        code: "Raven",
        name: "ماتریس‌های پیش‌رونده ریون",
        english_name: "Raven's Progressive Matrices",
      },
      scoring_status: "PARTIAL",
      primary_score: { label: "نمره کل", value: null, score_kind: "raw" },
      scales: [
        { group: "sets", code: "A", name: "مجموعه A", value: 10, score_kind: "raw" },
        { group: "sets", code: "B", name: "مجموعه B", value: null, score_kind: "raw" },
        { group: "sets", code: "C", name: "مجموعه C", value: 7, score_kind: null },
      ],
      presentation: { result_type: "subscales", groups: [{ id: "sets", title: "مجموعه‌ها" }] },
    },
    {
      interpretation_status: "unavailable",
      interpretation_message: "برای این آزمون تحلیل متنی ارائه نمی‌شود (پیام نمونه).",
    },
  ),
  a13: contract(
    {
      instrument: {
        code: "BDI-II",
        name: "پرسشنامه افسردگی بک",
        english_name: "Beck Depression Inventory-II",
      },
      scoring_status: "COMPLETE",
      primary_score: { label: "نمره کل", value: 21, score_kind: "raw" },
      risk_flags: ["item_9_endorsed"],
      presentation: {
        result_type: "single_score",
        notices: ["هشدار نمونه از سامانه: پاسخ یکی از پرسش‌ها نیازمند بررسی تخصصی است."],
      },
    },
    {
      interpretation_status: "failed",
      interpretation_error_code: "PREVIEW_GENERATION_ERROR",
      scoring_status: "PARTIAL",
    },
  ),
  ...Object.fromEntries(Object.keys(dassValues).map((id) => [id, dass(id)])),
};
const analysisStatus = (id: string): ResultStatus => {
  const s = reports[id]?.["interpretation_status"];
  return s === "ready" || s === "processing" || s === "failed" ? s : "unavailable";
};
const typeLabel: Record<string, string> = {
  multidimensional_profile: "پروفایل چندبعدی",
  personality_type: "تیپ شخصیتی",
  single_score: "نمره واحد",
  subscales: "زیرمقیاس‌ها",
  text_only: "تحلیل متنی",
};
const RESTRICTED =
  "مهلت مشاهده نتایج این دوره اشتراک به پایان رسیده است. با تمدید اشتراک، نتایج قبلی دوباره در دسترس قرار می‌گیرد. (پیام نمونه)";
function rows(): ResultRow[] {
  const patients = previewRecords.patients();
  return previewRecords
    .assignments()
    .filter((a) => a.status === "completed" && a.completedAt)
    .map((a) => {
      const presentation = (
        reports[a.id]?.["clinician_contract"] as
          { presentation?: { result_type?: string } } | undefined
      )?.presentation;
      const restricted = !a.capabilities.canViewReport;
      return {
        id: a.id,
        patientId: a.patientId,
        patientName: a.patientName,
        patientInitials: a.patientInitials,
        patientCode: patients.find((p) => p.id === a.patientId)?.code ?? "",
        assessmentId: a.assessmentId,
        assessmentName: a.assessmentName,
        assessmentCode: a.assessmentCode,
        completedAt: a.completedAt as string,
        analysisStatus: analysisStatus(a.id),
        resultTypeLabel: typeLabel[presentation?.result_type ?? ""] ?? null,
        capabilities: {
          canViewReport: !restricted,
          canViewPatient: true,
          canDownloadPdf: !restricted && analysisStatus(a.id) === "ready",
        },
        restrictionReason: restricted ? RESTRICTED : null,
      };
    });
}
function answers(id: string): AnswerRow[] {
  const a = previewRecords.assignments().find((x) => x.id === id);
  const count =
    previewRecords.assessments().find((x) => x.id === a?.assessmentId)?.questionCount ?? 10;
  const imageTest = a?.assessmentId === "raven";
  return Array.from({ length: count }, (_, i) => {
    const n = i + 1;
    if (imageTest)
      return {
        number: n,
        question: `پرسش تصویری نمونه شماره ${n}`,
        kind: "image",
        answers: [`گزینه ${(n % 6) + 1}`],
        imageUrl: null,
      };
    if (a?.assessmentId === "rel-sat" && n % 4 === 0)
      return {
        number: n,
        question: `متن نمونه پرسش چندگزینه‌ای ${n}`,
        kind: "multiple",
        answers: ["گزینه نمونه الف", "گزینه نمونه ج"],
        imageUrl: null,
      };
    const binary = a?.assessmentId === "mini-mult";
    return {
      number: n,
      question: `متن نمونه پرسش شماره ${n}؛ متن واقعی پرسش از سامانه روانچک دریافت می‌شود.`,
      kind: "single",
      answers: [
        binary ? (n % 2 ? "درست" : "نادرست") : (["هرگز", "گاهی", "اغلب", "همیشه"][n % 4] as string),
      ],
      imageUrl: null,
    };
  });
}
function comparison(patientId: string): ComparisonData {
  const p = previewRecords.patients().find((x) => x.id === patientId);
  if (!p) throw new WorkspaceApiError("notFound", "این پرونده پیدا نشد یا به حساب شما تعلق ندارد.");
  const done = rows().filter((r) => r.patientId === patientId && r.capabilities.canViewReport);
  const byTest = new Map<string, ResultRow[]>();
  for (const r of done) byTest.set(r.assessmentId, [...(byTest.get(r.assessmentId) ?? []), r]);
  const instruments: ComparisonInstrument[] = [...byTest.entries()].map(([assessmentId, list]) => {
    const c = reports[list[0]?.id ?? ""]?.["clinician_contract"] as
      | {
          scales?: { code: string; name: string; value: number | null; group: string }[];
          instrument?: { form_version?: string };
        }
      | undefined;
    const firstGroup = c?.scales?.[0]?.group;
    const scales = (c?.scales ?? []).filter((s) => s.group === firstGroup);
    const results = [...list]
      .sort((x, y) => x.completedAt.localeCompare(y.completedAt))
      .map((r) => {
        const rc = reports[r.id]?.["clinician_contract"] as typeof c;
        const version = rc?.instrument?.form_version ?? null;
        const compatible = version !== "dass21_fa_v1";
        return {
          resultId: r.id,
          completedAt: r.completedAt,
          formVersion: version,
          compatible,
          incompatibilityReason: compatible
            ? null
            : "این نتیجه با نسخه متفاوتی از آزمون ثبت شده و قابل مقایسه با سایر نتایج نیست. (پیام نمونه)",
          values: Object.fromEntries(
            (rc?.scales ?? []).filter((s) => s.group === firstGroup).map((s) => [s.code, s.value]),
          ),
        };
      });
    const comparable = results.filter((r) => r.compatible).length >= 2;
    return {
      assessmentId,
      name: list[0]?.assessmentName ?? "",
      code: list[0]?.assessmentCode ?? "",
      scoreKindLabel: scales.length ? "نمره خام" : null,
      comparable,
      unavailableReason: comparable
        ? null
        : "برای مقایسه، دست‌کم دو نتیجه سازگار از این آزمون لازم است. (پیام نمونه)",
      notes: comparable
        ? [
            "یادداشت نمونه: مقادیر فقط کنار هم نمایش داده می‌شوند و درباره بهبود یا وخامت نتیجه‌ای گرفته نمی‌شود.",
          ]
        : [],
      limitations: [DEMO, "هنجار جمعیتی بر این نمرات اعمال نشده است."],
      scales: scales.map(({ code, name }) => ({ code, name })),
      results,
    };
  });
  return {
    patient: { id: p.id, name: `${p.firstName} ${p.lastName}`, code: p.code, initials: p.initials },
    canCompare: true,
    restriction: null,
    instruments: instruments.sort((x, y) => Number(y.comparable) - Number(x.comparable)),
  };
}
export const previewResultsApi: ResultsApi = {
  listResults: (q) => {
    const all = rows();
    const sorted = all
      .filter(
        (r) =>
          (!q.assessment || r.assessmentId === q.assessment) &&
          (!q.patient || r.patientId === q.patient) &&
          (q.status === "all" || r.analysisStatus === q.status) &&
          (!q.from || r.completedAt.slice(0, 10) >= q.from) &&
          (!q.to || r.completedAt.slice(0, 10) <= q.to) &&
          (!q.search ||
            previewMatch(
              `${r.patientName} ${r.assessmentName} ${r.assessmentCode} ${r.patientCode}`,
              q.search,
            )),
      )
      .sort((x, y) =>
        q.sort === "oldest"
          ? x.completedAt.localeCompare(y.completedAt)
          : q.sort === "patient"
            ? x.patientName.localeCompare(y.patientName, "fa")
            : y.completedAt.localeCompare(x.completedAt),
      );
    const count = (s: ResultStatus) => all.filter((r) => r.analysisStatus === s).length;
    const uniq = (pairs: [string, string][]) =>
      [...new Map(pairs)].map(([id, name]) => ({ id, name }));
    return previewWait({
      ...previewPage(sorted, q.page, 8),
      summary: {
        completed: all.length,
        ready: count("ready"),
        processing: count("processing"),
        failed: count("failed"),
      },
      filters: {
        assessments: uniq(all.map((r) => [r.assessmentId, r.assessmentName])),
        patients: uniq(all.map((r) => [r.patientId, r.patientName])),
      },
    });
  },
  getReport: (id) => {
    const row = rows().find((r) => r.id === id);
    if (!row)
      return Promise.reject(
        new WorkspaceApiError("notFound", "این گزارش پیدا نشد یا به حساب شما تعلق ندارد."),
      );
    const restricted = !!row.restrictionReason;
    const env: ReportEnvelope = {
      id,
      assessmentId: row.assessmentId,
      patient: { id: row.patientId, name: row.patientName, code: row.patientCode },
      completedAt: row.completedAt,
      generatedAt: row.analysisStatus === "ready" ? row.completedAt : null,
      capabilities: {
        canViewReport: !restricted,
        canDownloadPdf: row.capabilities.canDownloadPdf,
        canViewAnswers: !restricted,
        canViewPatient: true,
      },
      restriction: restricted ? { kind: "subscription", message: RESTRICTED } : null,
      analysis: restricted ? null : (reports[id] ?? null),
    };
    return previewWait(env);
  },
  listAnswers: (id, q) => {
    const all = answers(id);
    const filtered = all.filter(
      (a) => !q.search || previewMatch(`${a.number} ${a.question}`, q.search),
    );
    return previewWait({
      ...previewPage(filtered, q.page, 15),
      questionCount: all.length,
      answeredCount: all.length,
    });
  },
  getComparison: async (patientId) => {
    await previewWait(null);
    return comparison(patientId);
  },
  downloadPdf: async () => {
    await previewWait(null, 600);
    throw new WorkspaceApiError(
      "unavailable",
      "در حالت پیش‌نمایش فایل PDF ساخته نمی‌شود. پس از اتصال سامانه روانچک، فایل تحلیل از همان سامانه دریافت می‌شود.",
    );
  },
};

/** Synthetic report structures reused by the isolated clinic preview (never production data). */
export const previewReportTemplates: Readonly<Record<string, RawAnalysis>> = reports;
export const previewResultTypeLabels: Readonly<Record<string, string>> = typeLabel;
