import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRunnerConfig } from "@/config/runner";
import { normalizeRunnerAccess, normalizeSubmissionResult } from "@/features/runner/adapter";
import { previewRunnerToken } from "@/features/runner/preview-link";
import { AssessmentRunnerPage, type RunnerServices } from "@/features/runner/runner";
import {
  EMPTY_ANSWERS,
  answerIssue,
  buildSubmission,
  progressPercent,
  toggleOption,
} from "@/features/runner/state";
import { createPreviewRunnerApi } from "@/mocks/runner";
import { previewWorkspaceApi } from "@/mocks/workspace";
import { openAssessment, runnerApi, submitAssessment } from "@/services/runner-api";
import { RunnerApiError, type RunnerApi, type RunnerSubmission } from "@/types/runner";

afterEach(cleanup);

const preview = () => createPreviewRunnerApi({ delay: 0 });
function servicesFor(api: RunnerApi = preview()) {
  const submit = vi.fn((token: string, s: RunnerSubmission) => submitAssessment(token, s, api));
  const services: RunnerServices = { open: (token) => openAssessment(token, api), submit };
  return { services, submit };
}
function mount(token: string, services: RunnerServices = servicesFor().services) {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <AssessmentRunnerPage token={token} services={services} />
    </QueryClientProvider>,
  );
}
const start = async () => fireEvent.click(await screen.findByRole("button", { name: "شروع آزمون" }));
const next = () => fireEvent.click(screen.getByRole("button", { name: /سؤال بعدی|پایان و ثبت پاسخ‌ها/ }));
const previous = () => fireEvent.click(screen.getByRole("button", { name: "سؤال قبلی" }));
const pick = (name: string | RegExp, role: "radio" | "checkbox" = "radio") =>
  fireEvent.click(screen.getByRole(role, { name }));
const loadImages = () => document.querySelectorAll("img.rn-image").forEach((el) => fireEvent.load(el));
/** Answers the three questions of the short preview assessment and opens the confirmation. */
async function answerShort() {
  await start();
  pick("بله");
  next();
  pick("گاهی");
  next();
  pick("آشپزی", "checkbox");
  next();
  return screen.findByRole("alertdialog");
}
const confirm = () => fireEvent.click(screen.getByRole("button", { name: "ثبت نهایی آزمون" }));

const q = (over: Record<string, unknown> = {}) => ({
  id: "q1",
  type: "single_choice",
  text: "پرسش",
  options: [
    { id: "b", label: "ب", order: 2 },
    { id: "a", label: "الف", order: 1 },
  ],
  required: true,
  order: 1,
  ...over,
});
const envelope = (questions: unknown[], over: Record<string, unknown> = {}) => ({
  state: "valid",
  assessment: { versionId: "v1", titleFa: "آزمون", questions, ...over },
});
const validOf = (raw: unknown) => {
  const ctx = normalizeRunnerAccess(raw);
  if (ctx.state !== "valid") throw new Error(`expected valid, got ${ctx.state}`);
  return ctx.assessment;
};

describe("Runner production boundary", () => {
  it("preview needs both development mode and the explicit flag", () => {
    expect(createRunnerConfig(true, "true").preview).toBe(true);
    expect(createRunnerConfig(false, "true").preview).toBe(false);
    expect(createRunnerConfig(true, undefined).preview).toBe(false);
  });
  it("fails closed without preview and never shows fixture questions", async () => {
    const api = await runnerApi(false);
    await expect(openAssessment("preview-mixed", api)).rejects.toBeInstanceOf(RunnerApiError);
    mount("preview-mixed", servicesFor(api).services);
    expect(await screen.findByText("آزمون بارگذاری نشد")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "شروع آزمون" })).toBeNull();
  });
  it("preview assignment links use the runner route and only preview tokens are opened", async () => {
    const a = await previewWorkspaceApi.createAssignment({ assessmentId: "dass-21", patientId: "p2" });
    expect(previewRunnerToken(a.url)).toBe(`preview-${a.id}`);
    expect(previewRunnerToken("https://ravancheck.example/assessment/real-token")).toBeNull();
    expect(previewRunnerToken("https://example.invalid/assessment/real-token")).toBeNull();
  });
});

describe("Runner delivery adapter", () => {
  it("orders questions and options by backend order and keeps variable counts", () => {
    const a = validOf(
      envelope([
        q({ id: "second", order: 2, options: Array.from({ length: 7 }, (_, i) => ({ id: `o${i}`, label: `گ${i}`, order: 7 - i })) }),
        q({ id: "first", order: 1 }),
      ]),
    );
    expect(a.questions.map((x) => x.id)).toEqual(["first", "second"]);
    expect(a.questions[0]?.options.map((o) => o.id)).toEqual(["a", "b"]);
    expect(a.questions[1]?.options).toHaveLength(7);
    expect(a.questions[1]?.options[0]?.id).toBe("o6");
  });
  it("strips scoring metadata from questions and options", () => {
    const a = validOf(
      envelope([q({ scale: "X", reverse: true, options: [{ id: "a", label: "الف", order: 1, weight: 3, correct: true }] })]),
    );
    expect(JSON.stringify(a)).not.toMatch(/weight|correct|scale|reverse/);
  });
  it.each([
    ["unsupported type", q({ type: "free_text" })],
    ["missing options", q({ options: [] })],
    ["missing text and image", q({ text: null })],
    ["image option without image", q({ type: "image_choice" })],
    ["unsafe stimulus image", q({ image: { url: "javascript:alert(1)", alt: "" } })],
    ["impossible selection limits", q({ type: "multiple_choice", selectionMin: 3, selectionMax: 2 })],
    ["duplicate option ids", q({ options: [{ id: "a", label: "۱", order: 1 }, { id: "a", label: "۲", order: 2 }] })],
  ])("blocks the whole assessment for %s instead of skipping the question", (_, bad) => {
    expect(normalizeRunnerAccess(envelope([q({ id: "ok" }), bad])).state).toBe("unsupported");
  });
  it("blocks when the declared question count disagrees or questions are missing", () => {
    expect(normalizeRunnerAccess(envelope([q()], { questionCount: 2 })).state).toBe("unsupported");
    expect(normalizeRunnerAccess(envelope([])).state).toBe("unsupported");
  });
  it("accepts missing optional content and maps unknown states to a neutral unavailable state", () => {
    const a = validOf(envelope([q()]));
    expect(a.introduction).toMatchObject({ titleEn: null, estimatedMinutes: null, cover: null, psychologist: null, notices: [] });
    expect(normalizeRunnerAccess({ state: "something_new" }).state).toBe("unavailable");
    expect(normalizeRunnerAccess(null).state).toBe("unavailable");
    expect(normalizeRunnerAccess({ state: "expired" }).state).toBe("expired");
  });
  it("treats an unreadable submission response as unknown, never as success", () => {
    expect(normalizeSubmissionResult({ outcome: "saved?" })).toBeNull();
    expect(normalizeSubmissionResult({ outcome: "accepted" })?.outcome).toBe("accepted");
  });
});

describe("Runner answer state", () => {
  const a = validOf(
    envelope([
      q(),
      q({ id: "m", type: "multiple_choice", order: 2, selectionMin: 2, selectionMax: 2, options: [1, 2, 3].map((n) => ({ id: `o${n}`, label: `گ${n}`, order: n })) }),
      q({ id: "opt", type: "multiple_choice", order: 3, required: false }),
    ]),
  );
  const [single, multi, optional] = a.questions as [typeof a.questions[0], typeof a.questions[0], typeof a.questions[0]];
  it("single choice replaces the previous selection", () => {
    const one = toggleOption(single, EMPTY_ANSWERS, "a");
    expect(toggleOption(single, one, "b")["q1"]).toEqual(["b"]);
    expect(toggleOption(single, one, "not-an-option")).toBe(one);
  });
  it("multiple choice toggles, removes and respects the backend maximum", () => {
    let s = toggleOption(multi, EMPTY_ANSWERS, "o1");
    expect(answerIssue(multi, s)).toBe("min");
    s = toggleOption(multi, s, "o2");
    expect(toggleOption(multi, s, "o3")).toBe(s);
    expect(answerIssue(multi, s)).toBeNull();
    expect(toggleOption(multi, s, "o1")["m"]).toEqual(["o2"]);
  });
  it("requires required questions and lets optional ones stay empty", () => {
    expect(answerIssue(single, EMPTY_ANSWERS)).toBe("required");
    expect(answerIssue(optional, EMPTY_ANSWERS)).toBeNull();
  });
  it("submission carries only the version and selected identifiers", () => {
    const s = toggleOption(multi, toggleOption(multi, toggleOption(single, EMPTY_ANSWERS, "b"), "o3"), "o1");
    expect(buildSubmission(a, s)).toEqual({
      versionId: "v1",
      answers: [
        { questionId: "q1", optionIds: ["b"] },
        { questionId: "m", optionIds: ["o1", "o3"] },
        { questionId: "opt", optionIds: [] },
      ],
    });
  });
  it("progress is the navigation position", () => {
    expect(progressPercent(19, 71)).toBe(28);
    expect(progressPercent(2, 3)).toBe(100);
  });
});

describe("Runner link states", () => {
  it.each([
    ["preview-invalid", "این لینک آزمون قابل استفاده نیست"],
    ["preview-revoked", "این لینک آزمون قابل استفاده نیست"],
    ["preview-expired", "اعتبار لینک آزمون به پایان رسیده است"],
    ["preview-completed", "این آزمون قبلاً تکمیل شده است"],
    ["preview-unavailable", "این آزمون در دسترس نیست"],
    ["preview-temporary", "آزمون موقتاً در دسترس نیست"],
    ["preview-unsupported", "نمایش این آزمون در حال حاضر ممکن نیست"],
    ["preview-error", "آزمون بارگذاری نشد"],
    ["not-a-preview-token", "این لینک آزمون قابل استفاده نیست"],
  ])("%s shows its state without any question", async (token, heading) => {
    mount(token);
    expect(await screen.findByRole("heading", { name: heading })).toBeInTheDocument();
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.queryByRole("button", { name: "شروع آزمون" })).toBeNull();
  });
  it("shows only the loading message until the service answers", async () => {
    let release: (value: unknown) => void = () => {};
    const services: RunnerServices = {
      open: async () => normalizeRunnerAccess(await new Promise((r) => (release = r))),
      submit: vi.fn(),
    };
    mount("preview-short", services);
    expect(screen.getByText("در حال آماده‌سازی آزمون...")).toBeInTheDocument();
    expect(screen.queryByRole("heading")).toBeNull();
    release(await preview().open("preview-short"));
    expect(await screen.findByRole("heading", { name: "آزمون نمونه نمایشی" })).toBeInTheDocument();
  });
});

describe("Runner experience", () => {
  it("shows the introduction with dynamic counts and the unsaved-answers warning", async () => {
    mount("preview-mixed");
    expect(await screen.findByRole("heading", { name: "آزمون نمونه نمایشی" })).toBeInTheDocument();
    expect(screen.getByText("۸ سؤال")).toBeInTheDocument();
    expect(screen.getByText(/تا پیش از «ثبت نهایی» ذخیره نمی‌شوند/)).toBeInTheDocument();
    expect(screen.queryByRole("radio")).toBeNull();
    cleanup();
    mount("preview-long");
    expect(await screen.findByText("۴۰ سؤال")).toBeInTheDocument();
  });
  it("blocks required questions, keeps answers when going back and lets them change", async () => {
    mount("preview-short");
    await start();
    expect(screen.getByText("سؤال ۱ از ۳")).toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "سؤال قبلی" })).toBeDisabled();
    next();
    expect(screen.getByRole("alert")).toHaveTextContent("به این سؤال پاسخ دهید");
    expect(screen.getByText("سؤال ۱ از ۳")).toBeInTheDocument();
    pick("بله");
    // Selecting never advances on its own.
    expect(screen.getByText("سؤال ۱ از ۳")).toBeInTheDocument();
    next();
    expect(screen.getByText("سؤال ۲ از ۳")).toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(5);
    previous();
    expect(screen.getByRole("radio", { name: "بله" })).toBeChecked();
    pick("خیر");
    expect(screen.getByRole("radio", { name: "بله" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "خیر" })).toBeChecked();
  });
  it("multiple selection follows backend limits and restores selections", async () => {
    mount("preview-short");
    await start();
    pick("بله");
    next();
    pick("گاهی");
    next();
    expect(screen.getByText(/بین ۱ تا ۳ گزینه/)).toBeInTheDocument();
    for (const name of ["کتاب‌خوانی", "آشپزی", "باغبانی"]) pick(name, "checkbox");
    expect(screen.getByRole("checkbox", { name: "ورزش" })).toBeDisabled();
    pick("آشپزی", "checkbox");
    expect(screen.getByRole("checkbox", { name: "ورزش" })).toBeEnabled();
    previous();
    next();
    expect(screen.getByRole("checkbox", { name: "کتاب‌خوانی" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "آشپزی" })).not.toBeChecked();
  });
  it("image questions wait for their images and select one image option", async () => {
    mount("preview-mixed");
    await start();
    pick("بله");
    next();
    pick("گاهی");
    next();
    pick("ورزش", "checkbox");
    next();
    expect(screen.getByText("سؤال ۴ از ۸")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "سؤال بعدی" })).toBeDisabled();
    expect(screen.getAllByRole("radio")[0]).toBeDisabled();
    loadImages();
    expect(screen.getAllByRole("radio")).toHaveLength(4);
    fireEvent.click(screen.getAllByRole("radio")[1]!);
    fireEvent.click(screen.getAllByRole("radio")[2]!);
    expect(screen.getAllByRole("radio").map((r) => (r as HTMLInputElement).checked)).toEqual([false, false, true, false]);
    next();
    expect(screen.getByText("سؤال ۵ از ۸")).toBeInTheDocument();
  });
  it("a failed required image blocks answering until it loads on retry", async () => {
    mount("preview-image-failure");
    await start();
    pick("بله");
    next();
    document.querySelectorAll("img.rn-image").forEach((el, i) => (i === 0 ? fireEvent.error(el) : fireEvent.load(el)));
    expect(screen.getByRole("alert")).toHaveTextContent("تصویر این سؤال بارگذاری نشد");
    expect(screen.getByRole("button", { name: "پایان و ثبت پاسخ‌ها" })).toBeDisabled();
    expect(screen.getAllByRole("radio")[0]).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "بارگذاری دوباره تصویر" }));
    loadImages();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: "پایان و ثبت پاسخ‌ها" })).toBeEnabled();
  });
});

describe("Runner final submission", () => {
  it("confirms, submits once despite repeated clicks and shows completion only after acceptance", async () => {
    const { services, submit } = servicesFor();
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    mount("preview-short", services);
    const dialog = await answerShort();
    expect(within(dialog).getByText("آیا از ثبت نهایی پاسخ‌های خود اطمینان دارید؟")).toBeInTheDocument();
    expect(within(dialog).getByText(/به ۳ سؤال از ۳ سؤال/)).toBeInTheDocument();
    expect(screen.queryByText("آزمون شما با موفقیت تکمیل شد")).toBeNull();
    confirm();
    confirm();
    expect(await screen.findByRole("heading", { name: "آزمون شما با موفقیت تکمیل شد" })).toBeInTheDocument();
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.calls[0]?.[1]).toEqual({
      versionId: "preview-version-1",
      answers: [
        { questionId: "q-two", optionIds: ["o1"] },
        { questionId: "q-five", optionIds: ["o3"] },
        { questionId: "q-multi", optionIds: ["o2"] },
      ],
    });
    expect(screen.queryByRole("radio")).toBeNull();
    expect(document.body.textContent).not.toMatch(/نمره|امتیاز|تفسیر/);
    // Nothing is persisted, and the URL carries no answers.
    expect(setItem).not.toHaveBeenCalled();
    expect(window.location.search).toBe("");
    setItem.mockRestore();
  });
  it("returning to questions from the confirmation keeps answers editable", async () => {
    const { services, submit } = servicesFor();
    mount("preview-short", services);
    await answerShort();
    fireEvent.click(screen.getByRole("button", { name: "بازگشت به سؤالات" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByRole("checkbox", { name: "آشپزی" })).toBeChecked();
    expect(submit).not.toHaveBeenCalled();
  });
  it("a completed preview link cannot be answered again, and a fresh session has no answers", async () => {
    const { services } = servicesFor();
    mount("preview-short", services);
    await answerShort();
    confirm();
    await screen.findByRole("heading", { name: "آزمون شما با موفقیت تکمیل شد" });
    cleanup();
    mount("preview-short", services);
    expect(await screen.findByRole("heading", { name: "این آزمون قبلاً تکمیل شده است" })).toBeInTheDocument();
    cleanup();
    mount("preview-short");
    await start();
    expect(screen.getByRole("radio", { name: "بله" })).not.toBeChecked();
  });
  it("failed submissions keep the answers in the session", async () => {
    const base = preview();
    for (const [outcome, message] of [
      ["temporary_failure", /اختلال موقت سرویس/],
      ["validation_error", /پاسخ‌ها را کامل ندانست/],
    ] as const) {
      const api: RunnerApi = { open: () => base.open("preview-short"), submit: async () => ({ outcome }) };
      mount("t", servicesFor(api).services);
      await answerShort();
      confirm();
      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(screen.getByRole("checkbox", { name: "آشپزی" })).toBeChecked();
      expect(screen.queryByText("آزمون شما با موفقیت تکمیل شد")).toBeNull();
      cleanup();
    }
    const offline: RunnerApi = {
      open: () => base.open("preview-short"),
      submit: () => Promise.reject(new RunnerApiError("network")),
    };
    mount("t", servicesFor(offline).services);
    await answerShort();
    confirm();
    expect(await screen.findByText(/پاسخ‌ها ارسال نشدند/)).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "آشپزی" })).toBeChecked();
  });
  it("follows an authoritative expired or completed response during submission", async () => {
    const base = preview();
    for (const [outcome, heading] of [
      ["expired", "اعتبار لینک آزمون به پایان رسیده است"],
      ["completed", "این آزمون قبلاً تکمیل شده است"],
    ] as const) {
      const api: RunnerApi = { open: () => base.open("preview-short"), submit: async () => ({ outcome }) };
      mount("t", servicesFor(api).services);
      await answerShort();
      confirm();
      expect(await screen.findByRole("heading", { name: heading })).toBeInTheDocument();
      expect(screen.queryByRole("checkbox")).toBeNull();
      cleanup();
    }
  });
  it("an unknown outcome claims nothing, never resends by itself and checks the link state", async () => {
    const base = preview();
    let state: "valid" | "completed" = "valid";
    const api: RunnerApi = {
      open: async () => (state === "valid" ? base.open("preview-short") : { state }),
      submit: () => Promise.reject(new Error("connection dropped")),
    };
    const { services, submit } = servicesFor(api);
    mount("t", services);
    await answerShort();
    confirm();
    expect(await screen.findByRole("heading", { name: "وضعیت ثبت پاسخ‌ها مشخص نیست" })).toBeInTheDocument();
    expect(screen.queryByText("آزمون شما با موفقیت تکمیل شد")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "بررسی وضعیت ثبت" }));
    expect(await screen.findByText(/هنوز ثبت نشده‌اند/)).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "آشپزی" })).toBeChecked();
    expect(submit).toHaveBeenCalledTimes(1);
    // Second attempt: Django now reports the assignment as completed.
    next();
    await screen.findByRole("alertdialog");
    confirm();
    await screen.findByRole("heading", { name: "وضعیت ثبت پاسخ‌ها مشخص نیست" });
    state = "completed";
    fireEvent.click(screen.getByRole("button", { name: "بررسی وضعیت ثبت" }));
    expect(await screen.findByRole("heading", { name: "این آزمون قبلاً تکمیل شده است" })).toBeInTheDocument();
  });
});

describe("Runner privacy", () => {
  it("runner code never touches persistent browser storage or logging", () => {
    const sources = import.meta.glob("../features/runner/*", { query: "?raw", import: "default", eager: true });
    const text = Object.values(sources).join("\n");
    expect(Object.keys(sources).length).toBeGreaterThan(5);
    expect(text).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie|console\./);
  });
});
