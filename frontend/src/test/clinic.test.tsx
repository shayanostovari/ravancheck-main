import { afterEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { readdirSync, readFileSync } from "node:fs";
import { createClinicConfig } from "@/config/clinic";
import { normalizeClinicOverview, type ClinicOverview } from "@/features/clinic/adapter";
import { ClinicContext } from "@/features/clinic/context";
import { clinicNavigation, clinicResultsHost, clinicScope } from "@/features/clinic/layout";
import { ClinicIdentityCard, ClinicOverviewStats } from "@/features/clinic/overview";
import {
  assignmentSearch,
  patientSearch,
  psychologistSearch,
  resultSearch,
} from "@/features/clinic/search";
import { ClinicSubscriptionCard } from "@/features/clinic/subscription";
import { ClinicGate } from "@/features/clinic/ui";
import { normalizeReport } from "@/features/results/adapter";
import { psychologistResultsHost } from "@/features/results/host";
import { validateProfile } from "@/features/settings/profile";
import { roleAllowsShell } from "@/features/shell/role";
import { psychologistScope } from "@/features/shell/scope";
import { previewClinicApi, setClinicPreviewScenario } from "@/mocks/clinic";
import { previewClinicAccountApi, previewClinicSupportApi } from "@/mocks/clinic-account";
import { previewWorkspaceApi } from "@/mocks/workspace";
import { clinicAccountApi, clinicApi, clinicSupportApi } from "@/services/clinic-api";
import { djangoAccountApi } from "@/services/account-api";
import type { ClinicPreviewScenario } from "@/types/clinic";

const load = async (scenario: ClinicPreviewScenario = "populated") => {
  setClinicPreviewScenario(scenario);
  return normalizeClinicOverview(await previewClinicApi.getOverview());
};
type MutableClinicOverview = {
  clinic: Record<string, unknown>;
  content: { announcements: unknown[]; sections: unknown[]; welcomeText?: unknown };
  statistics: { additional: unknown[] };
  charts?: unknown;
  activity?: unknown;
};
const raw = async () =>
  structuredClone(await previewClinicApi.getOverview()) as MutableClinicOverview;
const members = () => previewClinicApi.listPsychologists(psychologistSearch({}));
const inContext = (
  overview: ClinicOverview,
  scenario: ClinicPreviewScenario,
  ui: React.ReactNode,
) =>
  render(
    <ClinicContext.Provider
      value={{ overview, scenario, resetPreview: () => {}, notify: () => {} }}
    >
      {ui}
    </ClinicContext.Provider>,
  );
afterEach(() => setClinicPreviewScenario("populated"));

describe("Clinic preview and production separation", () => {
  it("connects the manager's own account to Django and keeps clinic data/support isolated", async () => {
    await expect((await clinicApi(false)).getOverview()).rejects.toThrow();
    await expect((await clinicApi(false)).listPatients(patientSearch({}))).rejects.toThrow();
    expect(await clinicAccountApi(false)).toBe(djangoAccountApi);
    await expect((await clinicSupportApi(false)).getTicket("ct-preview-1")).rejects.toThrow();
  });
  it("requires development mode and its own explicit flag", () => {
    expect(createClinicConfig(false, "true").preview).toBe(false);
    expect(createClinicConfig(true, undefined).preview).toBe(false);
    expect(createClinicConfig(true, "true").preview).toBe(true);
  });
  it("exposes no mutation method on the clinic data interface", () => {
    expect(Object.keys(previewClinicApi).every((k) => /^(get|list|download)/.test(k))).toBe(true);
  });
});

describe("Role-aware presentation", () => {
  it("renders a shell only for the backend-supplied matching role", () => {
    expect(roleAllowsShell("clinicManager", "clinicManager")).toBe(true);
    expect(roleAllowsShell("clinicManager", "psychologist")).toBe(false);
    expect(roleAllowsShell("clinicManager", undefined)).toBe(false);
    expect(roleAllowsShell("psychologist", "clinicManager")).toBe(false);
    expect(roleAllowsShell("psychologist", undefined)).toBe(true);
  });
  it("keeps role scopes, caches and destinations separate", () => {
    expect(clinicScope.paths.settingsBranding).toBeNull();
    expect(psychologistScope.paths.settingsBranding).not.toBeNull();
    expect(clinicScope.account.queries.root).toEqual(["clinic", "account"]);
    expect(clinicScope.support.queries.root).toEqual(["clinic", "support"]);
    expect(clinicResultsHost.key[0]).toBe("clinic");
    expect(psychologistResultsHost.key).toEqual(["results"]);
    expect(clinicResultsHost.links.renew).toBeNull();
    expect(
      Object.values(clinicScope.paths).every((p) => p === null || p.startsWith("/clinic/")),
    ).toBe(true);
  });
  it("does not ask a manager for a licence unless Django requires it", async () => {
    expect((await previewClinicAccountApi.getProfile()).licenseField).toBe("hidden");
    expect(validateProfile({ firstName: "م", lastName: "ص" })).toEqual({});
    expect(
      validateProfile({ firstName: "م", lastName: "ص", licenseNumber: "" }, true),
    ).toHaveProperty("licenseNumber");
    await expect(previewClinicAccountApi.getBranding()).rejects.toThrow();
  });
  it("shows the manager only the manager's own tickets", async () => {
    const list = await previewClinicSupportApi.listTickets({
      search: "",
      status: "all",
      category: "",
      from: "",
      to: "",
      sort: "recent",
      page: 1,
    });
    expect(list.items.length).toBeGreaterThan(0);
    expect(list.items.every((t) => t.reference.startsWith("RC-CLINIC-"))).toBe(true);
    await expect(previewClinicSupportApi.getTicket("t-preview-1")).rejects.toThrow();
  });
  it("hides navigation whose capability the backend did not grant", async () => {
    const o = await load();
    const all = clinicNavigation(o.capabilities).flatMap((g) => g.items.map((i) => i.to));
    expect(all).toContain("/clinic/patients");
    const limited = clinicNavigation({
      ...o.capabilities,
      canViewPatients: false,
      canViewSubscription: false,
      canAccessSupport: false,
    });
    const paths = limited.flatMap((g) => g.items.map((i) => i.to));
    expect(paths).not.toContain("/clinic/patients");
    expect(paths).not.toContain("/clinic/subscription");
    expect(paths).toContain("/clinic/settings");
    expect(limited.map((g) => g.label)).not.toContain("اشتراک");
  });
});

describe("Clinic overview", () => {
  it("follows the supplied member collection instead of a fixed count", async () => {
    for (const [scenario, count] of [
      ["populated", 4],
      ["fewerMembers", 2],
      ["moreMembers", 7],
      ["noPsychologists", 0],
    ] as const) {
      const o = await load(scenario);
      expect(o.statistics.psychologists).toBe(count);
      expect((await members()).total).toBe(count);
    }
    expect((await load("moreMembers")).subscription.includedSeats).toBe(8);
  });
  it("renders identity with a long name and a missing logo", async () => {
    const o = await load("longNameNoLogo");
    expect(o.clinic.logo).toBeNull();
    render(<ClinicIdentityCard overview={o} />);
    expect(screen.getByRole("heading", { name: o.clinic.name })).toBeInTheDocument();
    expect(screen.getByLabelText("لوگوی کلینیک ثبت نشده است")).toBeInTheDocument();
    expect(screen.queryByRole("img")).toBeNull();
  });
  it("drops unsafe media and never treats missing statistics as zero", async () => {
    const r = await raw();
    r.clinic["logo"] = { url: "javascript:alert(1)", alt: "x" };
    expect(normalizeClinicOverview(r).clinic.logo).toBeNull();
    const o = await load("missingStatistics");
    expect(o.statistics.patients).toBeNull();
    render(<ClinicOverviewStats overview={o} />);
    expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(3);
    expect(screen.queryByText("۰")).toBeNull();
  });
  it("applies backend ordering and visibility to editable content", async () => {
    const r = await raw();
    r.content.announcements.push({ id: "first", text: "نخست", order: -5 });
    r.content.sections.push({ id: "s0", title: "اول", order: 0 }, { id: "bad" });
    r.statistics.additional.push({ id: "m0", label: "شاخص تازه", value: null, order: 0 });
    const o = normalizeClinicOverview(r);
    expect(o.content.announcements.map((a) => a.id)).toEqual(["first", "an1"]);
    expect(o.content.sections.map((s) => s.id)).toEqual(["s0", "sec1"]);
    expect(o.statistics.additional.map((m) => m.id)).toEqual(["m0", "pending"]);
  });
  it("tolerates missing optional content and rejects a malformed overview", async () => {
    const r = await raw();
    Reflect.deleteProperty(r, "content");
    delete r.charts;
    r.activity = [{ nonsense: true }];
    const o = normalizeClinicOverview(r);
    expect(o.content.welcomeText).toBeNull();
    expect(o.content.sections).toEqual([]);
    expect(o.charts.activity).toEqual([]);
    expect(o.activity).toEqual([]);
    expect(() => normalizeClinicOverview({})).toThrow();
  });
  it("shows loading and denied states from the gate", async () => {
    const o = await load();
    const loading = inContext(o, "loading", <ClinicGate label="داشبورد کلینیک">محتوا</ClinicGate>);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.queryByText("محتوا")).toBeNull();
    loading.unmount();
    inContext(o, "denied", <ClinicGate label="داشبورد کلینیک">محتوا</ClinicGate>);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText("محتوا")).toBeNull();
  });
  it("blocks a route whose explicit capability is missing", async () => {
    const o = await load("restrictedReports");
    inContext(
      o,
      "restrictedReports",
      <ClinicGate label="مقایسه نتایج" requires="canCompareResults">
        محتوا
      </ClinicGate>,
    );
    expect(screen.queryByText("محتوا")).toBeNull();
    expect(screen.getByText("دسترسی به مقایسه نتایج فعال نیست")).toBeInTheDocument();
  });
  it("blocks direct report URLs when Django does not grant clinic report access", async () => {
    const o = await load("restrictedReports");
    expect(o.capabilities.canViewReports).toBe(false);
    inContext(
      o,
      "restrictedReports",
      <ClinicGate label="گزارش تحلیل" requires="canViewReports">
        گزارش خصوصی
      </ClinicGate>,
    );
    expect(screen.queryByText("گزارش خصوصی")).toBeNull();
    expect(screen.getByText("دسترسی به گزارش تحلیل فعال نیست")).toBeInTheDocument();
  });
});

describe("Clinic directories", () => {
  it("filters psychologists by name and membership status", async () => {
    setClinicPreviewScenario("moreMembers");
    expect(
      (await previewClinicApi.listPsychologists(psychologistSearch({ search: "کاوه" }))).items.map(
        (m) => m.id,
      ),
    ).toEqual(["ps2"]);
    const inactive = await previewClinicApi.listPsychologists(
      psychologistSearch({ status: "inactive" }),
    );
    expect(inactive.items.map((m) => m.id)).toEqual(["ps7"]);
    expect(inactive.statuses).toContain("inactive");
    setClinicPreviewScenario("populated");
    expect((await members()).statuses).toEqual([]);
  });
  it("filters patients by psychologist and never merges same-name records", async () => {
    const own = await previewClinicApi.listPatients(patientSearch({ psychologist: "ps2" }));
    expect(own.items.length).toBeGreaterThan(0);
    expect(own.items.every((p) => p.psychologist.id === "ps2")).toBe(true);
    const same = await previewClinicApi.listPatients(patientSearch({ search: "سارا مرادی" }));
    expect(same.items.map((p) => p.id).sort()).toEqual(["cp1", "cp4"]);
    expect(new Set(same.items.map((p) => p.psychologist.id)).size).toBe(2);
    expect(same.items.every((p) => p.mobile === null)).toBe(true);
  });
  it("lists clinic assignments without any access link, token or copy capability", async () => {
    const list = await previewClinicApi.listAssignments(assignmentSearch({ psychologist: "ps1" }));
    expect(list.items.length).toBeGreaterThan(0);
    expect(list.items.every((a) => a.psychologist.id === "ps1")).toBe(true);
    const text = JSON.stringify(await previewClinicApi.listAssignments(assignmentSearch({})));
    expect(text).not.toMatch(/url|token|canCopy|http/i);
    expect(
      (await previewClinicApi.listAssignments(assignmentSearch({ status: "pending" }))).items.every(
        (a) => a.resultId === null,
      ),
    ).toBe(true);
  });
  it("scopes results to the selected psychologist and reports empty clinics", async () => {
    const r = await previewClinicApi.listResults(resultSearch({ psychologist: "ps3" }));
    expect(r.items.every((x) => x.psychologist.id === "ps3")).toBe(true);
    setClinicPreviewScenario("noResults");
    expect((await previewClinicApi.listResults(resultSearch({}))).total).toBe(0);
    setClinicPreviewScenario("noPatients");
    expect((await previewClinicApi.listPatients(patientSearch({}))).total).toBe(0);
    expect((await previewClinicApi.listAssignments(assignmentSearch({}))).summary.total).toBe(0);
  });
  it("hides records outside the scenario's clinic scope", async () => {
    setClinicPreviewScenario("fewerMembers");
    await expect(previewClinicApi.getPatient("cp9")).rejects.toThrow();
    await expect(previewClinicApi.getPsychologist("ps4")).rejects.toThrow();
    await expect(previewClinicApi.getReport("ca15")).rejects.toThrow();
  });
});

describe("Clinic reports and optional permissions", () => {
  it("feeds the shared report renderer and names the responsible psychologist", async () => {
    const model = normalizeReport(await previewClinicApi.getReport("ca5"));
    expect(model.psychologist?.name).toBe("نازنین احمدی");
    expect(model.groups.length).toBeGreaterThan(0);
    expect(model.restriction).toBeNull();
  });
  it("restricts reports, answers, documents and comparison together when not permitted", async () => {
    setClinicPreviewScenario("restrictedReports");
    const env = await previewClinicApi.getReport("ca5");
    expect(env.analysis).toBeNull();
    expect(env.restriction?.kind).toBe("permission");
    expect(env.capabilities).toMatchObject({
      canViewReport: false,
      canViewAnswers: false,
      canDownloadPdf: false,
    });
    await expect(previewClinicApi.listAnswers("ca5", { search: "", page: 1 })).rejects.toThrow();
    await expect(previewClinicApi.listDocuments("cp1")).rejects.toThrow();
    const cmp = await previewClinicApi.getComparison("cp1");
    expect(cmp.canCompare).toBe(false);
    expect(cmp.instruments).toEqual([]);
    expect((await previewClinicApi.getPatient("cp1")).capabilities).toEqual({
      canViewDocuments: false,
      canCompareResults: false,
    });
  });
  it("offers PDF only with the explicit capability and never fakes a file", async () => {
    expect(
      (await previewClinicApi.listResults(resultSearch({}))).items.some(
        (r) => r.capabilities.canDownloadPdf,
      ),
    ).toBe(true);
    await expect(previewClinicApi.downloadPdf("ca5")).rejects.toThrow();
    setClinicPreviewScenario("pdfUnavailable");
    expect(
      (await previewClinicApi.listResults(resultSearch({}))).items.some(
        (r) => r.capabilities.canDownloadPdf,
      ),
    ).toBe(false);
    expect((await previewClinicApi.getReport("ca5")).capabilities.canDownloadPdf).toBe(false);
  });
  it("compares only one patient record's own compatible results", async () => {
    const cmp = await previewClinicApi.getComparison("cp1");
    const dass = cmp.instruments.find((i) => i.assessmentId === "dass-21");
    expect(dass?.results.map((r) => r.resultId)).toEqual(["ca1", "ca2", "ca3", "ca4"]);
    expect(dass?.results[0]?.compatible).toBe(false);
    expect(
      (await previewClinicApi.getComparison("cp4")).instruments.every((i) => !i.comparable),
    ).toBe(true);
  });
  it("shows seat numbers read-only without any billing control", async () => {
    const o = await load();
    expect(o.capabilities.canManageClinicLogo).toBe(false);
    render(<ClinicSubscriptionCard overview={o} />);
    expect(screen.getAllByText("۴ حساب")).toHaveLength(2);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("Read-only boundary", () => {
  const dir = "src/features/clinic";
  const source = readdirSync(dir)
    .map((f) => readFileSync(`${dir}/${f}`, "utf8"))
    .join("\n");
  it("clinic screens import no patient or assignment mutation code", () => {
    for (const forbidden of [
      "patient-form",
      "PatientFormDialog",
      "CopyAssignmentLink",
      "workspaceApi",
      "createAssignment",
      "createPatient",
      "updatePatient",
      "uploadDocument",
      "useMutation",
      "clipboard",
    ])
      expect(source).not.toContain(forbidden);
  });
  it("clinic screens contain no mutation or membership-administration labels", () => {
    for (const label of [
      "ثبت مراجع جدید",
      "اصلاح اطلاعات",
      "ایجاد آزمون جدید",
      "کپی لینک",
      "دعوت",
      "حذف روان‌شناس",
      "افزودن روان‌شناس",
    ])
      expect(source).not.toContain(label);
  });
  it("psychologist workspace keeps its patient-management actions", () => {
    for (const method of [
      "createPatient",
      "updatePatient",
      "createAssignment",
      "uploadDocument",
    ] as const)
      expect(typeof previewWorkspaceApi[method]).toBe("function");
    const patients = readFileSync("src/features/workspace/patients.tsx", "utf8");
    for (const label of [
      "ثبت مراجع جدید",
      "اصلاح اطلاعات",
      "ایجاد آزمون جدید",
      "PatientFormDialog",
    ])
      expect(patients).toContain(label);
    expect(readFileSync("src/features/workspace/ui.tsx", "utf8")).toContain("CopyAssignmentLink");
  });
});
