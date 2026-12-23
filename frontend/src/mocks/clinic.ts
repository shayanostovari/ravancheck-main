import approvedLogo from "@/assets/ravancheck-logo.jpg.asset.json";
import type {
  ClinicActivity,
  ClinicApi,
  ClinicAssessmentAssignment,
  ClinicAssessmentResult,
  ClinicCapabilities,
  ClinicPatientRecord,
  ClinicPreviewScenario,
  ClinicPsychologistSummary,
  MembershipStatus,
} from "@/types/clinic";
import type {
  AnswerRow,
  ComparisonData,
  ComparisonInstrument,
  ReportEnvelope,
  ResultStatus,
} from "@/types/results";
import { WorkspaceApiError, type PatientDocument } from "@/types/workspace";
import { previewReportTemplates, previewResultTypeLabels } from "./results";
import { previewMatch, previewPage, previewWait } from "./workspace";

/*
 * SYNTHETIC clinic-manager preview, isolated from the psychologist preview and kept only in
 * this tab's memory. One fictional clinic, one manager and fictional psychologists/patients.
 * Counts below stand in for aggregates Django would compute; nothing here is authorization.
 * Assignments carry no access link or token on purpose.
 */
let scenario: ClinicPreviewScenario = "populated";
export function setClinicPreviewScenario(next: ClinicPreviewScenario) {
  scenario = next;
}
const SAMPLE = "(نمونه)";

type Member = {
  id: string;
  first: string;
  last: string;
  license: string | null;
  status: MembershipStatus;
  joined: string;
  ended: string | null;
};
const members: Member[] = [
  {
    id: "ps1",
    first: "نازنین",
    last: "احمدی",
    license: `ن-۰۰۰۰۱ ${SAMPLE}`,
    status: "active",
    joined: "2026-11-10",
    ended: null,
  },
  {
    id: "ps2",
    first: "کاوه",
    last: "رستمی",
    license: `ن-۰۰۰۰۲ ${SAMPLE}`,
    status: "active",
    joined: "2026-11-10",
    ended: null,
  },
  {
    id: "ps3",
    first: "الهام",
    last: "شریفی",
    license: null,
    status: "active",
    joined: "2026-11-12",
    ended: null,
  },
  {
    id: "ps4",
    first: "بهراد",
    last: "نیک‌پور",
    license: `ن-۰۰۰۰۴ ${SAMPLE}`,
    status: "active",
    joined: "2026-11-15",
    ended: null,
  },
  {
    id: "ps5",
    first: "مهسا",
    last: "توکلی",
    license: null,
    status: "active",
    joined: "2026-11-20",
    ended: null,
  },
  {
    id: "ps6",
    first: "سامان",
    last: "قاسمی",
    license: `ن-۰۰۰۰۶ ${SAMPLE}`,
    status: "pending",
    joined: "2026-12-01",
    ended: null,
  },
  {
    id: "ps7",
    first: "لیلا",
    last: "فرهادی",
    license: null,
    status: "inactive",
    joined: "2026-08-01",
    ended: "2026-11-01",
  },
];
// Two separate records share one name under different psychologists; they are never merged.
const patients: {
  id: string;
  first: string;
  last: string;
  code: string;
  ps: string;
  registered: string;
  details: { label: string; value: string }[];
}[] = [
  {
    id: "cp1",
    first: "سارا",
    last: "مرادی",
    code: "CL-2101",
    ps: "ps1",
    registered: "2026-09-08",
    details: [
      { label: "جنسیت", value: "زن" },
      { label: "تحصیلات", value: "کارشناسی ارشد" },
    ],
  },
  {
    id: "cp2",
    first: "علی",
    last: "رضایی",
    code: "CL-2102",
    ps: "ps1",
    registered: "2026-12-05",
    details: [{ label: "جنسیت", value: "مرد" }],
  },
  {
    id: "cp3",
    first: "مریم",
    last: "کریمی",
    code: "CL-2103",
    ps: "ps1",
    registered: "2026-12-03",
    details: [],
  },
  {
    id: "cp4",
    first: "سارا",
    last: "مرادی",
    code: "CL-2201",
    ps: "ps2",
    registered: "2026-12-02",
    details: [],
  },
  {
    id: "cp5",
    first: "رضا",
    last: "محمدی",
    code: "CL-2202",
    ps: "ps2",
    registered: "2026-11-09",
    details: [{ label: "تحصیلات", value: "کارشناسی" }],
  },
  {
    id: "cp6",
    first: "نیلوفر",
    last: "حسینی",
    code: "CL-2203",
    ps: "ps2",
    registered: "2026-11-19",
    details: [],
  },
  {
    id: "cp7",
    first: "امید",
    last: "جعفری",
    code: "CL-2301",
    ps: "ps3",
    registered: "2026-11-17",
    details: [],
  },
  {
    id: "cp8",
    first: "شیما",
    last: "اکبری",
    code: "CL-2302",
    ps: "ps3",
    registered: "2026-12-06",
    details: [],
  },
  {
    id: "cp9",
    first: "پویا",
    last: "صادقی",
    code: "CL-2401",
    ps: "ps4",
    registered: "2026-11-24",
    details: [],
  },
  {
    id: "cp10",
    first: "هستی",
    last: "نوروزی",
    code: "CL-2402",
    ps: "ps4",
    registered: "2026-11-30",
    details: [],
  },
  {
    id: "cp11",
    first: "آرش",
    last: "کیانی",
    code: "CL-2501",
    ps: "ps5",
    registered: "2026-11-26",
    details: [],
  },
  {
    id: "cp12",
    first: "ترانه",
    last: "موسوی",
    code: "CL-2601",
    ps: "ps6",
    registered: "2026-12-04",
    details: [],
  },
  {
    id: "cp13",
    first: "بهار",
    last: "زمانی",
    code: "CL-2701",
    ps: "ps7",
    registered: "2026-09-20",
    details: [],
  },
];
const catalog: Record<
  string,
  { name: string; code: string; category: [string, string]; questions: number }
> = {
  neo: { name: "شخصیت پنج‌عاملی", code: "NEO", category: ["personality", "شخصیت"], questions: 60 },
  "dass-21": {
    name: "افسردگی، اضطراب و استرس",
    code: "DASS-21",
    category: ["mood", "خلق و هیجان"],
    questions: 21,
  },
  mbti: { name: "تیپ‌های شخصیتی", code: "MBTI", category: ["personality", "شخصیت"], questions: 70 },
  "mini-mult": {
    name: "Mini-Mult کینکانون – فرم ۷۱ آیتمی",
    code: "Mini-Mult 71",
    category: ["clinical", "بالینی"],
    questions: 71,
  },
  bai: { name: "آزمون اضطراب بک", code: "BAI", category: ["anxiety", "اضطراب"], questions: 21 },
  bdi: {
    name: "آزمون افسردگی بک",
    code: "BDI-II",
    category: ["mood", "خلق و هیجان"],
    questions: 21,
  },
  raven: {
    name: "آزمون هوش ریون",
    code: "Raven",
    category: ["cognitive", "شناختی و هوش"],
    questions: 60,
  },
};
type Row = [
  id: string,
  patient: string,
  assessment: string,
  day: string,
  status: "pending" | "completed" | "expired",
  template?: string,
];
const rows: Row[] = [
  ["ca6", "cp2", "mbti", "2026-12-06", "pending"],
  ["ca14", "cp8", "dass-21", "2026-12-06", "pending"],
  ["ca5", "cp1", "neo", "2026-12-05", "completed", "a1"],
  ["ca7", "cp3", "mini-mult", "2026-12-04", "completed", "a3"],
  ["ca19", "cp12", "bai", "2026-12-04", "pending"],
  ["ca8", "cp4", "bai", "2026-12-03", "completed", "a6"],
  ["ca10", "cp5", "neo", "2026-12-02", "expired"],
  ["ca17", "cp10", "dass-21", "2026-12-01", "completed", "a18"],
  ["ca13", "cp7", "raven", "2026-11-29", "completed", "a8"],
  ["ca15", "cp9", "neo", "2026-11-27", "completed", "a1"],
  ["ca18", "cp11", "neo", "2026-11-26", "completed", "a1"],
  ["ca16", "cp9", "bai", "2026-11-25", "expired"],
  ["ca4", "cp1", "dass-21", "2026-11-22", "completed", "a18"],
  ["ca11", "cp6", "mini-mult", "2026-11-20", "completed", "a10"],
  ["ca12", "cp7", "mbti", "2026-11-18", "completed", "a11"],
  ["ca3", "cp1", "dass-21", "2026-11-14", "completed", "a17"],
  ["ca9", "cp5", "bdi", "2026-11-10", "completed", "a13"],
  ["ca2", "cp1", "dass-21", "2026-10-12", "completed", "a16"],
  ["ca20", "cp13", "bdi", "2026-09-25", "completed", "a13"],
  ["ca1", "cp1", "dass-21", "2026-09-10", "completed", "a15"],
];
const documents: Record<string, PatientDocument[]> = {
  cp1: [
    {
      id: "cd1",
      name: "معرفی‌نامه-نمونه.pdf",
      typeLabel: "PDF",
      sizeBytes: 248_000,
      uploadedAt: "2026-11-02T10:00:00+03:30",
      canView: true,
      canDownload: false,
    },
    {
      id: "cd2",
      name: "سابقه-ارجاع-نمونه.docx",
      typeLabel: "Word",
      sizeBytes: 61_000,
      uploadedAt: "2026-10-01T10:00:00+03:30",
      canView: true,
      canDownload: false,
    },
  ],
};
const RESTRICTED = "دسترسی به گزارش‌های بالینی برای حساب مدیر کلینیک فعال نشده است. (پیام نمونه)";
const at = (day: string, hour: number) => `${day}T${String(hour).padStart(2, "0")}:00:00+03:30`;
const fullName = (p: { first: string; last: string }) => `${p.first} ${p.last}`;
const initials = (p: { first: string; last: string }) => `${p.first.charAt(0)} ${p.last.charAt(0)}`;
const nextDay = (day: string) =>
  new Date(new Date(at(day, 10)).getTime() + 86_400_000).toISOString();

function capabilities(): ClinicCapabilities {
  const restricted = scenario === "restrictedReports";
  return {
    canViewPsychologists: true,
    canViewPatients: true,
    canViewPatientContact: false,
    canViewAssignments: true,
    canViewResults: true,
    canViewReports: !restricted,
    canViewAnswers: !restricted,
    canDownloadPdf: !restricted && scenario !== "pdfUnavailable",
    canViewDocuments: !restricted,
    canDownloadDocuments: false,
    canCompareResults: !restricted,
    canViewSubscription: true,
    canAccessSupport: true,
    canManageClinicLogo: false,
  };
}
/** The synthetic records visible in the current scenario, already "scoped" like Django would. */
function world() {
  const visibleMembers =
    scenario === "noPsychologists"
      ? []
      : scenario === "fewerMembers"
        ? members.slice(0, 2)
        : scenario === "moreMembers"
          ? members
          : members.slice(0, 4);
  const ids = new Set(visibleMembers.map((m) => m.id));
  const visiblePatients = scenario === "noPatients" ? [] : patients.filter((p) => ids.has(p.ps));
  const patientIds = new Set(visiblePatients.map((p) => p.id));
  const visibleRows = rows.filter(
    (r) => patientIds.has(r[1]) && !(scenario === "noResults" && r[4] === "completed"),
  );
  return { members: visibleMembers, patients: visiblePatients, rows: visibleRows };
}
const owner = (patientId: string) => {
  const p = patients.find((x) => x.id === patientId);
  const m = members.find((x) => x.id === p?.ps);
  return { patient: p, ref: { id: m?.id ?? "", name: m ? fullName(m) : "" } };
};
const analysisOf = (template: string | undefined): ResultStatus => {
  const s = template ? previewReportTemplates[template]?.["interpretation_status"] : null;
  return s === "ready" || s === "processing" || s === "failed" ? s : "unavailable";
};
function assignment(r: Row): ClinicAssessmentAssignment {
  const [id, patientId, assessmentId, day, status, template] = r;
  const { patient, ref } = owner(patientId);
  const test = catalog[assessmentId];
  const analysis = analysisOf(template);
  const caps = capabilities();
  return {
    id,
    patientId,
    patientName: patient ? fullName(patient) : "",
    patientInitials: patient ? initials(patient) : "",
    psychologist: ref,
    assessmentId,
    assessmentName: test?.name ?? "",
    assessmentCode: test?.code ?? "",
    assignedAt: at(day, 10),
    expiresAt: nextDay(day),
    completedAt: status === "completed" ? at(day, 15) : null,
    status,
    analysisStatus: analysis === "failed" ? "unavailable" : analysis,
    resultId: status === "completed" ? id : null,
    capabilities: {
      canViewPatient: caps.canViewPatients,
      canViewReport: status === "completed" && caps.canViewReports,
    },
  };
}
function result(r: Row): ClinicAssessmentResult {
  const a = assignment(r);
  const caps = capabilities();
  const analysis = analysisOf(r[5]);
  const presentation = (
    previewReportTemplates[r[5] ?? ""]?.["clinician_contract"] as
      { presentation?: { result_type?: string } } | undefined
  )?.presentation;
  return {
    id: a.id,
    patientId: a.patientId,
    patientName: a.patientName,
    patientInitials: a.patientInitials,
    patientCode: owner(a.patientId).patient?.code ?? "",
    assessmentId: a.assessmentId,
    assessmentName: a.assessmentName,
    assessmentCode: a.assessmentCode,
    completedAt: a.completedAt ?? a.assignedAt,
    analysisStatus: analysis,
    resultTypeLabel: previewResultTypeLabels[presentation?.result_type ?? ""] ?? null,
    capabilities: {
      canViewReport: caps.canViewReports,
      canViewPatient: caps.canViewPatients,
      canDownloadPdf: caps.canDownloadPdf && analysis === "ready",
    },
    restrictionReason: caps.canViewReports ? null : RESTRICTED,
    psychologist: a.psychologist,
  };
}
const results = () =>
  world()
    .rows.filter((r) => r[4] === "completed")
    .map(result);
function patientRecord(p: (typeof patients)[number]): ClinicPatientRecord {
  const mine = world().rows.filter((r) => r[1] === p.id);
  const caps = capabilities();
  return {
    id: p.id,
    firstName: p.first,
    lastName: p.last,
    initials: initials(p),
    code: p.code,
    psychologist: owner(p.id).ref,
    registeredAt: at(p.registered, 9),
    assessmentCount: mine.length,
    completedCount: mine.filter((r) => r[4] === "completed").length,
    lastActivityAt: mine[0] ? at(mine[0][3], 15) : null,
    mobile: null,
    details: p.details,
    capabilities: {
      canViewDocuments: caps.canViewDocuments,
      canCompareResults: caps.canCompareResults,
    },
  };
}
function psychologist(m: Member): ClinicPsychologistSummary {
  const w = world();
  const own = new Set(w.patients.filter((p) => p.ps === m.id).map((p) => p.id));
  const mine = w.rows.filter((r) => own.has(r[1]));
  return {
    id: m.id,
    firstName: m.first,
    lastName: m.last,
    initials: initials(m),
    photo: null,
    licenseNumber: m.license,
    membership: {
      status: m.status,
      statusLabel: null,
      roleLabel: "روان‌شناس عضو کلینیک",
      joinedAt: at(m.joined, 9),
      endedAt: m.ended ? at(m.ended, 9) : null,
    },
    patientCount: own.size,
    assignedCount: mine.length,
    completedCount: mine.filter((r) => r[4] === "completed").length,
    lastActivityAt: mine[0] ? at(mine[0][3], 15) : null,
  };
}
function activity(forMember?: string): ClinicActivity[] {
  const caps = capabilities();
  return world()
    .rows.filter((r) => !forMember || owner(r[1]).ref.id === forMember)
    .slice(0, 6)
    .map((r): ClinicActivity => {
      const a = assignment(r);
      const ready = a.status === "completed" && a.analysisStatus === "ready";
      return {
        id: `act-${a.id}`,
        type: ready
          ? "reportReady"
          : a.status === "completed"
            ? "assessmentCompleted"
            : "assignmentCreated",
        psychologistId: a.psychologist.id,
        psychologistName: a.psychologist.name,
        assessmentName: a.assessmentName,
        occurredAt: a.completedAt ?? a.assignedAt,
        target: ready && caps.canViewReports ? { kind: "result", id: a.id } : null,
      };
    });
}
const LONG_NAME =
  "مرکز جامع مشاوره، روان‌درمانی و خدمات روان‌شناختی خانواده و کودک آرامش مهر — شعبه مرکزی (نام نمونه بسیار طولانی)";
function overview() {
  const w = world();
  const caps = capabilities();
  const expired = scenario === "expired";
  const noSubscription = scenario === "noSubscription";
  const assignedPsychologists = w.members.map((m) => ({
    id: m.id,
    name: fullName(m),
    membershipStatus: m.status,
    membershipLabel: null,
  }));
  const missing = scenario === "missingStatistics";
  const completed = w.rows.filter((r) => r[4] === "completed").length;
  const categoryCounts = new Map<string, { id: string; name: string; count: number }>();
  for (const r of w.rows) {
    const c = catalog[r[2]]?.category;
    if (!c) continue;
    const entry = categoryCounts.get(c[0]) ?? { id: c[0], name: c[1], count: 0 };
    entry.count += 1;
    categoryCounts.set(c[0], entry);
  }
  const week = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"];
  const sample = [
    [3, 2],
    [2, 2],
    [4, 1],
    [1, 1],
    [3, 3],
    [2, 1],
    [0, 0],
  ];
  const scale = w.rows.length ? Math.max(1, Math.round(w.members.length / 2)) : 0;
  return {
    account: { role: "clinicManager" },
    clinic: {
      id: "clinic-preview",
      name: scenario === "longNameNoLogo" ? LONG_NAME : `کلینیک روان‌شناسی آرامش ${SAMPLE}`,
      // Approved RavanCheck mark stands in as a synthetic clinic logo; never generated media.
      logo:
        scenario === "longNameNoLogo" ? null : { url: approvedLogo.url, alt: "لوگوی نمونه کلینیک" },
      contact:
        scenario === "longNameNoLogo"
          ? null
          : { phones: ["021-00000000"], emails: [], address: `تهران، نشانی نمونه ${SAMPLE}` },
    },
    manager: {
      displayName: "مهرداد صالحی",
      initials: "م ص",
      accountLabel: "مدیر کلینیک",
      photo: null,
    },
    capabilities: caps,
    subscription: noSubscription
      ? {
          planName: null,
          status: "none",
          durationLabel: null,
          activatedAt: null,
          expiresAt: null,
          remainingDays: null,
          progressPercent: null,
          includedSeats: null,
          assignedSeats: null,
          managerAccountIncluded: null,
          benefits: [],
          notices: [],
          accessMessage:
            "برای این کلینیک اشتراکی ثبت نشده است و دسترسی اعضا مطابق اعلام سرویس روانچک محدود است. (پیام نمونه)",
          assignedPsychologists,
        }
      : {
      planName: "اشتراک کلینیک",
      status: expired ? "expired" : "active",
      durationLabel: "یک‌ماهه",
      activatedAt: at(expired ? "2026-10-20" : "2026-11-10", 9),
      expiresAt: at(expired ? "2026-11-20" : "2026-12-10", 9),
      remainingDays: expired ? 0 : 3,
      progressPercent: expired ? 100 : 90,
      includedSeats: scenario === "moreMembers" ? 8 : 4,
      assignedSeats: w.members.filter((m) => m.status !== "inactive").length,
      managerAccountIncluded: true,
      benefits: [
        "حساب مستقل برای هر روان‌شناس عضو",
        "یک حساب مدیر کلینیک با دسترسی فقط‌خواندنی",
        "استفاده نامحدود از آزمون‌ها در دوره اشتراک",
      ],
      notices: ["اعضای کلینیک فقط توسط مدیریت روانچک تعیین و ویرایش می‌شوند."],
      accessMessage: expired
        ? "اعتبار اشتراک کلینیک به پایان رسیده است. دسترسی اعضا مطابق اعلام سرویس روانچک محدود شده است. (پیام نمونه)"
        : null,
      assignedPsychologists,
    },
    statistics: {
      psychologists: w.members.length,
      patients: missing ? null : w.patients.length,
      assigned: missing ? null : w.rows.length,
      completed: missing ? null : completed,
      additional: missing
        ? []
        : [
            {
              id: "pending",
              label: "در انتظار پاسخ",
              value: w.rows.filter((r) => r[4] === "pending").length,
              caption: "آزمون‌های ارسال‌شده و تکمیل‌نشده",
              order: 1,
            },
            { id: "hidden", label: "شاخص پنهان نمونه", value: 1, order: 2, visible: false },
          ],
    },
    charts: missing
      ? { activity: [], categories: [], psychologists: [] }
      : {
          periodLabel: "یک هفته اخیر",
          activity: scale
            ? week.map((label, i) => ({
                label,
                assigned: (sample[i]?.[0] ?? 0) * scale,
                completed: (sample[i]?.[1] ?? 0) * scale,
              }))
            : [],
          categories: [...categoryCounts.values()],
          psychologists: w.rows.length
            ? w.members.map((m) => {
                const s = psychologist(m);
                return {
                  id: m.id,
                  name: fullName(m),
                  assigned: s.assignedCount,
                  completed: s.completedCount,
                };
              })
            : [],
        },
    activity: activity(),
    content: {
      welcomeText: "نمای کلی فعالیت‌های عملیاتی کلینیک، بدون امکان ویرایش پرونده‌ها.",
      helpText:
        "اطلاعات این صفحه فقط برای مشاهده است و ثبت یا ویرایش پرونده‌ها بر عهده روان‌شناس مسئول هر مراجع است.",
      announcements: [
        {
          id: "an1",
          title: "اطلاعیه نمونه",
          text: "متن اطلاعیه‌ها از پنل مدیریت روانچک تنظیم می‌شود.",
          order: 1,
        },
        { id: "an-hidden", text: "اطلاعیه پنهان", order: 0, visible: false },
      ],
      pageDescriptions: {
        psychologists:
          "فهرست روان‌شناسان عضو کلینیک. اعضا فقط از سوی پشتیبانی روانچک تعیین می‌شوند.",
        patients: "پرونده‌های مراجعین روان‌شناسان کلینیک، فقط برای مشاهده.",
      },
      sections: [
        {
          id: "sec1",
          title: "حریم خصوصی مراجعین",
          text: "اطلاعات بالینی فقط در حد دسترسی اعلام‌شده برای حساب شما نمایش داده می‌شود.",
          order: 1,
        },
      ],
    },
  };
}
function report(id: string): ReportEnvelope {
  const row = world().rows.find((r) => r[0] === id && r[4] === "completed");
  if (!row)
    throw new WorkspaceApiError(
      "notFound",
      "این گزارش پیدا نشد یا در محدوده دسترسی کلینیک شما نیست.",
    );
  const r = result(row);
  const caps = capabilities();
  const allowed = caps.canViewReports;
  return {
    id,
    assessmentId: r.assessmentId,
    patient: { id: r.patientId, name: r.patientName, code: r.patientCode },
    psychologist: r.psychologist,
    completedAt: r.completedAt,
    generatedAt: r.analysisStatus === "ready" ? r.completedAt : null,
    capabilities: {
      canViewReport: allowed,
      canDownloadPdf: r.capabilities.canDownloadPdf,
      canViewAnswers: allowed && caps.canViewAnswers,
      canViewPatient: caps.canViewPatients,
    },
    restriction: allowed ? null : { kind: "permission", message: RESTRICTED },
    analysis: allowed ? (previewReportTemplates[row[5] ?? ""] ?? null) : null,
  };
}
function answers(id: string): AnswerRow[] {
  const row = world().rows.find((r) => r[0] === id);
  const count = catalog[row?.[2] ?? ""]?.questions ?? 10;
  return Array.from({ length: count }, (_, i) => ({
    number: i + 1,
    question: `متن نمونه پرسش شماره ${i + 1}؛ متن واقعی پرسش از سامانه روانچک دریافت می‌شود.`,
    kind: "single" as const,
    answers: [["هرگز", "گاهی", "اغلب", "همیشه"][(i + 1) % 4] as string],
    imageUrl: null,
  }));
}
type Contract = {
  scales?: { code: string; name: string; value: number | null; group: string }[];
  instrument?: { form_version?: string };
};
/** Only this patient record's own results; records with matching names are never combined. */
function comparison(patientId: string): ComparisonData {
  const p = world().patients.find((x) => x.id === patientId);
  if (!p)
    throw new WorkspaceApiError(
      "notFound",
      "این پرونده پیدا نشد یا در محدوده دسترسی کلینیک شما نیست.",
    );
  const patient = { id: p.id, name: fullName(p), code: p.code, initials: initials(p) };
  if (!capabilities().canCompareResults)
    return {
      patient,
      canCompare: false,
      restriction: "مقایسه نتایج برای حساب مدیر کلینیک فعال نشده است. (پیام نمونه)",
      instruments: [],
    };
  const done = world().rows.filter((r) => r[1] === patientId && r[4] === "completed");
  const byTest = new Map<string, Row[]>();
  for (const r of done) byTest.set(r[2], [...(byTest.get(r[2]) ?? []), r]);
  const contract = (r: Row) =>
    previewReportTemplates[r[5] ?? ""]?.["clinician_contract"] as Contract | undefined;
  const instruments: ComparisonInstrument[] = [...byTest.entries()].map(([assessmentId, list]) => {
    const first = list[0] ? contract(list[0]) : undefined;
    const group = first?.scales?.[0]?.group;
    const scales = (first?.scales ?? []).filter((s) => s.group === group);
    const items = [...list]
      .sort((x, y) => x[3].localeCompare(y[3]))
      .map((r) => {
        const c = contract(r);
        const version = c?.instrument?.form_version ?? null;
        const compatible = version !== "dass21_fa_v1";
        return {
          resultId: r[0],
          completedAt: at(r[3], 15),
          formVersion: version,
          compatible,
          incompatibilityReason: compatible
            ? null
            : "این نتیجه با نسخه متفاوتی از آزمون ثبت شده و قابل مقایسه با سایر نتایج نیست. (پیام نمونه)",
          values: Object.fromEntries(
            (c?.scales ?? []).filter((s) => s.group === group).map((s) => [s.code, s.value]),
          ),
        };
      });
    const comparable = items.filter((r) => r.compatible).length >= 2;
    return {
      assessmentId,
      name: catalog[assessmentId]?.name ?? "",
      code: catalog[assessmentId]?.code ?? "",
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
      limitations: ["داده نمونه — فقط برای بازبینی ظاهر رابط کاربری؛ گزارش بالینی معتبر نیست."],
      scales: scales.map(({ code, name }) => ({ code, name })),
      results: items,
    };
  });
  return {
    patient,
    canCompare: true,
    restriction: null,
    instruments: instruments.sort((x, y) => Number(y.comparable) - Number(x.comparable)),
  };
}
const uniq = (pairs: [string, string][]) => [...new Map(pairs)].map(([id, name]) => ({ id, name }));
const inRange = (iso: string, from: string, to: string) =>
  (!from || iso.slice(0, 10) >= from) && (!to || iso.slice(0, 10) <= to);
function filters() {
  const w = world();
  return {
    psychologists: w.members.map((m) => ({ id: m.id, name: fullName(m) })),
    assessments: uniq(w.rows.map((r) => [r[2], catalog[r[2]]?.name ?? ""])),
    patients: w.patients.map((p) => ({ id: p.id, name: `${fullName(p)} · ${p.code}` })),
  };
}
export const previewClinicApi: ClinicApi = {
  getOverview: () => previewWait(overview() as unknown),
  listPsychologists: (q) => {
    const all = world().members.map(psychologist);
    const items = all.filter(
      (m) =>
        (q.status === "all" || m.membership.status === q.status) &&
        (!q.search || previewMatch(`${m.firstName} ${m.lastName}`, q.search)),
    );
    return previewWait({
      ...previewPage(items, q.page, 6),
      statuses:
        [...new Set(all.map((m) => m.membership.status))].length > 1
          ? [...new Set(all.map((m) => m.membership.status))]
          : [],
    });
  },
  getPsychologist: (id) => {
    const m = world().members.find((x) => x.id === id);
    return m
      ? previewWait({ ...psychologist(m), recentActivity: activity(id) })
      : Promise.reject(
          new WorkspaceApiError("notFound", "این روان‌شناس در فهرست اعضای کلینیک شما پیدا نشد."),
        );
  },
  listPatients: (q) => {
    const items = world()
      .patients.map(patientRecord)
      .filter(
        (p) =>
          (!q.psychologist || p.psychologist.id === q.psychologist) &&
          inRange(p.registeredAt, q.from, q.to) &&
          (!q.search || previewMatch(`${p.firstName} ${p.lastName} ${p.code}`, q.search)),
      )
      .sort((x, y) =>
        q.sort === "name"
          ? `${x.firstName} ${x.lastName}`.localeCompare(`${y.firstName} ${y.lastName}`, "fa")
          : q.sort === "activity"
            ? (y.lastActivityAt ?? "").localeCompare(x.lastActivityAt ?? "")
            : y.registeredAt.localeCompare(x.registeredAt),
      );
    return previewWait({
      ...previewPage(items, q.page, 8),
      filters: { psychologists: filters().psychologists },
    });
  },
  getPatient: (id) => {
    const p = world().patients.find((x) => x.id === id);
    return p
      ? previewWait(patientRecord(p))
      : Promise.reject(
          new WorkspaceApiError(
            "notFound",
            "این پرونده پیدا نشد یا در محدوده دسترسی کلینیک شما نیست.",
          ),
        );
  },
  listDocuments: (patientId) =>
    capabilities().canViewDocuments
      ? previewWait(documents[patientId] ?? [])
      : Promise.reject(
          new WorkspaceApiError(
            "denied",
            "مشاهده مستندات مراجعین برای حساب مدیر کلینیک فعال نشده است. (پیام نمونه)",
          ),
        ),
  listAssignments: (q) => {
    const scope = world().rows.map(assignment);
    const items = scope
      .filter(
        (a) =>
          (!q.psychologist || a.psychologist.id === q.psychologist) &&
          (!q.assessment || a.assessmentId === q.assessment) &&
          (!q.patient || a.patientId === q.patient) &&
          (q.status === "all" || a.status === q.status) &&
          inRange(a.assignedAt, q.from, q.to) &&
          (!q.search ||
            previewMatch(
              `${a.patientName} ${a.assessmentName} ${a.assessmentCode} ${a.psychologist.name}`,
              q.search,
            )),
      )
      .sort((x, y) =>
        q.sort === "oldest"
          ? x.assignedAt.localeCompare(y.assignedAt)
          : q.sort === "expires"
            ? y.expiresAt.localeCompare(x.expiresAt)
            : y.assignedAt.localeCompare(x.assignedAt),
      );
    const count = (s: ClinicAssessmentAssignment["status"]) =>
      scope.filter((a) => a.status === s).length;
    return previewWait({
      ...previewPage(items, q.page, 8),
      summary: {
        total: scope.length,
        pending: count("pending"),
        completed: count("completed"),
        expired: count("expired"),
      },
      filters: filters(),
    });
  },
  listResults: (q) => {
    const all = results();
    const items = all
      .filter(
        (r) =>
          (!q.psychologist || r.psychologist.id === q.psychologist) &&
          (!q.patient || r.patientId === q.patient) &&
          (!q.assessment || r.assessmentId === q.assessment) &&
          (q.status === "all" || r.analysisStatus === q.status) &&
          inRange(r.completedAt, q.from, q.to) &&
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
    return previewWait({
      ...previewPage(items, q.page, 8),
      summary: {
        completed: all.length,
        ready: count("ready"),
        processing: count("processing"),
        failed: count("failed"),
      },
      filters: filters(),
    });
  },
  getReport: async (id) => {
    await previewWait(null);
    return report(id);
  },
  listAnswers: (id, q) => {
    if (!capabilities().canViewAnswers)
      return Promise.reject(
        new WorkspaceApiError("denied", "مشاهده پاسخ‌های مراجع برای این حساب فعال نشده است."),
      );
    const all = answers(id);
    const items = all.filter(
      (a) => !q.search || previewMatch(`${a.number} ${a.question}`, q.search),
    );
    return previewWait({
      ...previewPage(items, q.page, 15),
      questionCount: all.length,
      answeredCount: all.length,
    });
  },
  getComparison: async (patientId) => {
    await previewWait(null);
    return comparison(patientId);
  },
  downloadPdf: async () => {
    await previewWait(null, 500);
    throw new WorkspaceApiError(
      capabilities().canDownloadPdf ? "unavailable" : "denied",
      capabilities().canDownloadPdf
        ? "در حالت پیش‌نمایش فایل PDF ساخته نمی‌شود. پس از اتصال سامانه روانچک، فایل تحلیل از همان سامانه دریافت می‌شود."
        : "دانلود تحلیل برای حساب مدیر کلینیک فعال نشده است.",
    );
  },
};
