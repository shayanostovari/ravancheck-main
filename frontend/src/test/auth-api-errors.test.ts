import { afterEach, describe, expect, it, vi } from "vitest";
import { djangoAuthApi } from "@/services/auth-api";
import { AuthApiError } from "@/types/auth";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function stubDjangoError(payload: unknown) {
  const fetchMock = vi.fn<typeof fetch>(async (_input, init) =>
    init?.method === "POST"
      ? new Response(JSON.stringify(payload), {
          status: 400,
          headers: { "content-type": "application/json" },
        })
      : new Response("{}", { status: 200, headers: { "content-type": "application/json" } }),
  );
  vi.stubGlobal("fetch", fetchMock);
}

describe("Django auth error response validation", () => {
  it("fails closed on malformed field errors and retry hints", async () => {
    stubDjangoError({
      error: { kind: "validation", fieldErrors: { mobile: 42 }, retryAfterSeconds: -2 },
    });

    const error = await djangoAuthApi
      .requestLoginOtp({ mobile: "09123456789" })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AuthApiError);
    expect(error).toMatchObject({ kind: "server", fieldErrors: {}, retryAfterSeconds: null });
  });

  it("preserves a validated error kind, field message and retry hint", async () => {
    stubDjangoError({
      error: {
        kind: "validation",
        fieldErrors: { mobile: "شماره معتبر نیست." },
        retryAfterSeconds: 30,
      },
    });

    const error = await djangoAuthApi
      .requestLoginOtp({ mobile: "09123456789" })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AuthApiError);
    expect(error).toMatchObject({
      kind: "validation",
      fieldErrors: { mobile: "شماره معتبر نیست." },
      retryAfterSeconds: 30,
    });
  });
});
