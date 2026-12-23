import {
  SubscriptionApiError,
  type CheckoutQuote,
  type CurrentSubscription,
  type DiscountCodeResponse,
  type Money,
  type PaymentResult,
  type PlanCatalog,
  type SubscriptionApi,
  type SubscriptionCapabilities,
  type SubscriptionOverview,
  type SubscriptionPlan,
  type TransactionDetails,
  type TransactionQuery,
} from "@/types/subscription";

// Entirely synthetic development fixtures. None of these codes, prices or references is real.
const toman = (amount: number): Money => ({ amount, currency: "IRT" });
const activeCapabilities: SubscriptionCapabilities = {
  canCreateAssessment: true,
  canRegisterPatient: true,
  canEditPatient: true,
  canUploadDocuments: true,
  canViewResults: true,
  canDownloadAnalysisPdf: true,
  canCompareResults: true,
  canPurchaseSubscription: true,
  canRenewSubscription: true,
  canAccessSupport: true,
};
const individualFeatures = [
  "دسترسی نامحدود به آزمون‌های موجود",
  "ارسال نامحدود آزمون برای مراجعین",
  "مشاهده نتایج و دریافت تحلیل‌های PDF",
  "مدیریت پرونده و اسناد مراجعین",
  "مقایسه نتایج سازگار در گذر زمان",
];
const clinicFeatures = [
  "چهار حساب مستقل روان‌شناس",
  "یک حساب مستقل مدیر کلینیک با دسترسی فقط‌خواندنی",
  "دسترسی نامحدود به آزمون‌ها برای روان‌شناسان مجاز",
  "پرونده مستقل برای هر روان‌شناس",
  "امکان مشاهده پرونده‌ها و نتایج توسط مدیر کلینیک",
];
const plans: SubscriptionPlan[] = [
  {
    id: "individual-1m",
    name: "اشتراک یک ماهه",
    description: "دسترسی کامل فردی برای یک دوره اشتراک",
    durationLabel: "یک ماه",
    accountType: "individual",
    price: toman(790_000),
    originalPrice: null,
    promotionalLabel: null,
    features: individualFeatures,
    available: true,
    displayOrder: 1,
    recommended: false,
    current: false,
    discountEligible: true,
  },
  {
    id: "individual-2m",
    name: "اشتراک دو ماهه",
    description: "تداوم دسترسی فردی بدون محدودیت در تعداد آزمون",
    durationLabel: "دو ماه",
    accountType: "individual",
    price: toman(1_490_000),
    originalPrice: toman(1_580_000),
    promotionalLabel: "قیمت پیشنهادی نمونه",
    features: individualFeatures,
    available: true,
    displayOrder: 2,
    recommended: false,
    current: false,
    discountEligible: true,
  },
  {
    id: "individual-3m",
    name: "اشتراک سه ماهه",
    description: "دسترسی کامل فردی برای فعالیت مستمر حرفه‌ای",
    durationLabel: "سه ماه",
    accountType: "individual",
    price: toman(2_090_000),
    originalPrice: toman(2_370_000),
    promotionalLabel: "قیمت پیشنهادی نمونه",
    features: individualFeatures,
    available: true,
    displayOrder: 3,
    recommended: true,
    current: true,
    discountEligible: true,
  },
  {
    id: "individual-6m",
    name: "اشتراک شش ماهه",
    description: "دسترسی کامل فردی برای دوره طولانی‌تر",
    durationLabel: "شش ماه",
    accountType: "individual",
    price: null,
    originalPrice: null,
    promotionalLabel: null,
    features: individualFeatures,
    available: true,
    displayOrder: 4,
    recommended: false,
    current: false,
    discountEligible: false,
  },
  {
    id: "clinic-1m",
    name: "اشتراک یک ماهه کلینیک",
    description: "اشتراک ویژه کلینیک‌ها با حساب‌های مستقل",
    durationLabel: "یک ماه",
    accountType: "clinic",
    price: toman(5_900_000),
    originalPrice: null,
    promotionalLabel: null,
    features: clinicFeatures,
    available: true,
    displayOrder: 5,
    recommended: false,
    current: false,
    discountEligible: true,
  },
];

export const subscriptionPreview: SubscriptionOverview = {
  current: {
    plan: plans.find((plan) => plan.id === "individual-3m") ?? null,
    accountType: "individual",
    accountTypeLabel: "حساب فردی روان‌شناس",
    status: "active",
    activatedAt: "2026-10-19T09:00:00+03:30",
    expiresAt: "2027-01-17T09:00:00+03:30",
    resultAccessEndsAt: null,
    remainingDays: 42,
    progressPercent: 47,
    accessMessage: null,
    features: individualFeatures,
    capabilities: activeCapabilities,
  },
  history: [
    {
      id: "subscription-history-1",
      planName: "اشتراک یک ماهه",
      activatedAt: "2026-09-18T09:00:00+03:30",
      expiresAt: "2026-10-18T09:00:00+03:30",
      status: "expired",
      transactionReference: "RC-DEMO-10018",
    },
    {
      id: "subscription-history-2",
      planName: "اشتراک دو ماهه",
      activatedAt: "2026-07-19T09:00:00+03:30",
      expiresAt: "2026-09-17T09:00:00+03:30",
      status: "expired",
      transactionReference: "RC-DEMO-10017",
    },
  ],
};

const baseNotices = [
  "این پیش‌نمایش است؛ مبالغ و شناسه‌ها ساختگی‌اند و هیچ پرداخت واقعی انجام نمی‌شود.",
  "اعتبار و تاریخ دقیق اشتراک پس از تأیید سرویس روانچک مشخص می‌شود.",
];
const quote = (
  id: string,
  planId: string,
  base: number,
  discount: number | null,
  payable: number,
  discountCode: string | null = null,
): CheckoutQuote => ({
  id,
  planId,
  baseAmount: toman(base),
  discountAmount: discount === null ? null : toman(discount),
  payableAmount: toman(payable),
  discountCode,
  paymentAvailable: false,
  paymentUnavailableReason: "پرداخت واقعی هنوز متصل نیست. این بخش فقط برای بازبینی طراحی است.",
  notices: baseNotices,
});
const checkoutQuotes: Record<string, CheckoutQuote> = {
  "individual-1m": quote("quote-demo-1m", "individual-1m", 790_000, null, 790_000),
  "individual-2m": quote("quote-demo-2m", "individual-2m", 1_490_000, null, 1_490_000),
  "individual-3m": quote("quote-demo-3m", "individual-3m", 2_090_000, null, 2_090_000),
  "clinic-1m": quote("quote-demo-clinic", "clinic-1m", 5_900_000, null, 5_900_000),
};
const discountedQuotes: Record<string, CheckoutQuote> = {
  "individual-1m": quote(
    "quote-demo-1m-discount",
    "individual-1m",
    790_000,
    79_000,
    711_000,
    "DEMO-VALID",
  ),
  "individual-2m": quote(
    "quote-demo-2m-discount",
    "individual-2m",
    1_490_000,
    149_000,
    1_341_000,
    "DEMO-VALID",
  ),
  "individual-3m": quote(
    "quote-demo-3m-discount",
    "individual-3m",
    2_090_000,
    209_000,
    1_881_000,
    "DEMO-VALID",
  ),
  "clinic-1m": quote(
    "quote-demo-clinic-discount",
    "clinic-1m",
    5_900_000,
    590_000,
    5_310_000,
    "DEMO-VALID",
  ),
};

const paymentResults: PaymentResult[] = [
  {
    reference: "RC-DEMO-PAY-2001",
    status: "success",
    amount: toman(2_090_000),
    planName: "اشتراک سه ماهه",
    paidAt: "2026-12-07T10:30:00+03:30",
    activationMessage: "فعال‌سازی اشتراک در پاسخ تأییدشده سرویس ثبت شده است.",
    reason: null,
    developmentSimulationAvailable: false,
  },
  {
    reference: "RC-DEMO-PAY-2002",
    status: "failed",
    amount: toman(2_090_000),
    planName: "اشتراک سه ماهه",
    paidAt: "2026-12-07T10:35:00+03:30",
    activationMessage: null,
    reason: "تأیید تراکنش نمونه توسط سرویس انجام نشد؛ مبلغی در این پیش‌نمایش جابه‌جا نشده است.",
    developmentSimulationAvailable: false,
  },
  {
    reference: "RC-DEMO-PAY-2003",
    status: "pending",
    amount: toman(1_490_000),
    planName: "اشتراک دو ماهه",
    paidAt: "2026-12-07T10:40:00+03:30",
    activationMessage: "وضعیت اشتراک تا دریافت تأیید نهایی سرویس تغییر نمی‌کند.",
    reason: null,
    developmentSimulationAvailable: false,
  },
  {
    reference: "RC-DEMO-PAY-2004",
    status: "cancelled",
    amount: toman(790_000),
    planName: "اشتراک یک ماهه",
    paidAt: null,
    activationMessage: null,
    reason: "ادامه فرایند نمونه لغو شده است؛ تراکنش موفقی ثبت نشده است.",
    developmentSimulationAvailable: false,
  },
];

const transactionSeeds: [
  string,
  string,
  string,
  TransactionDetails["status"],
  string | null,
  number,
  number | null,
  number | null,
][] = [
  [
    "tx-2012",
    "individual-3m",
    "اشتراک سه ماهه",
    "success",
    "2026-12-07T10:30:00+03:30",
    2_090_000,
    209_000,
    1_881_000,
  ],
  [
    "tx-2011",
    "individual-2m",
    "اشتراک دو ماهه",
    "pending",
    "2026-12-05T12:15:00+03:30",
    1_490_000,
    null,
    null,
  ],
  [
    "tx-2010",
    "individual-1m",
    "اشتراک یک ماهه",
    "failed",
    "2026-12-03T09:20:00+03:30",
    790_000,
    null,
    790_000,
  ],
  [
    "tx-2009",
    "clinic-1m",
    "اشتراک یک ماهه کلینیک",
    "cancelled",
    "2026-11-28T16:45:00+03:30",
    5_900_000,
    null,
    null,
  ],
  [
    "tx-2008",
    "individual-3m",
    "اشتراک سه ماهه",
    "success",
    "2026-10-19T09:00:00+03:30",
    2_370_000,
    280_000,
    2_090_000,
  ],
  [
    "tx-2007",
    "individual-1m",
    "اشتراک یک ماهه",
    "success",
    "2026-09-18T09:00:00+03:30",
    750_000,
    null,
    750_000,
  ],
  [
    "tx-2006",
    "individual-2m",
    "اشتراک دو ماهه",
    "success",
    "2026-07-19T09:00:00+03:30",
    1_500_000,
    100_000,
    1_400_000,
  ],
  [
    "tx-2005",
    "individual-1m",
    "اشتراک یک ماهه",
    "failed",
    "2026-07-18T14:00:00+03:30",
    750_000,
    null,
    750_000,
  ],
  [
    "tx-2004",
    "individual-1m",
    "اشتراک یک ماهه",
    "success",
    "2026-06-18T11:00:00+03:30",
    750_000,
    null,
    750_000,
  ],
  [
    "tx-2003",
    "individual-2m",
    "اشتراک دو ماهه",
    "pending",
    "2026-05-17T10:00:00+03:30",
    1_500_000,
    null,
    null,
  ],
  [
    "tx-2002",
    "individual-1m",
    "اشتراک یک ماهه",
    "success",
    "2026-05-18T08:30:00+03:30",
    750_000,
    null,
    750_000,
  ],
  [
    "tx-2001",
    "individual-1m",
    "اشتراک یک ماهه",
    "cancelled",
    "2026-04-16T13:10:00+03:30",
    750_000,
    null,
    null,
  ],
];
const transactions: TransactionDetails[] = transactionSeeds.map(
  ([id, planId, planName, status, paidAt, original, discount, final], index) => ({
    id,
    orderId: `ORDER-DEMO-${String(3001 + index)}`,
    planId,
    planName,
    status,
    paidAt,
    originalAmount: toman(original),
    discountAmount: discount === null ? null : toman(discount),
    finalAmount: final === null ? null : toman(final),
    paymentReference: status === "success" ? `RC-DEMO-${10001 + index}` : null,
    trackingNumber:
      status === "pending" || status === "success" ? `TRACK-DEMO-${4001 + index}` : null,
    verificationStatus:
      status === "success"
        ? "verified"
        : status === "pending"
          ? "pending"
          : status === "failed"
            ? "failed"
            : "cancelled",
  }),
);

function discountResponse(
  status: DiscountCodeResponse["status"],
  message: string,
): DiscountCodeResponse {
  return { status, message, quote: null };
}
export const previewSubscriptionApi: SubscriptionApi = {
  async getOverview() {
    return structuredClone(subscriptionPreview);
  },
  async listPlans(): Promise<PlanCatalog> {
    return {
      plans: structuredClone(plans),
      individualFeatures: [...individualFeatures],
      clinicFeatures: [...clinicFeatures],
      comparison: [
        { label: "دسترسی به همه آزمون‌های موجود", individual: true, clinic: true },
        { label: "ارسال نامحدود آزمون", individual: true, clinic: true },
        { label: "مدیریت پرونده و اسناد مراجعین", individual: true, clinic: true },
        { label: "چهار حساب مستقل روان‌شناس", individual: false, clinic: true },
        { label: "حساب فقط‌خواندنی مدیر کلینیک", individual: false, clinic: true },
      ],
    };
  },
  async getCheckoutQuote(planId) {
    const selected = checkoutQuotes[planId];
    if (!selected)
      throw new SubscriptionApiError(
        "quoteUnavailable",
        "قیمت این اشتراک هنوز اعلام نشده است؛ امکان ساخت پیش‌فاکتور نمایشی وجود ندارد.",
      );
    return structuredClone(selected);
  },
  async applyDiscount(planId, code) {
    const normalized = code.trim().toUpperCase();
    if (normalized === "DEMO-VALID") {
      const selected = discountedQuotes[planId];
      return selected
        ? {
            status: "applied",
            message: "کد نمایشی اعمال شد؛ مبالغ از پاسخ از پیش‌تعریف‌شده سرویس نمایش داده می‌شوند.",
            quote: structuredClone(selected),
          }
        : discountResponse(
            "notApplicable",
            "این کد نمایشی برای اشتراک انتخاب‌شده قابل استفاده نیست.",
          );
    }
    if (normalized === "DEMO-INVALID")
      return discountResponse("invalid", "کد تخفیف نمایشی معتبر نیست.");
    if (normalized === "DEMO-EXPIRED")
      return discountResponse("expired", "مهلت کد تخفیف نمایشی به پایان رسیده است.");
    if (normalized === "DEMO-LIMIT")
      return discountResponse("usageLimit", "سقف استفاده از کد تخفیف نمایشی تکمیل شده است.");
    if (normalized === "DEMO-UNAVAILABLE")
      return discountResponse(
        "unavailable",
        "سرویس بررسی کد تخفیف در دسترس نیست؛ دوباره تلاش کنید.",
      );
    if (normalized === "DEMO-INAPPLICABLE")
      return discountResponse("notApplicable", "کد نمایشی برای این اشتراک قابل استفاده نیست.");
    return discountResponse("invalid", "کد واردشده در سناریوهای نمایشی تعریف نشده است.");
  },
  async requestPaymentSession() {
    throw new SubscriptionApiError(
      "paymentUnavailable",
      "پرداخت واقعی متصل نیست. ایجاد جلسه پرداخت باید پس از اتصال سرویس Django انجام شود.",
    );
  },
  async completeDevelopmentPayment() {
    throw new SubscriptionApiError(
      "paymentUnavailable",
      "تکمیل پرداخت فقط در شبیه‌ساز Django محیط توسعه در دسترس است.",
    );
  },
  async getPaymentResult(reference) {
    const result = paymentResults.find((item) => item.status === reference);
    if (!result) throw new SubscriptionApiError("notFound", "نتیجه پرداخت نمایشی پیدا نشد.");
    return structuredClone(result);
  },
  async listTransactions(query) {
    const normalized = query.search.trim().toLocaleLowerCase();
    const filtered = transactions.filter((item) => {
      const date = item.paidAt?.slice(0, 10) ?? "";
      return (
        (!normalized ||
          `${item.id} ${item.paymentReference ?? ""} ${item.orderId}`
            .toLocaleLowerCase()
            .includes(normalized)) &&
        (query.status === "all" || item.status === query.status) &&
        (!query.plan || item.planId === query.plan) &&
        (!query.from || date >= query.from) &&
        (!query.to || date <= query.to)
      );
    });
    filtered.sort((a, b) => {
      if (query.sort === "oldest") return (a.paidAt ?? "").localeCompare(b.paidAt ?? "");
      if (query.sort === "amountAsc")
        return (a.finalAmount?.amount ?? -1) - (b.finalAmount?.amount ?? -1);
      if (query.sort === "amountDesc")
        return (b.finalAmount?.amount ?? -1) - (a.finalAmount?.amount ?? -1);
      return (b.paidAt ?? "").localeCompare(a.paidAt ?? "");
    });
    const pageSize = 5;
    const total = filtered.length;
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(query.page, pages);
    return {
      items: structuredClone(filtered.slice((page - 1) * pageSize, page * pageSize)),
      total,
      page,
      pageSize,
      filters: { plans: plans.map(({ id, name }) => ({ id, name })) },
    };
  },
  async getTransaction(id) {
    const item = transactions.find((transaction) => transaction.id === id);
    if (!item) throw new SubscriptionApiError("notFound", "تراکنش نمایشی پیدا نشد.");
    return structuredClone(item);
  },
};

export type PreviewSubscriptionScenario =
  "active" | "clinic" | "none" | "expiredGrace" | "expiredClosed";
export function subscriptionScenario(scenario: PreviewSubscriptionScenario): CurrentSubscription {
  const current = structuredClone(subscriptionPreview.current);
  if (scenario === "clinic") {
    const clinic = plans.find((plan) => plan.id === "clinic-1m") ?? null;
    return {
      ...current,
      plan: clinic,
      accountType: "clinicMember",
      accountTypeLabel: "حساب روان‌شناس عضو کلینیک",
      features: clinicFeatures,
      accessMessage:
        "این حساب عضو کلینیک است. تخصیص اعضا فقط توسط مدیریت سرویس انجام می‌شود و خرید یا تمدید کلینیک بر عهده این حساب نیست.",
      capabilities: {
        ...activeCapabilities,
        canPurchaseSubscription: false,
        canRenewSubscription: false,
      },
    };
  }
  if (scenario === "none") {
    return {
      ...current,
      plan: null,
      status: "none",
      activatedAt: null,
      expiresAt: null,
      resultAccessEndsAt: null,
      remainingDays: null,
      progressPercent: null,
      accessMessage: "برای شروع ارزیابی، اشتراک مناسب فعالیت حرفه‌ای خود را انتخاب کنید.",
      features: [],
      capabilities: {
        ...activeCapabilities,
        canCreateAssessment: false,
        canRegisterPatient: false,
        canEditPatient: false,
        canUploadDocuments: false,
        canViewResults: false,
        canDownloadAnalysisPdf: false,
        canCompareResults: false,
        canRenewSubscription: false,
      },
    };
  }
  if (scenario === "expiredGrace") {
    return {
      ...current,
      status: "expiredGrace",
      activatedAt: "2026-08-20T09:00:00+03:30",
      expiresAt: "2026-11-20T09:00:00+03:30",
      resultAccessEndsAt: "2027-02-19T09:00:00+03:30",
      remainingDays: 0,
      progressPercent: 100,
      accessMessage:
        "اعتبار اشتراک شما به پایان رسیده است. برای ایجاد آزمون جدید، اشتراک خود را تمدید کنید. شما تا تاریخ مشخص‌شده امکان مشاهده نتایج قبلی و دانلود تحلیل‌ها را دارید.",
      capabilities: {
        ...activeCapabilities,
        canCreateAssessment: false,
        canRegisterPatient: false,
        canEditPatient: false,
        canUploadDocuments: false,
      },
    };
  }
  if (scenario === "expiredClosed") {
    return {
      ...current,
      status: "expiredClosed",
      activatedAt: "2026-01-10T09:00:00+03:30",
      expiresAt: "2026-04-10T09:00:00+03:30",
      resultAccessEndsAt: "2026-07-10T09:00:00+03:30",
      remainingDays: 0,
      progressPercent: 100,
      accessMessage:
        "مهلت مشاهده نتایج قبلی به پایان رسیده است. با تمدید اشتراک، دسترسی شما به نتایج مجدداً فعال خواهد شد.",
      capabilities: {
        ...activeCapabilities,
        canCreateAssessment: false,
        canRegisterPatient: false,
        canEditPatient: false,
        canUploadDocuments: false,
        canViewResults: false,
        canDownloadAnalysisPdf: false,
        canCompareResults: false,
      },
    };
  }
  return current;
}
