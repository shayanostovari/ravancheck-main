import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  isRedirect,
  RouterProvider,
} from "@tanstack/react-router";
import { routeTree } from "@/routeTree.gen";
import { createAuthConfig } from "@/config/auth";
import {
  normalizeAuthContext,
  normalizeChallenge,
  normalizeRegistrationVerification,
  normalizeSession,
} from "@/features/auth/adapter";
import { OtpInput } from "@/features/auth/fields";
import { flowMemory } from "@/features/auth/flow-memory";
import {
  accessFor,
  authErrorMessage,
  cleanOtp,
  destinationAfterSignIn,
  normalizeMobile,
  returnPathFor,
  validateNewPassword,
} from "@/features/auth/logic";
import { LoginScreen } from "@/features/auth/login";
import { PasswordRecoveryScreen, PasswordResetScreen } from "@/features/auth/recovery";
import { LegalAcknowledgment, RegistrationScreen } from "@/features/auth/register";
import {
  AccessBlockedError,
  AccessState,
  LogoutDialog,
  requireAccess,
} from "@/features/auth/session";
import { validatePasswordForm } from "@/features/settings/security";
import {
  authApi,
  authQueries,
  authService,
  createAuthService,
  djangoAuthApi,
  unconnectedAuthApi,
} from "@/services/auth-api";
import { editorialQueries } from "@/services/editorial-api";
import {
  previewAuthApi,
  resetAuthPreview,
  setAuthPreviewCodeLength,
  setAuthPreviewDelay,
  setAuthPreviewRole,
  setAuthScenario,
  setSessionScenario,
} from "@/mocks/auth";
import { AuthApiError } from "@/types/auth";

const preview = createAuthService(async () => previewAuthApi);
beforeAll(() => setAuthPreviewDelay(0));
afterEach(() => {
  cleanup();
  resetAuthPreview();
  flowMemory.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function show(node: ReactNode, client = new QueryClient()) {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <>{node}</>, notFoundComponent: () => <>{node}</> }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(document.body.textContent).not.toBe(""));
  return { router, client };
}
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const path = (router: { state: { location: { pathname: string } } }) => router.state.location.pathname;
const MOBILE = /^شماره موبایل/;
const kindOf = (promise: Promise<unknown>) =>
  promise.then(
    () => "resolved",
    (e: unknown) => (e instanceof AuthApiError ? e.kind : "other"),
  );

describe("Phase 9 routes and indexing", () => {
  const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
  it("matches the four account routes on direct load", () => {
    for (const p of ["/login", "/register", "/forgot-password", "/reset-password"])
      expect(router.matchRoutes(p).at(-1)?.routeId).toBe(p);
  });
  it("keeps account pages out of search indexes", () => {
    for (const p of ["/login", "/register", "/forgot-password", "/reset-password"] as const) {
      const head = router.routesByPath[p].options.head?.({} as never) as { meta: { name?: string; content?: string }[] };
      expect(head.meta.find((m) => m.name === "robots")?.content).toContain("noindex");
    }
  });
  it("guards the two private areas and never the patient assessment link", () => {
    expect(router.routesById["/dashboard"].options.beforeLoad).toBeTypeOf("function");
    expect(router.routesById["/clinic"].options.beforeLoad).toBeTypeOf("function");
    expect(router.routesById["/assessment/$token"].options.beforeLoad).toBeUndefined();
    expect(returnPathFor("/assessment/some-token")).toBeUndefined();
    expect(readFileSync("src/features/runner/runner.tsx", "utf8")).not.toMatch(/features\/auth|auth-api/);
  });
});

describe("mobile number and code input rules", () => {
  it("normalises Persian, Arabic and international forms to 09xxxxxxxxx", () => {
    expect(normalizeMobile("۰۹۱۲۳۴۵۶۷۸۹")).toBe("09123456789");
    expect(normalizeMobile("٠٩١٢٣٤٥٦٧٨٩")).toBe("09123456789");
    expect(normalizeMobile("+98 912 345 6789")).toBe("09123456789");
    expect(normalizeMobile("00989123456789")).toBe("09123456789");
    expect(normalizeMobile("9123456789")).toBe("09123456789");
  });
  it("rejects text that cannot be an Iranian mobile number", () => {
    for (const value of ["", "0912345678", "02112345678", "091234567890", "abc"])
      expect(normalizeMobile(value)).toBeNull();
  });
  it("cleans typed and pasted codes to the configured length", () => {
    expect(cleanOtp("۱۲ ۳۴-۵", 5)).toBe("12345");
    expect(cleanOtp("٩٨٧٦٥٤٣", 4)).toBe("9876");
    expect(cleanOtp("کد: 4821", 6)).toBe("4821");
  });
  it("accepts a pasted code with Persian digits in the code field", () => {
    const onChange = vi.fn();
    render(<OtpInput value="" onChange={onChange} length={6} />);
    const input = screen.getByLabelText(/^کد تأیید/);
    expect(input).toHaveAttribute("autocomplete", "one-time-code");
    expect(input).toHaveAttribute("maxlength", "6");
    expect(input).toHaveAttribute("dir", "ltr");
    fireEvent.paste(input, { clipboardData: { getData: () => " ۱۲۳ ۴۵۶ ۷ " } });
    expect(onChange).toHaveBeenCalledWith("123456");
  });
});

describe("role-aware destinations", () => {
  it("sends each confirmed role to its own area", () => {
    expect(destinationAfterSignIn("psychologist", undefined)).toBe("/dashboard");
    expect(destinationAfterSignIn("clinicManager", undefined)).toBe("/clinic");
  });
  it("uses a return path only inside the confirmed role's area", () => {
    expect(destinationAfterSignIn("psychologist", "/dashboard/patients/p-1")).toBe("/dashboard/patients/p-1");
    expect(destinationAfterSignIn("clinicManager", "/clinic/results")).toBe("/clinic/results");
    expect(destinationAfterSignIn("psychologist", "/clinic/results")).toBe("/dashboard");
    expect(destinationAfterSignIn("clinicManager", "/dashboard")).toBe("/clinic");
  });
  it("refuses outside addresses, protocol tricks and patient links", () => {
    for (const bad of [
      "https://evil.example/dashboard",
      "//evil.example/dashboard",
      "/dashboard//evil.example",
      "/dashboard/../clinic",
      "/\\evil.example",
      "javascript:alert(1)",
      "/assessment/token",
      "/dashboardx",
      "dashboard",
      42,
      null,
    ])
      expect(destinationAfterSignIn("psychologist", bad)).toBe("/dashboard");
  });
  it("turns Django's session answer into a presentation decision", () => {
    const account = (role: "psychologist" | "clinicManager") => ({
      displayName: "",
      role,
      capabilities: { canAccessDashboard: true, canAccessClinic: false },
    });
    expect(accessFor("psychologist", { state: "authenticated", account: account("psychologist") }).kind).toBe("granted");
    expect(accessFor("clinicManager", { state: "authenticated", account: account("psychologist") })).toEqual({ kind: "denied", home: "/dashboard" });
    expect(accessFor("psychologist", { state: "unauthenticated", account: null }).kind).toBe("login");
    expect(accessFor("psychologist", { state: "expired", account: null }).kind).toBe("expired");
    expect(accessFor("psychologist", { state: "restricted", account: null }).kind).toBe("restricted");
    expect(accessFor("psychologist", { state: "unauthorized", account: null }).kind).toBe("denied");
  });
});

describe("Django response mapping", () => {
  it("never accepts an unknown or client-style role", () => {
    expect(() => normalizeSession({ state: "authenticated", account: { role: "admin" } })).toThrow();
    expect(() => normalizeSession({ state: "authenticated" })).toThrow();
    expect(normalizeSession({ state: "expired", account: { role: "psychologist" } }).account).toBeNull();
  });
  it("takes the code length from the response instead of assuming one", () => {
    for (const codeLength of [4, 5, 6, 8])
      expect(normalizeChallenge({ challengeId: "c", codeLength }).codeLength).toBe(codeLength);
    expect(() => normalizeChallenge({ challengeId: "c" })).toThrow();
  });
  it("orders, hides and sanitises editable sign-in content", async () => {
    const { content } = normalizeAuthContext(await previewAuthApi.getContext());
    expect(content.pages.login.title).toBe("ورود به حساب کاربری");
    expect(content.pages.login.notices.map((n) => n.id)).toEqual(["n1"]);
    expect(content.sections.map((s) => s.id)).toEqual(["s1", "s2"]);
    expect(content.supportLinks.map((l) => l.id)).toEqual(["l1"]);
    expect(content.image).toBeNull();
  });
  it("keeps forms usable when no content is supplied, and content cannot change roles", () => {
    const empty = normalizeAuthContext({});
    expect(empty.capabilities).toEqual({ otpLogin: true, passwordLogin: true, registration: true, passwordRecovery: true });
    expect(empty.content.pages.register.title).toBeNull();
    expect(JSON.stringify(normalizeAuthContext({ content: { role: "clinicManager" } }))).not.toContain("clinicManager");
  });
  it("offers no way to register as a clinic manager", () => {
    const verified = normalizeRegistrationVerification({
      outcome: "verified",
      registrationContext: "ctx",
      mobile: "09120000000",
      form: { role: "clinicManager" },
    });
    expect(verified).not.toHaveProperty("form.role");
    // A licence can never be made mandatory for registration; an unknown value becomes an error.
    expect(() =>
      normalizeRegistrationVerification({ outcome: "verified", registrationContext: "c", mobile: "0912", form: { licenseField: "required" } }),
    ).toThrow();
    expect(verified.outcome === "verified" && verified.form.licenseField).toBe("optional");
  });
});

describe("preview and production separation", () => {
  it("never enables the sign-in preview outside development", () => {
    expect(createAuthConfig(false, "true", "true").preview).toBe(false);
    expect(createAuthConfig(true, undefined, "true").preview).toBe(true);
    expect(createAuthConfig(true, "false", "true").preview).toBe(false);
  });
  it("uses the Django transport outside preview while the explicit disconnected adapter stays fail-closed", async () => {
    expect(await authApi(false)).toBe(djangoAuthApi);
    const service = createAuthService(async () => unconnectedAuthApi);
    const calls = [
      service.context(),
      service.session(),
      service.requestLoginOtp({ mobile: "09120000000" }),
      service.verifyLoginOtp({ challengeId: "x", code: "12345" }),
      service.passwordLogin({ mobile: "09120000000", password: "x" }),
      service.requestRegistrationOtp({ mobile: "09120000000" }),
      service.completeRegistration({ registrationContext: "x", firstName: "a", lastName: "b", licenseNumber: null, photo: null, acceptedDocuments: [] }),
      service.requestRecoveryOtp({ mobile: "09120000000" }),
      service.resetPassword({ recoveryContext: "x", newPassword: "a", confirmPassword: "a" }),
      service.logout(),
    ];
    for (const call of calls) expect(await kindOf(call)).toBe("unavailable");
  });
  it("sends confirmed session reads to the same-origin versioned Django API without caching", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ state: "unauthenticated", account: null }), {
      status: 200,
      headers: { "content-type": "application/json" },
    }));
    vi.stubGlobal("fetch", fetchMock);
    await djangoAuthApi.getSession();
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("/api/v1/auth/session/");
    expect(init?.credentials).toBe("include");
    expect(init?.cache).toBe("no-store");
    expect(new Headers(init?.headers).get("Accept")).toBe("application/json");
  });
  it("treats an unreadable or unconfirmed answer as a failure, not a sign-in", async () => {
    const odd = createAuthService(async () => ({
      ...unconnectedAuthApi,
      verifyLoginOtp: async () => ({ session: { state: "unauthenticated" } }),
      passwordLogin: async () => ({ ok: true, token: "abc" }),
      logout: async () => ({}),
    }));
    expect(await kindOf(odd.verifyLoginOtp({ challengeId: "c", code: "1" }))).toBe("server");
    expect(await kindOf(odd.passwordLogin({ mobile: "09120000000", password: "x" }))).toBe("server");
    expect(await kindOf(odd.logout())).toBe("server");
  });
  it("keeps codes, passwords and tokens out of browser storage and logs", () => {
    const files = [
      ...readdirSync("src/features/auth").map((f) => join("src/features/auth", f)),
      "src/services/auth-api.ts",
      "src/mocks/auth.ts",
      "src/routes/login.tsx",
      "src/routes/register.tsx",
      "src/routes/forgot-password.tsx",
      "src/routes/reset-password.tsx",
    ];
    for (const file of files)
      expect(readFileSync(file, "utf8"), file).not.toMatch(/localStorage|sessionStorage|document\.cookie|indexedDB|console\./);
  });
});

describe("preview scenarios", () => {
  it("accepts a code of the configured length and rejects other lengths", async () => {
    setAuthPreviewCodeLength(4);
    const challenge = await preview.requestLoginOtp({ mobile: "09120000000" });
    expect(challenge.codeLength).toBe(4);
    expect(await kindOf(preview.verifyLoginOtp({ challengeId: challenge.challengeId, code: "12345" }))).toBe("invalidCode");
    const result = await preview.verifyLoginOtp({ challengeId: challenge.challengeId, code: "1234" });
    expect(result.session.account?.role).toBe("psychologist");
  });
  it("reports incorrect, expired and over-limit codes", async () => {
    const { challengeId } = await preview.requestLoginOtp({ mobile: "09120000000" });
    setAuthScenario("incorrectOtp");
    expect(await kindOf(preview.verifyLoginOtp({ challengeId, code: "12345" }))).toBe("invalidCode");
    setAuthScenario("expiredOtp");
    expect(await kindOf(preview.verifyLoginOtp({ challengeId, code: "12345" }))).toBe("expiredCode");
    setAuthScenario("tooManyAttempts");
    expect(await kindOf(preview.verifyLoginOtp({ challengeId, code: "12345" }))).toBe("tooManyAttempts");
  });
  it("restricts a repeated code request with a wait hint", async () => {
    setAuthScenario("resendRestricted");
    await preview.requestLoginOtp({ mobile: "09120000000" });
    const error = await preview.requestLoginOtp({ mobile: "09120000000" }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AuthApiError);
    expect((error as AuthApiError).kind).toBe("resendRestricted");
    expect((error as AuthApiError).retryAfterSeconds).toBe(120);
  });
  it("only ever registers an individual psychologist account", async () => {
    setAuthPreviewRole("clinicManager");
    const { challengeId } = await preview.requestRegistrationOtp({ mobile: "09120000000" });
    const verified = await preview.verifyRegistrationOtp({ challengeId, code: "12345" });
    if (verified.outcome !== "verified") throw new Error("expected verification");
    const created = await preview.completeRegistration({
      registrationContext: verified.registrationContext,
      firstName: "الف",
      lastName: "ب",
      licenseNumber: null,
      photo: null,
      acceptedDocuments: [],
    });
    expect(created.session?.account?.role).toBe("psychologist");
  });
  it("does not reset a password without a verified recovery, and does not sign in afterwards", async () => {
    expect(await kindOf(preview.resetPassword({ recoveryContext: "from-the-url", newPassword: "a", confirmPassword: "a" }))).toBe("invalidContext");
    const { challengeId } = await preview.requestRecoveryOtp({ mobile: "09120000000" });
    const recovery = await preview.verifyRecoveryOtp({ challengeId, code: "12345" });
    const reset = await preview.resetPassword({ recoveryContext: recovery.recoveryContext, newPassword: "a", confirmPassword: "a" });
    expect(reset.session).toBeNull();
    expect(await kindOf(preview.resetPassword({ recoveryContext: recovery.recoveryContext, newPassword: "a", confirmPassword: "a" }))).toBe("invalidContext");
  });
});

describe("login screen", () => {
  it("switches methods without losing the mobile number", async () => {
    await show(<LoginScreen service={preview} />);
    await screen.findByRole("heading", { name: "ورود به حساب کاربری", level: 1 });
    type(MOBILE, "۰۹۱۲۳۴۵۶۷۸۹");
    click("ورود با رمز عبور");
    expect(screen.getByLabelText(MOBILE)).toHaveValue("09123456789");
    expect(screen.getByLabelText(/^رمز عبور/)).toHaveAttribute("autocomplete", "current-password");
    expect(screen.getByRole("link", { name: "فراموشی رمز عبور" })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "ورود با کد پیامکی" })[0] as HTMLElement);
    expect(screen.getByLabelText(MOBILE)).toHaveValue("09123456789");
    expect(screen.queryByLabelText(/^رمز عبور/)).toBeNull();
    for (const name of ["ثبت‌نام", "قوانین و مقررات", "حریم خصوصی"])
      expect(screen.getByRole("link", { name })).toBeInTheDocument();
    expect(screen.queryByLabelText(/ایمیل/)).toBeNull();
  });
  it("shows the code step only after the request is confirmed, then follows the confirmed role", async () => {
    const storage = vi.spyOn(Storage.prototype, "setItem");
    const { router } = await show(<LoginScreen service={preview} redirect="/clinic/results" />);
    await screen.findByLabelText(MOBILE);
    click("دریافت کد ورود");
    expect(await screen.findByText("شماره موبایل را وارد کنید.")).toBeInTheDocument();
    expect(screen.queryByLabelText(/^کد تأیید/)).toBeNull();
    type(MOBILE, "09123456789");
    click("دریافت کد ورود");
    const code = await screen.findByLabelText(/^کد تأیید/);
    expect(code).toHaveAttribute("maxlength", "5");
    fireEvent.change(code, { target: { value: "۱۲۳۴۵" } });
    click("تأیید و ورود");
    // A psychologist asked to return to the clinic area still lands in their own area.
    await waitFor(() => expect(path(router)).toBe("/dashboard"));
    expect(storage).not.toHaveBeenCalled();
  });
  it("sends a confirmed clinic manager to the clinic area", async () => {
    setAuthPreviewRole("clinicManager");
    const { router } = await show(<LoginScreen service={preview} redirect="/clinic/results" />);
    type(MOBILE, "09123456789");
    click("ورود با رمز عبور");
    type(/^رمز عبور/, "sample-only");
    click("ورود");
    await waitFor(() => expect(path(router)).toBe("/clinic/results"));
  });
  it("keeps a rejected code off the screen and offers a resend after an expired one", async () => {
    await show(<LoginScreen service={preview} />);
    type(MOBILE, "09123456789");
    click("دریافت کد ورود");
    const code = await screen.findByLabelText(/^کد تأیید/);
    setAuthScenario("incorrectOtp");
    fireEvent.change(code, { target: { value: "12345" } });
    click("تأیید و ورود");
    expect(await screen.findByText(authErrorMessage(new AuthApiError("invalidCode")))).toBeInTheDocument();
    expect(code).toHaveValue("");
    setAuthScenario("expiredOtp");
    fireEvent.change(code, { target: { value: "12345" } });
    click("تأیید و ورود");
    expect(await screen.findByText(authErrorMessage(new AuthApiError("expiredCode")))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ارسال مجدد کد" })).toBeInTheDocument();
    click("اصلاح شماره موبایل");
    expect(screen.getByLabelText(MOBILE)).toHaveValue("09123456789");
  });
  it("disables resend while Django restricts it", async () => {
    setAuthScenario("resendRestricted");
    await show(<LoginScreen service={preview} />);
    type(MOBILE, "09123456789");
    click("دریافت کد ورود");
    await screen.findByLabelText(/^کد تأیید/);
    expect(screen.getByRole("button", { name: "ارسال مجدد کد" })).toBeDisabled();
    expect(screen.getByText(/ثانیه دیگر/)).toBeInTheDocument();
  });
  it("answers bad credentials neutrally and clears the password", async () => {
    setAuthScenario("invalidCredentials");
    const { router } = await show(<LoginScreen service={preview} />);
    type(MOBILE, "09123456789");
    click("ورود با رمز عبور");
    type(/^رمز عبور/, "wrong");
    click("ورود");
    const message = await screen.findByRole("alert");
    expect(message).toHaveTextContent("ورود با این اطلاعات ممکن نشد");
    expect(message.textContent).not.toMatch(/وجود ندارد|ثبت نشده|رمز عبور اشتباه/);
    expect(screen.getByLabelText(/^رمز عبور/)).toHaveValue("");
    expect(path(router)).toBe("/");
    for (const [scenario, text] of [
      ["restrictedAccount", "موقتاً محدود"],
      ["tooManyAttempts", "بیش از حد مجاز"],
      ["network", "ارتباط با سرویس برقرار نشد"],
    ] as const) {
      setAuthScenario(scenario);
      type(/^رمز عبور/, "x");
      click("ورود");
      await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(text));
    }
  });
  it("shows a network error when the same-origin Django service is unreachable", async () => {
    await show(<LoginScreen />);
    type(MOBILE, "09123456789");
    click("دریافت کد ورود");
    expect(await screen.findByRole("alert")).toHaveTextContent("ارتباط با سرویس برقرار نشد");
    expect(screen.queryByLabelText(/^کد تأیید/)).toBeNull();
  });
});

describe("registration", () => {
  async function verify() {
    type(MOBILE, "09123456789");
    click("دریافت کد تأیید");
    fireEvent.change(await screen.findByLabelText(/^کد تأیید/), { target: { value: "12345" } });
    click("تأیید شماره موبایل");
  }
  it("requires only name and family name; licence and photo stay optional", async () => {
    setAuthScenario("minimalForm");
    const { router } = await show(<RegistrationScreen service={preview} />);
    await verify();
    await screen.findByLabelText(/^نام خانوادگی/);
    expect(screen.getByLabelText(MOBILE)).toHaveValue("09123456789");
    expect(screen.getByLabelText(MOBILE)).toHaveAttribute("readonly");
    for (const absent of [/ایمیل/, /رمز عبور/, /کد ملی/, /نقش/, /کلینیک/, /شماره نظام/])
      expect(screen.queryByLabelText(absent)).toBeNull();
    click("ادامه");
    expect(await screen.findByText("نام را وارد کنید.")).toBeInTheDocument();
    expect(screen.getByText("نام خانوادگی را وارد کنید.")).toBeInTheDocument();
    type(/^نام \*/, "سارا");
    type(/^نام خانوادگی/, "نمونه");
    click("ادامه");
    click("ثبت‌نام");
    await waitFor(() => expect(path(router)).toBe("/dashboard"));
  });
  it("sends an omitted licence and photo as empty and needs the acknowledgment when required", async () => {
    const complete = vi.spyOn(previewAuthApi, "completeRegistration");
    const client = new QueryClient();
    for (const kind of ["terms", "privacy"] as const)
      client.setQueryData(editorialQueries.legal(kind).queryKey, { title: kind } as never);
    const { router } = await show(<RegistrationScreen service={preview} />, client);
    await verify();
    expect(await screen.findByLabelText(/^شماره نظام روان‌شناسی/)).not.toHaveAttribute("aria-required");
    expect(screen.getByLabelText(/^تصویر پروفایل/)).toHaveAttribute("accept", "image/png,image/jpeg");
    type(/^نام \*/, "سارا");
    type(/^نام خانوادگی/, "نمونه");
    click("ادامه");
    click("ثبت‌نام");
    expect(await screen.findByText("برای ادامه، پذیرش اسناد لازم است.")).toBeInTheDocument();
    expect(complete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox"));
    click("ثبت‌نام");
    await waitFor(() => expect(path(router)).toBe("/dashboard"));
    expect(complete.mock.calls[0]?.[0]).toMatchObject({
      licenseNumber: null,
      photo: null,
      acceptedDocuments: [
        { kind: "terms", version: "نمونه ۱" },
        { kind: "privacy", version: "نمونه ۱" },
      ],
    });
  });
  it("rejects an invalid profile image before sending anything", async () => {
    await show(<RegistrationScreen service={preview} />);
    await verify();
    const input = await screen.findByLabelText(/^تصویر پروفایل/);
    fireEvent.change(input, { target: { files: [new File(["x"], "notes.pdf", { type: "application/pdf" })] } });
    expect(await screen.findByText("قالب این فایل برای تصویر پروفایل پذیرفته نمی‌شود.")).toBeInTheDocument();
  });
  it("blocks registration when a required legal document cannot be shown", async () => {
    const onAvailability = vi.fn();
    await show(
      <LegalAcknowledgment
        legal={{ required: true, label: null, documents: [{ kind: "terms", label: "قوانین", version: null }] }}
        checked={false}
        onChange={() => {}}
        onAvailability={onAvailability}
      />,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("در دسترس نیست");
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(onAvailability).not.toHaveBeenCalledWith(true);
  });
  it("creates no second account for an existing number and leads to sign-in", async () => {
    setAuthScenario("existingAccount");
    const complete = vi.spyOn(previewAuthApi, "completeRegistration");
    await show(<RegistrationScreen service={preview} />);
    await verify();
    expect(await screen.findByText("ادامه ثبت‌نام با این شماره ممکن نیست")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "ورود به حساب" })[0]).toHaveAttribute("href", "/login");
    expect(complete).not.toHaveBeenCalled();
  });
  it("shows no success when the registration request fails", async () => {
    setAuthScenario("minimalForm");
    const { router } = await show(<RegistrationScreen service={preview} />);
    await verify();
    await screen.findByLabelText(/^نام خانوادگی/);
    type(/^نام \*/, "سارا");
    type(/^نام خانوادگی/, "نمونه");
    click("ادامه");
    setAuthScenario("network");
    click("ثبت‌نام");
    expect(await screen.findByRole("alert")).toHaveTextContent("ارتباط با سرویس برقرار نشد");
    expect(screen.queryByText("حساب کاربری شما ایجاد شد")).toBeNull();
    expect(path(router)).toBe("/");
  });
  it("returns to the details step with Django's field errors", async () => {
    const client = new QueryClient();
    for (const kind of ["terms", "privacy"] as const)
      client.setQueryData(editorialQueries.legal(kind).queryKey, { title: kind } as never);
    const { router } = await show(<RegistrationScreen service={preview} />, client);
    await verify();
    await screen.findByLabelText(/^نام خانوادگی/);
    type(/^نام \*/, "سارا");
    type(/^نام خانوادگی/, "نمونه");
    click("ادامه");
    fireEvent.click(screen.getByRole("checkbox"));
    setAuthScenario("validation");
    click("ثبت‌نام");
    expect(await screen.findByText(/این شماره نظام روان‌شناسی پذیرفته نشد/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^نام خانوادگی/)).toHaveValue("نمونه");
    expect(path(router)).toBe("/");
  });
});

describe("password recovery and reset", () => {
  it("uses the same neutral wording whatever the number is", async () => {
    await show(<PasswordRecoveryScreen service={preview} />);
    type(MOBILE, "09123456789");
    click("دریافت کد تأیید");
    expect(await screen.findByText(/اگر این شماره در روانچک ثبت شده باشد/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/ایمیل/)).toBeNull();
  });
  it("is not reachable by address alone", async () => {
    await show(<PasswordResetScreen service={preview} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("بدون تأیید شماره موبایل در دسترس نیست");
    expect(screen.queryByLabelText(/^رمز عبور جدید/)).toBeNull();
  });
  it("checks the confirmation, shows Django's requirements and never signs in by itself", async () => {
    const { challengeId } = await preview.requestRecoveryOtp({ mobile: "09120000000" });
    flowMemory.setRecovery(await preview.verifyRecoveryOtp({ challengeId, code: "12345" }));
    const { router } = await show(<PasswordResetScreen service={preview} />);
    expect(await screen.findByRole("list", { name: "شرایط رمز عبور" })).toBeInTheDocument();
    type(/^رمز عبور جدید/, "first-sample");
    type(/^تکرار رمز عبور جدید/, "other-sample");
    click("ثبت رمز عبور جدید");
    expect(await screen.findByText("تکرار رمز عبور با رمز عبور جدید یکسان نیست.")).toBeInTheDocument();
    type(/^تکرار رمز عبور جدید/, "first-sample");
    click("ثبت رمز عبور جدید");
    expect(await screen.findByText("رمز عبور جدید ثبت شد")).toBeInTheDocument();
    expect(path(router)).toBe("/");
    expect(flowMemory.recovery()).toBeNull();
  });
  it("stops with a restart option when the recovery has expired", async () => {
    const { challengeId } = await preview.requestRecoveryOtp({ mobile: "09120000000" });
    flowMemory.setRecovery(await preview.verifyRecoveryOtp({ challengeId, code: "12345" }));
    setAuthScenario("expiredContext");
    await show(<PasswordResetScreen service={preview} />);
    type(/^رمز عبور جدید/, "sample-only");
    type(/^تکرار رمز عبور جدید/, "sample-only");
    click("ثبت رمز عبور جدید");
    expect(await screen.findByText("مهلت بازیابی به پایان رسیده است")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "شروع دوباره بازیابی رمز عبور" })).toHaveAttribute("href", "/forgot-password");
  });
  it("applies the same confirmation rule as the account security settings", () => {
    expect(validateNewPassword("a", "b")).toHaveProperty("confirmPassword");
    expect(validatePasswordForm({ currentPassword: "", newPassword: "a", confirmPassword: "b" }, false)).toEqual(
      validateNewPassword("a", "b"),
    );
    expect(validateNewPassword("a", "a")).toEqual({});
  });
});

describe("session presentation and logout", () => {
  const seeded = () => {
    const client = new QueryClient();
    client.setQueryData(["clinic", "overview"], { secret: true });
    client.setQueryData(["workspace", "patients"], [{ id: "p" }]);
    return client;
  };
  const blocked = (promise: Promise<unknown>) => promise.then(() => null, (e: unknown) => e);
  it("lets a confirmed psychologist in and keeps their data", async () => {
    const client = seeded();
    await expect(requireAccess(client, "psychologist", "/dashboard", preview)).resolves.toBeUndefined();
    expect(client.getQueryData(["workspace", "patients"])).toBeDefined();
  });
  it("sends an unauthenticated visitor to sign-in with a safe return path", async () => {
    await preview.logout();
    const error = await blocked(requireAccess(seeded(), "psychologist", "/dashboard/patients", preview));
    expect(isRedirect(error)).toBe(true);
    expect((error as { options: { to: string; search: unknown } }).options).toMatchObject({
      to: "/login",
      search: { redirect: "/dashboard/patients" },
    });
  });
  it("shows expiry, denial and restriction, and drops cached private data", async () => {
    for (const [scenario, block] of [
      ["expired", "expired"],
      ["unauthorized", "denied"],
      ["restricted", "restricted"],
    ] as const) {
      setSessionScenario(scenario);
      const client = seeded();
      const error = await blocked(requireAccess(client, "clinicManager", "/clinic", preview));
      expect(error).toBeInstanceOf(AccessBlockedError);
      expect((error as AccessBlockedError).block).toBe(block);
      expect(client.getQueryData(["clinic", "overview"])).toBeUndefined();
      expect(client.getQueryData(["workspace", "patients"])).toBeUndefined();
    }
  });
  it("denies the other role's area and points to the account's own area", async () => {
    setAuthPreviewRole("clinicManager");
    const { challengeId } = await preview.requestLoginOtp({ mobile: "09120000000" });
    await preview.verifyLoginOtp({ challengeId, code: "12345" });
    const error = (await blocked(requireAccess(seeded(), "psychologist", "/dashboard", preview))) as AccessBlockedError;
    expect(error.block).toBe("denied");
    expect(error.home).toBe("/clinic");
  });
  it("does not mistake an outage for an expired session", async () => {
    setSessionScenario("failure");
    const client = seeded();
    const error = (await blocked(requireAccess(client, "psychologist", "/dashboard", preview))) as AccessBlockedError;
    expect(error.block).toBe("failure");
    await show(<AccessState error={error} />);
    expect(await screen.findByText(/این به معنای پایان نشست شما نیست/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "ورود دوباره" })).toBeNull();
  });
  it("keeps private routes blocked when Django session checks fail", async () => {
    const error = (await blocked(requireAccess(new QueryClient(), "psychologist", "/dashboard", authService))) as AccessBlockedError;
    expect(error.block).toBe("failure");
  });
  it("offers sign-in again after expiry", async () => {
    await show(<AccessState error={new AccessBlockedError("expired", null, "/dashboard/results")} />);
    expect(await screen.findByRole("heading", { name: "نشست شما به پایان رسیده است" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "ورود دوباره" }).getAttribute("href")).toContain("/login?redirect=");
  });
  it("clears every private cache only after a confirmed logout", async () => {
    const client = seeded();
    const { router } = await show(<LogoutDialog open onOpenChange={() => {}} service={preview} />, client);
    fireEvent.click(await screen.findByRole("button", { name: "خروج از حساب" }));
    await waitFor(() => expect(path(router)).toBe("/login"));
    expect(client.getQueryData(["clinic", "overview"])).toBeUndefined();
    expect(client.getQueryData(["workspace", "patients"])).toBeUndefined();
    expect(client.getQueryData(authQueries.session().queryKey)).toEqual({ state: "unauthenticated", account: null });
  });
  it("does not claim logout when the request fails", async () => {
    setAuthScenario("network");
    const client = seeded();
    const { router } = await show(<LogoutDialog open onOpenChange={() => {}} service={preview} />, client);
    fireEvent.click(await screen.findByRole("button", { name: "خروج از حساب" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("خروج از حساب تأیید نشد");
    expect(path(router)).toBe("/");
    expect(client.getQueryData(["clinic", "overview"])).toBeDefined();
  });
});
