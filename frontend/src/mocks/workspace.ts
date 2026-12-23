import {
  WorkspaceApiError,
  type AssessmentDetail,
  type Assignment,
  type Category,
  type Patient,
  type PatientDocument,
  type PatientField,
  type PatientInput,
  type WorkspaceApi,
} from "@/types/workspace";

// Entirely synthetic preview data, kept only in this tab's memory. Not a real catalog,
// not scientific metadata, and no real people. Django supplies all production values.
const categories: Category[] = [
  { id: "personality", name: "شخصیت" },
  { id: "mood", name: "خلق و هیجان" },
  { id: "anxiety", name: "اضطراب" },
  { id: "clinical", name: "بالینی" },
  { id: "cognitive", name: "شناختی و هوش" },
  { id: "relationship", name: "روابط" },
];
const cat = (id: string) => categories.find((c) => c.id === id)?.name ?? "";
const note =
  "این توضیح، متن نمونه برای نمایش است و جایگزین اطلاعات علمی تأییدشده‌ای که از سامانه روانچک دریافت می‌شود نیست.";
function assessment(
  a: Omit<
    AssessmentDetail,
    "categoryName" | "imageUrl" | "references" | "limitations" | "application" | "instructions" | "featured" | "details"
  > &
    Partial<Pick<AssessmentDetail, "references" | "limitations">>,
): AssessmentDetail {
  return {
    imageUrl: null,
    application: `${note} کاربرد دقیق این ارزیابی پس از اتصال سامانه نمایش داده می‌شود.`,
    instructions:
      "مراجع در هر صفحه به یک پرسش پاسخ می‌دهد. پاسخ درست یا نادرستی وجود ندارد؛ از مراجع بخواهید با آرامش و صادقانه پاسخ دهد.",
    references: [],
    limitations: [],
    featured: false,
    details: a.description,
    ...a,
    categoryName: cat(a.categoryId),
  };
}
const assessments: AssessmentDetail[] = [
  assessment({
    id: "neo",
    title: "شخصیت پنج‌عاملی",
    englishTitle: "NEO Personality Inventory",
    code: "NEO",
    categoryId: "personality",
    description: "نمای کلی از پنج بعد اصلی شخصیت برای شناخت الگوهای پایدار رفتاری.",
    questionCount: 60,
    durationMinutes: 15,
    targetPopulation: "بزرگسالان",
    availability: "available",
    references: ["منبع نمونه — منابع واقعی از سامانه دریافت می‌شود."],
    limitations: ["محدودیت نمونه — محدودیت‌های تأییدشده از سامانه دریافت می‌شود."],
  }),
  assessment({
    id: "dass-21",
    title: "افسردگی، اضطراب و استرس",
    englishTitle: "Depression Anxiety Stress Scales",
    code: "DASS-21",
    categoryId: "mood",
    description: "مقیاس کوتاه برای مرور هم‌زمان نشانه‌های افسردگی، اضطراب و استرس.",
    questionCount: 21,
    durationMinutes: 7,
    targetPopulation: "بزرگسالان",
    availability: "available",
  }),
  assessment({
    id: "mbti",
    title: "تیپ‌های شخصیتی",
    englishTitle: "Myers–Briggs Type Indicator",
    code: "MBTI",
    categoryId: "personality",
    description: "شناخت ترجیحات فردی در انرژی‌گیری، دریافت اطلاعات و تصمیم‌گیری.",
    questionCount: 70,
    durationMinutes: 20,
    targetPopulation: "نوجوانان و بزرگسالان",
    availability: "available",
  }),
  assessment({
    id: "mini-mult",
    title: "Mini-Mult کینکانون – فرم ۷۱ آیتمی",
    englishTitle: "Mini-Mult (Kincannon)",
    code: "Mini-Mult 71",
    categoryId: "clinical",
    description: "فرم کوتاه برای مرور اولیه ابعاد بالینی شخصیت.",
    questionCount: 71,
    durationMinutes: 15,
    targetPopulation: "بزرگسالان",
    availability: "available",
  }),
  assessment({
    id: "bai",
    title: "آزمون اضطراب بک",
    englishTitle: "Beck Anxiety Inventory",
    code: "BAI",
    categoryId: "anxiety",
    description: "سنجش شدت نشانه‌های جسمانی و شناختی اضطراب.",
    questionCount: 21,
    durationMinutes: 8,
    targetPopulation: "بزرگسالان",
    availability: "available",
  }),
  assessment({
    id: "bdi",
    title: "آزمون افسردگی بک",
    englishTitle: "Beck Depression Inventory",
    code: "BDI-II",
    categoryId: "mood",
    description: "مرور نشانه‌های افسردگی در دو هفته اخیر.",
    questionCount: 21,
    durationMinutes: 8,
    targetPopulation: "نوجوانان و بزرگسالان",
    availability: "available",
  }),
  assessment({
    id: "raven",
    title: "آزمون هوش ریون",
    englishTitle: "Raven's Progressive Matrices",
    code: "Raven",
    categoryId: "cognitive",
    description: "ارزیابی استدلال غیرکلامی با ماتریس‌های تصویری.",
    questionCount: 60,
    durationMinutes: 40,
    targetPopulation: null,
    availability: "available",
  }),
  assessment({
    id: "rel-sat",
    title: "رضایت از رابطه",
    englishTitle: null,
    code: "RS-Preview",
    categoryId: "relationship",
    description: "نمونه نمایشی برای بخش روابط؛ عنوان واقعی از سامانه دریافت می‌شود.",
    questionCount: null,
    durationMinutes: null,
    targetPopulation: "زوج‌ها",
    availability: "unavailable",
  }),
];
let patients: Patient[] = [
  [
    "p1",
    "سارا",
    "مرادی",
    "09120001048",
    "RC-1048",
    "2026-12-06T09:00:00+03:30",
    8,
    7,
    "2026-12-05T14:20:00+03:30",
    { birthDate: "۱۳۷۲/۰۴/۱۲", gender: "زن", education: "کارشناسی ارشد" },
  ],
  [
    "p2",
    "علی",
    "رضایی",
    "09120001047",
    "RC-1047",
    "2026-12-05T09:00:00+03:30",
    1,
    0,
    "2026-12-06T09:00:00+03:30",
    { gender: "مرد" },
  ],
  [
    "p3",
    "مریم",
    "کریمی",
    "09120001046",
    "RC-1046",
    "2026-12-04T09:00:00+03:30",
    3,
    2,
    "2026-12-04T18:10:00+03:30",
    { education: "کارشناسی" },
  ],
  [
    "p4",
    "رضا",
    "محمدی",
    "09120001045",
    "RC-1045",
    "2026-11-28T09:00:00+03:30",
    2,
    1,
    "2026-12-06T11:00:00+03:30",
    {},
  ],
  [
    "p5",
    "نیلوفر",
    "حسینی",
    "09120001044",
    "RC-1044",
    "2026-05-20T09:00:00+03:30",
    2,
    1,
    "2026-12-02T12:00:00+03:30",
    { gender: "زن" },
  ],
  [
    "p6",
    "امید",
    "جعفری",
    "09120001043",
    "RC-1043",
    "2026-11-12T09:00:00+03:30",
    2,
    2,
    "2026-11-30T10:00:00+03:30",
    {},
  ],
  ["p7", "شیما", "اکبری", "09120001042", "RC-1042", "2026-10-30T09:00:00+03:30", 0, 0, null, {}],
].map(
  ([
    id,
    firstName,
    lastName,
    mobile,
    code,
    registeredAt,
    assessmentCount,
    completedCount,
    lastActivityAt,
    demographics,
  ]) => ({
    id,
    firstName,
    lastName,
    mobile,
    code,
    registeredAt,
    assessmentCount,
    completedCount,
    lastActivityAt,
    demographics,
    initials: `${String(firstName).charAt(0)} ${String(lastName).charAt(0)}`,
  }),
) as Patient[];
const DAY = 86_400_000;
const later = (iso: string) => new Date(new Date(iso).getTime() + DAY).toISOString();
const name = (p: Patient) => `${p.firstName} ${p.lastName}`;
function assignment(
  id: string,
  patientId: string,
  assessmentId: string,
  assignedAt: string,
  status: Assignment["status"],
  completedAt: string | null,
  analysis: Assignment["analysisStatus"] = "unavailable",
): Assignment {
  const p = patients.find((x) => x.id === patientId);
  const a = assessments.find((x) => x.id === assessmentId);
  return {
    id,
    patientId,
    assessmentId,
    assignedAt,
    completedAt,
    status,
    patientName: p ? name(p) : "",
    patientInitials: p?.initials ?? "",
    assessmentName: a?.title ?? "",
    assessmentCode: a?.code ?? "",
    expiresAt: later(assignedAt),
    analysisStatus: analysis,
    capabilities: {
      canCopy: status === "pending",
      canViewPatient: true,
      // Mirrors which synthetic reports Django would let this account open.
      canViewReport: status === "completed" && !restrictedReports.has(id),
    },
    url: status === "pending" ? `https://example.invalid/assessment/preview-${id}` : null,
  };
}
const restrictedReports = new Set(["a14"]);
const done = (
  id: string,
  patientId: string,
  assessmentId: string,
  at: string,
  analysis: Assignment["analysisStatus"] = "ready",
) => assignment(id, patientId, assessmentId, at, "completed", later(at).replace(/T.*/, "T08:00:00.000Z"), analysis);
let assignments: Assignment[] = [
  assignment("a4", "p4", "mbti", "2026-12-06T11:00:00+03:30", "pending", null),
  assignment("a2", "p2", "dass-21", "2026-12-06T09:00:00+03:30", "pending", null),
  assignment(
    "a1",
    "p1",
    "neo",
    "2026-12-05T09:00:00+03:30",
    "completed",
    "2026-12-05T14:20:00+03:30",
    "ready",
  ),
  assignment(
    "a3",
    "p3",
    "mini-mult",
    "2026-12-04T10:00:00+03:30",
    "completed",
    "2026-12-04T18:10:00+03:30",
    "processing",
  ),
  assignment(
    "a6",
    "p1",
    "bai",
    "2026-12-03T10:00:00+03:30",
    "completed",
    "2026-12-03T16:00:00+03:30",
    "ready",
  ),
  assignment("a5", "p5", "neo", "2026-12-02T12:00:00+03:30", "expired", null),
  assignment("a7", "p3", "bdi", "2026-12-01T10:00:00+03:30", "expired", null),
  assignment(
    "a8",
    "p6",
    "raven",
    "2026-11-29T10:00:00+03:30",
    "completed",
    "2026-11-30T10:00:00+03:30",
    "ready",
  ),
  assignment("a9", "p1", "dass-21", "2026-11-25T10:00:00+03:30", "expired", null),
  done("a18", "p1", "dass-21", "2026-11-22T10:00:00+03:30"),
  done("a10", "p1", "mini-mult", "2026-11-20T10:00:00+03:30"),
  done("a11", "p6", "mbti", "2026-11-18T10:00:00+03:30"),
  done("a12", "p3", "rel-sat", "2026-11-15T10:00:00+03:30"),
  done("a17", "p1", "dass-21", "2026-11-14T10:00:00+03:30"),
  done("a13", "p4", "bdi", "2026-11-10T10:00:00+03:30", "unavailable"),
  done("a16", "p1", "dass-21", "2026-10-12T10:00:00+03:30"),
  done("a15", "p1", "dass-21", "2026-09-10T10:00:00+03:30"),
  done("a14", "p5", "neo", "2026-06-01T10:00:00+03:30"),
];
const documents: Record<string, PatientDocument[]> = {
  p1: [
    {
      id: "d1",
      name: "معرفی‌نامه-نمونه.pdf",
      typeLabel: "PDF",
      sizeBytes: 248_000,
      uploadedAt: "2026-12-05T10:00:00+03:30",
      canView: true,
      canDownload: true,
    },
    {
      id: "d2",
      name: "سابقه-ارجاع-نمونه.docx",
      typeLabel: "Word",
      sizeBytes: 61_000,
      uploadedAt: "2026-11-28T10:00:00+03:30",
      canView: true,
      canDownload: true,
    },
  ],
};
const fields: PatientField[] = [
  { key: "birthDate", label: "تاریخ تولد", type: "date", options: [] },
  { key: "gender", label: "جنسیت", type: "select", options: ["زن", "مرد", "ترجیح می‌دهم نگویم"] },
  {
    key: "education",
    label: "تحصیلات",
    type: "select",
    options: ["دیپلم", "کاردانی", "کارشناسی", "کارشناسی ارشد", "دکتری"],
  },
];
const wait = <T>(value: T, ms = 280) =>
  new Promise<T>((r) => setTimeout(() => r(structuredClone(value)), ms));
const toLatin = (v: string) => v.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
const has = (hay: string, q: string) =>
  toLatin(hay).toLocaleLowerCase().includes(toLatin(q).trim().toLocaleLowerCase());
function page<T>(items: T[], n: number, size: number) {
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(1, n), pages);
  return {
    items: items.slice((current - 1) * size, current * size),
    total,
    page: current,
    pageSize: size,
  };
}
function checkInput(input: PatientInput, exceptId?: string) {
  const mobile = toLatin(input.mobile).replace(/\s|-/g, "");
  // Stand-in for a Django duplicate response; not an authoritative rule.
  if (patients.some((p) => p.mobile === mobile && p.id !== exceptId))
    throw new WorkspaceApiError(
      "duplicate",
      "مراجعی با این شماره موبایل قبلاً در حساب شما ثبت شده است.",
      { mobile: "این شماره موبایل تکراری است." },
    );
  return mobile;
}
export const previewWorkspaceApi: WorkspaceApi = {
  listCategories: () => wait(categories),
  listAssessments: (q) => {
    const sorted = assessments
      .filter(
        (a) =>
          (!q.category || a.categoryId === q.category) &&
          (!q.search || has(`${a.title} ${a.englishTitle ?? ""} ${a.code}`, q.search)),
      )
      .sort((x, y) =>
        q.sort === "questions"
          ? (y.questionCount ?? -1) - (x.questionCount ?? -1)
          : q.sort === "duration"
            ? (x.durationMinutes ?? 999) - (y.durationMinutes ?? 999)
            : x.title.localeCompare(y.title, "fa"),
      );
    return wait(page(sorted, q.page, 6));
  },
  getAssessment: (id) => {
    const a = assessments.find((x) => x.id === id);
    return a ? wait(a) : Promise.reject(new WorkspaceApiError("notFound", "این آزمون پیدا نشد."));
  },
  listPatients: (q) => {
    const sorted = patients
      .filter((p) => !q.search || has(`${name(p)} ${p.mobile} ${p.code}`, q.search))
      .sort((x, y) =>
        q.sort === "name"
          ? name(x).localeCompare(name(y), "fa")
          : q.sort === "activity"
            ? (y.lastActivityAt ?? "").localeCompare(x.lastActivityAt ?? "")
            : y.registeredAt.localeCompare(x.registeredAt),
      );
    return wait(page(sorted, q.page, 6));
  },
  getPatient: (id) => {
    const p = patients.find((x) => x.id === id);
    return p
      ? wait(p)
      : Promise.reject(
          new WorkspaceApiError("notFound", "این پرونده پیدا نشد یا به حساب شما تعلق ندارد."),
        );
  },
  getPatientFields: () => wait(fields, 120),
  createPatient: async (input) => {
    await wait(null, 650);
    const mobile = checkInput(input);
    const n = 1049 + patients.length - 7;
    const patient: Patient = {
      id: `p-new-${n}`,
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      mobile,
      initials: `${input.firstName.trim().charAt(0)} ${input.lastName.trim().charAt(0)}`,
      code: `RC-${n}`,
      registeredAt: new Date().toISOString(),
      assessmentCount: 0,
      completedCount: 0,
      lastActivityAt: null,
      demographics: input.demographics,
    };
    patients = [patient, ...patients];
    return structuredClone(patient);
  },
  updatePatient: async (id, input) => {
    await wait(null, 650);
    const mobile = checkInput(input, id);
    const current = patients.find((p) => p.id === id);
    if (!current) throw new WorkspaceApiError("notFound", "این پرونده پیدا نشد.");
    const updated: Patient = {
      ...current,
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      mobile,
      demographics: input.demographics,
      initials: `${input.firstName.trim().charAt(0)} ${input.lastName.trim().charAt(0)}`,
    };
    patients = patients.map((p) => (p.id === id ? updated : p));
    assignments = assignments.map((a) =>
      a.patientId === id
        ? { ...a, patientName: name(updated), patientInitials: updated.initials }
        : a,
    );
    return structuredClone(updated);
  },
  listAssignments: (q) => {
    const sorted = assignments
      .filter(
        (a) =>
          (!q.patientId || a.patientId === q.patientId) &&
          (q.status === "all" || a.status === q.status) &&
          (!q.assessment || a.assessmentId === q.assessment) &&
          (!q.from || a.assignedAt.slice(0, 10) >= q.from) &&
          (!q.to || a.assignedAt.slice(0, 10) <= q.to) &&
          (!q.search || has(`${a.patientName} ${a.assessmentName} ${a.assessmentCode}`, q.search)),
      )
      .sort((x, y) =>
        q.sort === "oldest"
          ? x.assignedAt.localeCompare(y.assignedAt)
          : q.sort === "expires"
            ? y.expiresAt.localeCompare(x.expiresAt)
            : y.assignedAt.localeCompare(x.assignedAt),
      );
    const scope = assignments.filter((a) => !q.patientId || a.patientId === q.patientId);
    const count = (s: Assignment["status"]) => scope.filter((a) => a.status === s).length;
    return wait({
      ...page(sorted, q.page, 8),
      summary: {
        total: scope.length,
        pending: count("pending"),
        completed: count("completed"),
        expired: count("expired"),
      },
    });
  },
  createAssignment: async ({ assessmentId, patientId }) => {
    await wait(null, 800);
    const n = assignments.length + 1;
    const created = assignment(
      `a-new-${n}`,
      patientId,
      assessmentId,
      new Date().toISOString(),
      "pending",
      null,
    );
    assignments = [created, ...assignments];
    patients = patients.map((p) =>
      p.id === patientId
        ? {
            ...p,
            assessmentCount: (p.assessmentCount ?? 0) + 1,
            lastActivityAt: created.assignedAt,
          }
        : p,
    );
    return structuredClone(created);
  },
  listDocuments: (patientId) =>
    wait({
      policy: {
        accept: ".pdf,.doc,.docx,.jpg,.png",
        acceptLabel: "PDF، Word، JPG یا PNG",
        maxSizeBytes: 10_000_000,
      },
      items: documents[patientId] ?? [],
    }),
  uploadDocument: (patientId, file, onProgress) =>
    new Promise((resolve, reject) => {
      if (file.size > 10_000_000)
        return reject(new WorkspaceApiError("validation", "حجم فایل بیش از حد مجاز است."));
      let percent = 0;
      const timer = setInterval(() => {
        percent = Math.min(100, percent + 20);
        onProgress(percent);
        if (percent < 100) return;
        clearInterval(timer);
        // Only metadata is kept; the file itself is never stored or sent anywhere.
        const doc: PatientDocument = {
          id: `d-${Date.now()}`,
          name: file.name,
          typeLabel: file.name.split(".").pop()?.toUpperCase() ?? "فایل",
          sizeBytes: file.size,
          uploadedAt: new Date().toISOString(),
          canView: false,
          canDownload: false,
        };
        documents[patientId] = [doc, ...(documents[patientId] ?? [])];
        resolve(structuredClone(doc));
      }, 180);
    }),
};

/** Read-only view of the same synthetic records for the Phase 3 preview service. */
export const previewRecords = {
  assessments: () => assessments,
  patients: () => patients,
  assignments: () => assignments,
};
export { has as previewMatch, page as previewPage, wait as previewWait };
