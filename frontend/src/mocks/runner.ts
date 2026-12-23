// Development-only synthetic runner fixtures. Every question is fictional, nonclinical
// demonstration content; nothing here is a real assessment, token, score or submission.
// Loaded only through runnerApi() when VITE_RUNNER_PREVIEW is on in development.
import circle from "./runner-media/shape-circle.svg?no-inline";
import square from "./runner-media/shape-square.svg?no-inline";
import triangle from "./runner-media/shape-triangle.svg?no-inline";
import diamond from "./runner-media/shape-diamond.svg?no-inline";
import ring from "./runner-media/shape-ring.svg?no-inline";
import bars from "./runner-media/shape-bars.svg?no-inline";
import pattern from "./runner-media/pattern-wide.svg?no-inline";
import { RunnerApiError, type RunnerApi } from "@/types/runner";

const DEMO_ALT = "تصویر نمونه نمایشی";
const img = (url: string, alt = DEMO_ALT) => ({ url, alt });
const opts = (labels: string[]) => labels.map((label, i) => ({ id: `o${i + 1}`, label, order: i + 1 }));
const shapes = [circle, square, triangle, diamond, ring, bars];
const imageOpts = (count: number, captions = false) =>
  shapes.slice(0, count).map((url, i) => ({
    id: `o${i + 1}`,
    image: img(url, `گزینه تصویری ${i + 1} (نمونه)`),
    order: i + 1,
    ...(captions ? { label: `طرح ${new Intl.NumberFormat("fa-IR").format(i + 1)}` } : {}),
  }));

type RawQuestion = Record<string, unknown>;
const mixedQuestions = (): RawQuestion[] => [
  {
    id: "q-two",
    type: "single_choice",
    text: "آیا معمولاً پیش از ظهر مطالعه می‌کنید؟ (پرسش نمونه)",
    options: opts(["بله", "خیر"]),
    required: true,
    order: 1,
  },
  {
    id: "q-five",
    type: "single_choice",
    text: "در یک هفته معمولی، هر چند وقت یک‌بار برای پیاده‌روی کوتاه در هوای آزاد وقت می‌گذارید؟ این پرسش صرفاً برای نمایش متن طولانی فارسی در صفحه آزمون نوشته شده و هیچ کاربرد بالینی یا سنجشی ندارد.",
    instructions: "تنها یک گزینه را انتخاب کنید.",
    options: opts(["هرگز", "به‌ندرت", "گاهی", "اغلب", "تقریباً هر روز"]),
    required: true,
    order: 2,
  },
  {
    id: "q-multi",
    type: "multiple_choice",
    text: "کدام‌یک از این فعالیت‌های نمونه را در اوقات فراغت ترجیح می‌دهید؟",
    options: opts(["کتاب‌خوانی", "آشپزی", "باغبانی", "تماشای فیلم", "ورزش", "نقاشی"]),
    required: true,
    selectionMin: 1,
    selectionMax: 3,
    order: 3,
  },
  {
    id: "q-image",
    type: "image_choice",
    text: "کدام طرح، الگوی بالا را کامل می‌کند؟ (نمونه نمایشی)",
    instructions: "به تصویر اصلی نگاه کنید و یکی از طرح‌ها را برگزینید.",
    image: img(pattern, "الگوی نمونه نمایشی با یک جای خالی"),
    options: imageOpts(4),
    required: true,
    order: 4,
  },
  {
    id: "q-seven",
    type: "single_choice",
    text: "کدام روز هفته را برای شروع یک کار تازه بیشتر می‌پسندید؟",
    options: opts(["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"]),
    required: true,
    order: 5,
  },
  {
    id: "q-long-labels",
    type: "single_choice",
    text: "کدام توصیف به برنامه‌ریزی روزانه شما نزدیک‌تر است؟",
    options: opts([
      "معمولاً از شب قبل فهرستی از کارهای فردا می‌نویسم و تلاش می‌کنم به ترتیب نوشته‌شده پیش بروم، حتی اگر در میانه روز کار تازه‌ای پیش بیاید.",
      "برنامه کلی در ذهن دارم اما جزئیات را همان روز و بسته به شرایط تعیین می‌کنم.",
      "ترجیح می‌دهم بدون برنامه از پیش تعیین‌شده، کارها را هر زمان که پیش آمد انجام دهم.",
    ]),
    required: true,
    order: 6,
  },
  {
    id: "q-optional",
    type: "multiple_choice",
    text: "در صورت تمایل، نوشیدنی‌های گرمی را که دوست دارید انتخاب کنید. (پرسش اختیاری نمونه)",
    options: opts(["چای", "قهوه", "دمنوش", "شیر گرم"]),
    required: false,
    order: 7,
  },
  {
    id: "q-image-captions",
    type: "image_choice",
    text: "کدام طرح را برای جلد یک دفترچه یادداشت انتخاب می‌کنید؟",
    options: imageOpts(6, true),
    required: true,
    presentation: { optionColumns: 3 },
    order: 8,
  },
];
const longQuestions = (count: number): RawQuestion[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `q-long-${i + 1}`,
    type: "single_choice",
    text: `پرسش نمونه شماره ${new Intl.NumberFormat("fa-IR").format(i + 1)}: این جمله نمایشی تا چه اندازه با سلیقه شما هماهنگ است؟`,
    options: opts(
      ["اصلاً", "کم", "متوسط", "زیاد", "خیلی زیاد"].slice(0, 2 + (i % 4)),
    ),
    required: true,
    order: i + 1,
  }));

const content = {
  completionTitle: "آزمون شما با موفقیت تکمیل شد",
  completionBody: "پاسخ‌های شما ثبت شدند. نتیجه آزمون توسط روان‌شناس شما بررسی خواهد شد.",
  help: "اگر در هنگام پاسخ‌دهی با مشکلی روبه‌رو شدید، با روان‌شناس خود در میان بگذارید.",
  contactNote: null,
};
const assessment = (questions: RawQuestion[], overrides: Record<string, unknown> = {}) => ({
  versionId: "preview-version-1",
  titleFa: "آزمون نمونه نمایشی",
  titleEn: "Demonstration Assessment",
  description: "این یک آزمون ساختگی برای نمایش صفحه پاسخ‌دهی است و محتوای آن علمی یا بالینی نیست.",
  instructions:
    "هر پرسش را با دقت بخوانید و گزینه‌ای را که به نظر شما نزدیک‌تر است انتخاب کنید.\nپاسخ درست یا نادرست وجود ندارد.",
  estimatedMinutes: Math.max(2, Math.ceil(questions.length / 2)),
  questionCount: questions.length,
  cover: null,
  notices: ["بهتر است در محیطی آرام و بدون عجله پاسخ دهید."],
  psychologist: { name: "دکتر نمونه نمایشی", logo: null },
  clinic: null,
  questions,
  ...overrides,
});
const valid = (questions: RawQuestion[], overrides?: Record<string, unknown>) => ({
  state: "valid",
  assessment: assessment(questions, overrides),
  content,
});

const blocked: Record<string, string> = {
  "preview-invalid": "invalid",
  "preview-expired": "expired",
  "preview-completed": "completed",
  "preview-revoked": "revoked",
  "preview-unavailable": "unavailable",
  "preview-temporary": "temporarily_unavailable",
};

function accessFor(token: string): unknown {
  const state = blocked[token];
  if (state)
    return {
      state,
      content: {
        ...content,
        contactNote: state === "expired" ? "برای دریافت لینک جدید با روان‌شناس خود تماس بگیرید." : null,
      },
    };
  if (!token.startsWith("preview-")) return { state: "invalid" };
  const mixed = mixedQuestions();
  switch (token) {
    case "preview-short":
      return valid(mixed.slice(0, 3).map((q, i) => ({ ...q, order: i + 1 })));
    case "preview-long":
      return valid(longQuestions(40));
    case "preview-minimal":
      return {
        state: "valid",
        assessment: {
          versionId: "preview-version-minimal",
          titleFa: "آزمون نمونه ساده",
          questions: mixed.slice(0, 2),
        },
      };
    case "preview-image-failure":
      return valid([
        mixed[0]!,
        {
          ...mixed[3]!,
          id: "q-broken-image",
          image: img("/preview-missing/runner-stimulus.svg", "تصویر نمونه‌ای که بارگذاری نمی‌شود"),
          order: 2,
        },
      ]);
    case "preview-unsupported":
      return valid([
        mixed[0]!,
        { id: "q-free-text", type: "free_text", text: "پرسش با نوع پشتیبانی‌نشده", options: [], required: true, order: 2 },
      ]);
    default:
      return valid(mixed);
  }
}

const submitOutcome: Record<string, string> = {
  "preview-submit-failure": "temporary_failure",
  "preview-submit-validation": "validation_error",
  "preview-submit-expired": "expired",
};

export interface PreviewRunnerOptions {
  /** Milliseconds of simulated latency; tests pass 0. */
  delay?: number;
}
/**
 * In-memory simulation of Django's responses. Submitted answers are discarded immediately:
 * only the fact that a preview link was "completed" is remembered until the page reloads.
 */
export function createPreviewRunnerApi({ delay = 500 }: PreviewRunnerOptions = {}): RunnerApi {
  const completedTokens = new Set<string>();
  const wait = (factor = 1) =>
    delay > 0 ? new Promise<void>((resolve) => setTimeout(resolve, delay * factor)) : Promise.resolve();
  return {
    async open(token) {
      await wait(token === "preview-loading" ? 12 : 1);
      if (token === "preview-error") throw new RunnerApiError("network");
      if (completedTokens.has(token)) return { state: "completed", content };
      return accessFor(token);
    },
    async submit(token) {
      await wait(token === "preview-submit-slow" ? 8 : 1.5);
      if (token === "preview-submit-network") throw new RunnerApiError("network");
      if (token === "preview-submit-unknown") throw new RunnerApiError("unknown");
      if (completedTokens.has(token)) return { outcome: "completed", content };
      const outcome = submitOutcome[token];
      if (outcome) return { outcome, content };
      completedTokens.add(token);
      return { outcome: "accepted", content };
    },
  };
}
export const previewRunnerApi = createPreviewRunnerApi();
