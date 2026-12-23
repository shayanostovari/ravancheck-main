import logo from "@/assets/ravancheck-logo.jpg.asset.json";
import {
  EditorialApiError,
  type BlogQuery,
  type EditorialApi,
  type LegalKind,
} from "@/types/editorial";

// Synthetic preview fixtures for the Phase 8 public pages. Development only, in memory only, and
// never a production fallback. Nothing here is real RavanCheck copy: contact details, articles and
// legal text are placeholders that say so, and submitted contact values are discarded.
const route = (r: string) => ({ type: "route" as const, route: r });
const p = (text: string) => ({ type: "paragraph", text });
const h = (text: string, level: 2 | 3 = 2) => ({ type: "heading", text, level });
const SAMPLE =
  "این متن نمونه نمایشی است و فقط برای نشان‌دادن چیدمان صفحه نوشته شده است. متن نهایی از پنل مدیریت روانچک ثبت می‌شود.";
const LONG = Array.from({ length: 4 }, () => SAMPLE).join(" ");
// The approved logo is the only approved preview image; every other media slot stays empty.
const sampleImage = {
  url: logo.url,
  alt: "نشان روانچک (تصویر نمونه نمایشی)",
  width: 640,
  height: 640,
};

export type EditorialArea = "about" | "contact" | "blog" | "legal";
export const EDITORIAL_SCENARIOS: Record<
  EditorialArea,
  ReadonlyArray<readonly [string, string]>
> = {
  about: [
    ["complete", "صفحه کامل"],
    ["minimal", "بخش‌های اختیاری پنهان"],
    ["long", "متن طولانی"],
    ["no-image", "بدون تصویر"],
    ["reordered", "ترتیب متفاوت بخش‌ها"],
    ["error", "خطای سرویس"],
  ],
  contact: [
    ["complete", "اطلاعات کامل · ثبت موفق"],
    ["minimal", "بدون اطلاعات اختیاری · فرم کوتاه"],
    ["no-form", "فرم در دسترس نیست"],
    ["reject", "خطای اعتبارسنجی سرویس"],
    ["network", "قطع ارتباط هنگام ارسال"],
    ["server", "خطای سرویس هنگام ارسال"],
  ],
  blog: [
    ["populated", "مقاله‌های متعدد"],
    ["empty", "بدون مقاله"],
    ["bare", "بدون بخش‌های اختیاری"],
    ["error", "خطای سرویس"],
  ],
  legal: [
    ["complete", "سند کامل"],
    ["long", "سند طولانی"],
    ["minimal", "بدون بخش‌های اختیاری"],
    ["version-2", "نسخه دیگر سند"],
    ["error", "خطای سرویس"],
  ],
};
const state: Record<EditorialArea, string> = {
  about: "complete",
  contact: "complete",
  blog: "populated",
  legal: "complete",
};
export const editorialScenario = (area: EditorialArea) => state[area];
export function setEditorialScenario(area: EditorialArea, key: string) {
  if (EDITORIAL_SCENARIOS[area].some(([k]) => k === key)) state[area] = key;
}
export function resetEditorialScenarios() {
  Object.assign(state, {
    about: "complete",
    contact: "complete",
    blog: "populated",
    legal: "complete",
  });
}
let delay = 250;
/** Tests remove the artificial latency. */
export const setEditorialPreviewDelay = (ms: number) => {
  delay = ms;
};
const wait = () => (delay ? new Promise((r) => setTimeout(r, delay)) : Promise.resolve());
const serviceError = () =>
  new EditorialApiError(
    "server",
    "دریافت اطلاعات ممکن نشد. لطفاً دوباره تلاش کنید. (خطای نمونه نمایشی)",
  );

// ---------------------------------------------------------------- About
function aboutPage(scenario: string) {
  const long = scenario === "long";
  const image = scenario === "no-image" ? null : sampleImage;
  const sections = [
    {
      id: "hero",
      type: "hero",
      order: 1,
      eyebrow: "درباره روانچک",
      title: "همراه حرفه‌ای روان‌شناسان در مسیر ارزیابی",
      description: long
        ? LONG
        : "روانچک فضایی آرام و منظم برای ارسال آزمون، نگهداری پرونده مراجع و مرور گزارش است.",
      primaryAction: { label: "بانک آزمون‌ها", destination: route("assessments") },
      secondaryAction: { label: "تماس با ما", destination: route("contact") },
      decoration: "arc",
    },
    {
      id: "story",
      type: "story",
      order: 2,
      eyebrow: "روانچک چیست",
      title: "ابزاری برای کار روزانه متخصص",
      image,
      body: [
        p(
          long
            ? LONG
            : "روانچک برای روان‌شناسان و کلینیک‌های روان‌شناسی طراحی شده است تا مسیر ارزیابی، از انتخاب آزمون تا مرور گزارش، در یک محیط یکپارچه انجام شود.",
        ),
        p(
          long
            ? LONG
            : "مراجع بدون ثبت‌نام و از طریق لینک اختصاصی به آزمون پاسخ می‌دهد و نتیجه فقط در اختیار متخصص قرار می‌گیرد.",
        ),
        ...(long ? [p(LONG), { type: "list", items: [SAMPLE, SAMPLE, SAMPLE] }] : []),
      ],
    },
    {
      id: "mission",
      type: "text",
      order: 3,
      background: "tint",
      eyebrow: "مأموریت",
      title: "زمان بیشتر برای مراجع",
      body: [
        p(
          long
            ? LONG
            : "کاستن از کارهای تکراری ارزیابی تا متخصص وقت خود را صرف شناخت و همراهی با مراجع کند.",
        ),
      ],
    },
    {
      id: "vision",
      type: "text",
      order: 4,
      background: "tint",
      eyebrow: "چشم‌انداز",
      title: "ارزیابی منظم و در دسترس",
      body: [
        p(
          long
            ? LONG
            : "فضایی قابل اعتماد که ارزیابی روان‌شناختی در آن ساده، منسجم و محترمانه انجام شود.",
        ),
      ],
    },
    {
      id: "values",
      type: "features",
      order: 5,
      eyebrow: "ارزش‌ها",
      title: "آنچه برای ما اهمیت دارد",
      items: [
        {
          id: "v1",
          icon: "shield",
          title: "احترام به حریم خصوصی",
          text: "نتیجه آزمون هرگز به مراجع نمایش داده نمی‌شود.",
          order: 1,
        },
        {
          id: "v2",
          icon: "check",
          title: "جایگاه متخصص",
          text: "تفسیر و تصمیم بالینی همواره با روان‌شناس است.",
          order: 2,
        },
        {
          id: "v3",
          icon: "sparkles",
          title: long
            ? "عنوان بسیار طولانی برای آزمودن چیدمان کارت در حالت متن بلند فارسی"
            : "سادگی و آرامش",
          text: long ? LONG : "محیطی خلوت که حواس را از کار اصلی پرت نمی‌کند.",
          order: 3,
        },
        {
          id: "v4",
          icon: "lock",
          title: "مورد پنهان",
          text: "این مورد نباید دیده شود.",
          order: 4,
          visible: false,
        },
      ],
    },
    {
      id: "capabilities",
      type: "features",
      order: 6,
      background: "card",
      eyebrow: "امکانات",
      title: "در روانچک چه کارهایی انجام می‌شود",
      items: [
        {
          id: "c1",
          icon: "clipboard",
          title: "بانک آزمون",
          text: "آزمون‌ها در دسته‌بندی‌های روشن.",
          order: 1,
        },
        {
          id: "c2",
          icon: "link",
          title: "لینک اختصاصی",
          text: "ارسال آزمون بدون ثبت‌نام مراجع.",
          order: 2,
        },
        {
          id: "c3",
          icon: "users",
          title: "پرونده مراجع",
          text: "سوابق ارزیابی در یک جا.",
          order: 3,
        },
        {
          id: "c4",
          icon: "file",
          title: "گزارش",
          text: "نمایش خوانای نتایج برای متخصص.",
          order: 4,
        },
      ],
    },
    {
      id: "how",
      type: "steps",
      order: 7,
      eyebrow: "روند کار",
      title: "روانچک چگونه کار می‌کند",
      items: [
        {
          id: "s1",
          title: "انتخاب آزمون",
          text: "آزمون مناسب را از بانک آزمون‌ها انتخاب کنید.",
          order: 1,
        },
        { id: "s2", title: "ارسال لینک", text: "لینک اختصاصی را برای مراجع بفرستید.", order: 2 },
        {
          id: "s3",
          title: "مرور گزارش",
          text: "پس از تکمیل، گزارش را در پرونده مراجع ببینید.",
          order: 3,
        },
      ],
    },
    {
      id: "stats",
      type: "statistics",
      order: 8,
      title: "نسخه نمایشی در یک نگاه",
      description: "این اعداد فقط داده‌های ساختگی همین نسخه نمایشی را می‌شمارند.",
      items: [
        { id: "n1", title: "۱۲", label: "آزمون نمونه", order: 1 },
        { id: "n2", title: "۷", label: "دسته‌بندی نمونه", order: 2 },
        { id: "n3", title: "۵", label: "طرح اشتراک", order: 3 },
      ],
    },
    { id: "unknown", type: "timeline", order: 9, title: "نوع بخش ناشناخته" },
    {
      id: "cta",
      type: "cta",
      order: 10,
      title: "آماده آشنایی بیشتر با روانچک هستید؟",
      description: "اشتراک‌ها را ببینید یا با ما در ارتباط باشید.",
      primaryAction: { label: "مشاهده اشتراک‌ها", destination: route("pricing") },
      secondaryAction: { label: "تماس با ما", destination: route("contact") },
    },
  ];
  const optional = new Set(["vision", "capabilities", "stats", "how"]);
  const picked =
    scenario === "minimal"
      ? sections.filter((s) => !optional.has(s.id))
      : scenario === "reordered"
        ? sections.map((s) =>
            s.id === "hero" || s.id === "cta" ? s : { ...s, order: 10 - s.order },
          )
        : sections;
  return {
    seo: {
      title: "درباره روانچک (نمونه نمایشی)",
      description: "معرفی روانچک برای روان‌شناسان و کلینیک‌ها — متن نمونه نمایشی.",
    },
    sections: picked,
  };
}

// ---------------------------------------------------------------- Contact
const fullFields = [
  {
    id: "name",
    type: "text",
    label: "نام و نام خانوادگی",
    placeholder: "نام شما",
    required: true,
    order: 1,
  },
  {
    id: "mobile",
    type: "phone",
    label: "شماره موبایل",
    placeholder: "۰۹۱۲۰۰۰۰۰۰۰",
    helpText: "برای تماس کارشناس با شما.",
    order: 2,
  },
  { id: "email", type: "email", label: "ایمیل", placeholder: "name@example.com", order: 3 },
  {
    id: "topic",
    type: "select",
    label: "موضوع",
    placeholder: "یک موضوع انتخاب کنید",
    required: true,
    order: 4,
    options: [
      { value: "general", label: "پرسش عمومی" },
      { value: "clinic", label: "اشتراک کلینیک" },
      { value: "other", label: "سایر موارد" },
    ],
  },
  {
    id: "message",
    type: "textarea",
    label: "متن پیام",
    placeholder: "پیام خود را بنویسید",
    required: true,
    maxLength: 1000,
    order: 5,
  },
  { id: "hidden", type: "text", label: "فیلد پنهان", order: 6, visible: false },
  { id: "bad", type: "signature", label: "نوع پشتیبانی‌نشده", order: 7 },
];
function contactPage(scenario: string) {
  const minimal = scenario === "minimal";
  return {
    seo: {
      title: "تماس با روانچک (نمونه نمایشی)",
      description: "راه‌های ارتباط با روانچک — اطلاعات نمونه نمایشی.",
    },
    intro: {
      eyebrow: "تماس با ما",
      title: "با روانچک در ارتباط باشید",
      description: "پرسش یا پیشنهاد خود را با ما در میان بگذارید.",
    },
    instructions: minimal
      ? null
      : "اطلاعات تماس این صفحه ساختگی و فقط برای نمایش چیدمان است؛ اطلاعات واقعی در پنل مدیریت ثبت می‌شود.",
    image: null,
    phones: minimal
      ? []
      : [{ id: "p1", label: "پشتیبانی (نمونه نمایشی)", value: "۰۲۱-۰۰۰۰ ۰۰۰۰", order: 1 }],
    emails: [{ id: "e1", label: "ایمیل (نمونه نمایشی)", value: "preview@example.test", order: 1 }],
    address: minimal ? null : "نشانی نمونه نمایشی — نشانی واقعی در پنل مدیریت ثبت می‌شود.",
    workingHours: minimal
      ? []
      : [
          { id: "w1", label: "شنبه تا چهارشنبه", value: "ساعت نمونه", order: 1 },
          { id: "w2", label: "پنجشنبه", value: "ساعت نمونه", order: 2 },
        ],
    social: minimal
      ? []
      : [
          {
            id: "s1",
            label: "شبکه اجتماعی (نمونه)",
            value: "https://example.test/social",
            order: 1,
          },
        ],
    map: minimal ? null : { label: "مشاهده روی نقشه (نمونه)", url: "https://example.test/map" },
    form:
      scenario === "no-form"
        ? null
        : {
            title: "ارسال پیام",
            description: "پیام شما توسط سرویس روانچک بررسی و ثبت می‌شود.",
            submitLabel: null,
            fields: minimal
              ? fullFields.filter((f) => ["name", "message"].includes(f.id))
              : fullFields,
          },
  };
}

// ---------------------------------------------------------------- Blog
const categories = [
  {
    id: "cat-1",
    slug: "assessment",
    name: "ارزیابی",
    description: "یادداشت‌های نمونه درباره ارزیابی.",
    order: 1,
  },
  { id: "cat-2", slug: "clinic", name: "مدیریت کلینیک", order: 2 },
  { id: "cat-3", slug: "practice", name: "کار حرفه‌ای", order: 3 },
  { id: "cat-4", slug: "product", name: "راهنمای روانچک", order: 4 },
  { id: "cat-5", slug: "hidden", name: "دسته پنهان", order: 5, visible: false },
];
const TITLES = [
  "نمونه مقاله کامل: همه قالب‌های محتوا در یک صفحه",
  "نمونه مقاله طولانی برای آزمودن تجربه مطالعه و فهرست مطالب",
  "نمونه مقاله بدون نویسنده و بدون مقاله مرتبط",
  "نمونه عنوان بسیار طولانی برای اطمینان از اینکه عنوان‌های چندخطی فارسی در کارت مقاله بدون بریده‌شدن نادرست و با خوانایی مناسب نمایش داده می‌شوند",
  "نمونه مقاله پنجم",
  "نمونه مقاله ششم",
  "نمونه مقاله هفتم",
  "نمونه مقاله هشتم",
  "نمونه مقاله نهم",
  "نمونه مقاله دهم",
  "نمونه مقاله یازدهم",
  "نمونه مقاله دوازدهم",
  "نمونه مقاله سیزدهم",
  "نمونه مقاله چهاردهم",
];
const SLUGS = ["sample-complete-article", "sample-long-article", "sample-no-author"];
const articles = [
  ...TITLES.map((title, i) => {
    const category = categories[i % 4]!;
    return {
      id: `a-${i + 1}`,
      slug: SLUGS[i] ?? `sample-article-${i + 1}`,
      title,
      summary:
        i === 4
          ? null
          : "خلاصه نمونه نمایشی؛ این مقاله ساختگی است و محتوای واقعی از پنل مدیریت منتشر می‌شود.",
      cover: null as null | typeof sampleImage,
      category: { slug: category.slug, name: category.name },
      author: i === 2 ? null : { name: "نویسنده نمونه", role: "نقش نمونه نمایشی" },
      publishedAt: `2026-0${1 + (i % 9)}-1${i % 9}T08:00:00Z`,
      readingMinutes: i % 3 === 2 ? null : 4 + (i % 5),
      featured: i < 2,
      order: i + 1,
      visible: true,
    };
  }),
  {
    id: "a-hidden",
    slug: "sample-hidden-article",
    title: "مقاله پنهان (نباید دیده شود)",
    summary: null,
    cover: null,
    category: { slug: "assessment", name: "ارزیابی" },
    author: null,
    publishedAt: null,
    readingMinutes: null,
    featured: false,
    order: 99,
    visible: false,
  },
];
const PAGE_SIZE = 6;
const fold = (v: string) => v.trim().toLocaleLowerCase().replaceAll("ي", "ی").replaceAll("ك", "ک");

function blogConfig(scenario: string) {
  const bare = scenario === "bare";
  return {
    seo: {
      title: "وبلاگ روانچک (نمونه نمایشی)",
      description: "یادداشت‌های نمونه نمایشی وبلاگ روانچک.",
    },
    hero: {
      eyebrow: "وبلاگ روانچک",
      title: "یادداشت‌هایی برای روان‌شناسان و کلینیک‌ها",
      description: "مقاله‌های این نسخه نمایشی ساختگی‌اند و فقط چیدمان وبلاگ را نشان می‌دهند.",
    },
    categories: scenario === "empty" ? [] : categories,
    featured: scenario === "empty" ? [] : articles.filter((a) => a.featured),
    sections: { featured: !bare, search: true, categories: !bare, cta: !bare },
    cta: bare
      ? null
      : {
          title: "روانچک را از نزدیک ببینید",
          description: "با بانک آزمون‌ها و اشتراک‌ها آشنا شوید.",
          action: { label: "بانک آزمون‌ها", destination: route("assessments") },
        },
  };
}
function listArticles(query: BlogQuery, scenario: string) {
  const term = fold(query.search);
  const matches =
    scenario === "empty"
      ? []
      : articles.filter(
          (a) =>
            a.visible &&
            (!query.category || a.category.slug === query.category) &&
            (!query.featured || a.featured) &&
            (!term || fold(`${a.title} ${a.summary ?? ""}`).includes(term)),
        );
  const pageCount = Math.ceil(matches.length / PAGE_SIZE);
  const page = Math.min(Math.max(1, query.page), Math.max(1, pageCount));
  return {
    items: matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    page,
    pageCount,
    total: matches.length,
  };
}

const richBody = [
  p("این مقاله ساختگی است و همه قالب‌های محتوایی را که وبلاگ روانچک پشتیبانی می‌کند نشان می‌دهد."),
  h("عنوان بخش نخست"),
  {
    type: "paragraph",
    segments: [
      { text: "یک بند نمونه با " },
      { text: "متن برجسته", strong: true },
      { text: " و یک " },
      { text: "پیوند نمونه", url: "https://example.test/sample" },
      { text: " که در زبانه تازه باز می‌شود. " },
      { text: "پیوند ناامن حذف می‌شود", url: "javascript:alert(1)" },
      { text: " و فقط متن آن می‌ماند." },
    ],
  },
  { type: "list", items: ["مورد نخست فهرست", "مورد دوم فهرست", "مورد سوم فهرست"] },
  h("زیربخش نمونه", 3),
  { type: "list", ordered: true, items: ["گام نخست", "گام دوم", "گام سوم"] },
  { type: "quote", text: "این یک نقل‌قول نمونه نمایشی است.", cite: "منبع نمونه" },
  h("تصویر و توضیح تصویر"),
  {
    type: "image",
    media: sampleImage,
    caption: "توضیح تصویر نمونه (نشان روانچک به‌عنوان تصویر نمایشی)",
  },
  {
    type: "image",
    media: { url: "/preview-missing-image.jpg", alt: "تصویر ناموجود" },
    caption: "تصویری که بارگذاری نمی‌شود، بدون به‌هم‌ریختن صفحه جایگزین می‌شود.",
  },
  h("جدول و کادر توجه"),
  {
    type: "table",
    caption: "جدول نمونه نمایشی",
    headers: ["ستون نخست", "ستون دوم", "ستون سوم"],
    rows: [
      ["ردیف ۱", "مقدار نمونه", "مقدار نمونه"],
      ["ردیف ۲", "مقدار نمونه", "مقدار نمونه"],
    ],
  },
  { type: "callout", tone: "info", title: "کادر توجه", text: "متن کادر توجه نمونه نمایشی." },
  { type: "callout", tone: "warning", text: "کادر هشدار نمونه نمایشی بدون عنوان." },
  { type: "script", text: "قالب ناشناخته نادیده گرفته می‌شود" },
  h("جمع‌بندی"),
  p(SAMPLE),
];
const longBody = Array.from({ length: 9 }, (_, i) => [
  h(`بخش نمونه ${(i + 1).toLocaleString("fa-IR")}`),
  p(LONG),
  h(`زیربخش ${(i + 1).toLocaleString("fa-IR")}`, 3),
  p(LONG),
  p(SAMPLE),
]).flat();
function article(slug: string) {
  const index = articles.findIndex((a) => a.slug === slug && a.visible);
  const found = articles[index];
  if (!found) throw new EditorialApiError("notFound", "این مقاله پیدا نشد یا دیگر منتشر نیست.");
  const bare = slug === "sample-no-author";
  const neighbour = (a: (typeof articles)[number] | undefined) =>
    a && a.visible ? { slug: a.slug, title: a.title } : null;
  return {
    ...found,
    subtitle: bare ? null : "زیرعنوان نمونه نمایشی برای این مقاله",
    updatedAt: bare ? null : "2026-10-02T08:00:00Z",
    body:
      slug === "sample-complete-article"
        ? richBody
        : slug === "sample-long-article"
          ? longBody
          : [p(SAMPLE), p(SAMPLE)],
    tags: bare ? [] : ["برچسب نمونه", "نمایشی"],
    related: bare ? [] : articles.filter((a) => a.visible && a.slug !== slug).slice(0, 3),
    previous: bare ? null : neighbour(articles[index - 1]),
    next: bare ? null : neighbour(articles[index + 1]),
    seo: { title: `${found.title} (نمونه نمایشی)`, description: found.summary },
  };
}
export const PREVIEW_ARTICLE_LINKS: ReadonlyArray<readonly [string, string]> = [
  ["sample-complete-article", "مقاله کامل با همه قالب‌ها"],
  ["sample-long-article", "مقاله طولانی"],
  ["sample-no-author", "بدون نویسنده و مقاله مرتبط"],
  ["sample-article-4", "عنوان بسیار طولانی"],
  ["sample-missing-article", "نشانی نامعتبر"],
];

// ---------------------------------------------------------------- Legal
const LEGAL_NOTE =
  "متن نمونه نمایشی — این بند هیچ تعهد یا شرط حقوقی ایجاد نمی‌کند. متن حقوقی نهایی را مالک روانچک در پنل مدیریت ثبت می‌کند.";
function legal(kind: LegalKind, scenario: string) {
  const name = kind === "terms" ? "قوانین و شرایط استفاده" : "سیاست حریم خصوصی";
  const count = scenario === "long" ? 14 : scenario === "minimal" ? 2 : 5;
  const minimal = scenario === "minimal";
  const second = scenario === "version-2";
  return {
    seo: { title: `${name} (نمونه نمایشی)`, description: `${name} روانچک — متن نمونه نمایشی.` },
    title: name,
    intro: minimal ? null : LEGAL_NOTE,
    version: minimal ? null : second ? "۲٫۰ (نمونه)" : "۱٫۰ (نمونه)",
    effectiveDate: minimal ? null : second ? "2026-11-01" : "2026-03-21",
    updatedAt: minimal ? null : second ? "2026-11-15" : "2026-04-10",
    sections: [
      ...Array.from({ length: count }, (_, i) => ({
        id: `sec-${i + 1}`,
        title: `بخش نمونه ${(i + 1).toLocaleString("fa-IR")}${second ? " (نسخه دوم)" : ""}`,
        order: i + 1,
        body: [p(LEGAL_NOTE), ...(scenario === "long" ? [p(LEGAL_NOTE), p(LEGAL_NOTE)] : [])],
        subsections: minimal
          ? []
          : [
              {
                id: `sec-${i + 1}-a`,
                title: "زیربخش نمونه الف",
                order: 1,
                body: [p(LEGAL_NOTE), { type: "list", items: ["مورد نمونه", "مورد نمونه"] }],
              },
              ...(i === 1
                ? [
                    {
                      id: `sec-${i + 1}-b`,
                      title: "زیربخش نمونه با جدول",
                      order: 2,
                      body: [
                        {
                          type: "table",
                          headers: ["عنوان نمونه", "شرح نمونه"],
                          rows: [["مورد", "متن نمونه"]],
                        },
                      ],
                    },
                  ]
                : []),
              {
                id: `sec-${i + 1}-h`,
                title: "زیربخش پنهان",
                order: 3,
                visible: false,
                body: [p("نباید دیده شود")],
              },
            ],
      })),
      {
        id: "sec-hidden",
        title: "بخش پنهان",
        order: 99,
        visible: false,
        body: [p("نباید دیده شود")],
      },
    ],
    contactNote:
      minimal || kind === "terms"
        ? null
        : "راه ارتباط برای پرسش‌های حریم خصوصی در متن نهایی مشخص می‌شود (نمونه نمایشی).",
    attachment: null,
  };
}

function scenarioOrThrow(area: EditorialArea) {
  const key = state[area];
  if (key === "error") throw serviceError();
  return key;
}
export const previewEditorialApi: EditorialApi = {
  async getAboutPage() {
    await wait();
    return aboutPage(scenarioOrThrow("about"));
  },
  async getContactPage() {
    await wait();
    return contactPage(state.contact);
  },
  // Entered values are never stored, logged or sent anywhere: only the outcome is simulated.
  async submitContact() {
    await wait();
    if (state.contact === "network")
      throw new EditorialApiError("network", "ارتباط با سرویس برقرار نشد. (نمونه نمایشی)");
    if (state.contact === "server")
      throw new EditorialApiError("server", "سرویس در حال حاضر پاسخ‌گو نیست. (نمونه نمایشی)");
    if (state.contact === "reject")
      return {
        status: "rejected",
        message: "برخی اطلاعات پذیرفته نشد. (پاسخ نمونه نمایشی)",
        fieldErrors: { name: "این مقدار توسط سرویس پذیرفته نشد. (نمونه نمایشی)" },
      };
    return { status: "accepted" };
  },
  async getBlog() {
    await wait();
    return blogConfig(scenarioOrThrow("blog"));
  },
  async listArticles(query) {
    await wait();
    return listArticles(query, scenarioOrThrow("blog"));
  },
  async getArticle(slug) {
    await wait();
    return article(slug);
  },
  async getLegalDocument(kind) {
    await wait();
    return legal(kind, scenarioOrThrow("legal"));
  },
};
