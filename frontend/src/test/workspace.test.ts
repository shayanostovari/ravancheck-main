import { afterEach, describe, expect, it, vi } from "vitest";
import { workspaceApi } from "@/services/workspace-api";
import { previewWorkspaceApi } from "@/mocks/workspace";
import { validatePatientInput } from "@/features/workspace/patient-form";
import { previewOverview } from "@/features/dashboard/preview-state";
import { dashboardPreview } from "@/mocks/dashboard";
import { djangoWorkspaceApi } from "@/services/workspace-api";

afterEach(() => vi.unstubAllGlobals());

const base = {
  search: "",
  status: "all",
  assessment: "",
  from: "",
  to: "",
  sort: "recent",
  page: 1,
} as const;
describe("Phase 2 boundaries", () => {
  it("maps only published Django catalog data and applies workspace filters", async () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => new Response(JSON.stringify({
      categories: [{ id: "cat-1", name: "عمومی" }],
      assessments: [
        { id: "a-1", code: "sample", title: "نمونه", englishTitle: null, categoryId: "cat-1", categoryName: "عمومی", description: "توضیح کوتاه", details: "توضیح کامل", questionCount: 12, durationMinutes: 20, targetPopulation: "مراجع بزرگسال", available: false, featured: true, image: { url: "/media/public/assessment-covers/sample.png", alt: "جلد نمونه" }, instructions: "راهنمای ثبت‌شده", application: null, references: [], limitations: [] },
        { id: "a-2", code: "hidden-from-query", title: "متفاوت", englishTitle: null, categoryId: "other", categoryName: "دیگر", description: "", details: "", questionCount: null, durationMinutes: null, targetPopulation: null, available: false, featured: false, image: { url: "javascript:alert(1)", alt: "ناامن" }, instructions: null, application: null, references: [], limitations: [] },
      ],
    }), { headers: { "content-type": "application/json" } })));
    expect(await djangoWorkspaceApi.listCategories()).toEqual([{ id: "cat-1", name: "عمومی" }]);
    const page = await djangoWorkspaceApi.listAssessments({ search: "نمونه", category: "cat-1", sort: "title", page: 1 });
    expect(page.total).toBe(1);
    expect(page.items[0]).toMatchObject({ id: "a-1", availability: "unavailable", imageUrl: "/media/public/assessment-covers/sample.png", featured: true });
    await expect(djangoWorkspaceApi.getAssessment("a-1")).resolves.toMatchObject({ imageUrl: "/media/public/assessment-covers/sample.png", details: "توضیح کامل", durationMinutes: 20, targetPopulation: "مراجع بزرگسال", featured: true, instructions: "راهنمای ثبت‌شده", references: [] });
    await expect(djangoWorkspaceApi.getAssessment("a-2")).resolves.toMatchObject({ imageUrl: null });
    await expect(djangoWorkspaceApi.getAssessment("missing")).rejects.toMatchObject({ kind: "notFound" });
  });
  it("production never loads preview fixtures", async () => {
    const api = await workspaceApi(false);
    await expect(api.listPatients({ search: "", sort: "recent", page: 1 })).rejects.toMatchObject({
      kind: "unavailable",
    });
  });
  it("requires first name, last name and mobile", () => {
    const errors = validatePatientInput({
      firstName: "",
      lastName: " ",
      mobile: "",
      demographics: {},
    });
    expect(Object.keys(errors).sort()).toEqual(["firstName", "lastName", "mobile"]);
    expect(
      validatePatientInput({
        firstName: "الف",
        lastName: "ب",
        mobile: "۰۹۱۲۳۴۵۶۷۸۹",
        demographics: {},
      }),
    ).toEqual({});
  });
  it("expired subscription preview blocks creation, registration, editing and uploads", () => {
    const c = previewOverview(dashboardPreview, "expired").capabilities;
    expect([c.canAssign, c.canRegisterPatient, c.canEditPatient, c.canUploadDocuments]).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
  it("completed and expired assignments never expose reusable links", async () => {
    const all = await previewWorkspaceApi.listAssignments(base);
    const inactive = all.items.filter((a) => a.status !== "pending");
    expect(inactive.length).toBeGreaterThan(0);
    expect(inactive.every((a) => a.url === null && !a.capabilities.canCopy)).toBe(true);
  });
  it("preview links are example links valid for 24 hours", async () => {
    const a = await previewWorkspaceApi.createAssignment({
      assessmentId: "dass-21",
      patientId: "p2",
    });
    expect(new URL(a.url ?? "").hostname).toBe("example.invalid");
    expect(new Date(a.expiresAt).getTime() - new Date(a.assignedAt).getTime()).toBe(86_400_000);
  });
  it("reports duplicate mobile numbers", async () => {
    await expect(
      previewWorkspaceApi.createPatient({
        firstName: "ت",
        lastName: "س",
        mobile: "09120001048",
        demographics: {},
      }),
    ).rejects.toMatchObject({ kind: "duplicate" });
  });
});
