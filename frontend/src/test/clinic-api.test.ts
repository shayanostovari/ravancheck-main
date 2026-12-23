import { afterEach, describe, expect, it, vi } from "vitest";
import { clinicApi } from "@/services/clinic-api";

afterEach(() => vi.unstubAllGlobals());

describe("Django clinic adapter", () => {
  it("uses scoped Django endpoints outside preview and validates redacted clinic records", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          items: [
            {
              id: "patient-1",
              firstName: "مراجع",
              lastName: "نمونه",
              initials: "من",
              code: "",
              psychologist: { id: "psychologist-1", name: "روان‌شناس نمونه" },
              registeredAt: "2026-12-09T10:00:00Z",
              assessmentCount: 0,
              completedCount: 0,
              lastActivityAt: null,
              mobile: null,
              details: [],
              capabilities: { canViewDocuments: false, canCompareResults: false },
            },
          ],
          total: 1,
          page: 1,
          pageSize: 20,
          filters: { psychologists: [{ id: "psychologist-1", name: "روان‌شناس نمونه" }] },
        }),
        { headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const api = await clinicApi(false);
    const result = await api.listPatients({
      search: "",
      psychologist: "",
      from: "",
      to: "",
      sort: "recent",
      page: 1,
    });

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/v1/clinic/patients/?search=&psychologist=&from=&to=&sort=recent&page=1",
    );
    expect(result.items[0]?.mobile).toBeNull();
    expect(result.items[0]?.details).toEqual([]);
    expect(result.items[0]?.capabilities.canViewDocuments).toBe(false);
  });
});
