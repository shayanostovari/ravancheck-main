export interface DjangoErrorBody {
  error?: {
    kind?: unknown;
    fieldErrors?: unknown;
    retryAfterSeconds?: unknown;
  };
}

export class DjangoHttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: unknown,
  ) {
    super(`Django request failed (${status})`);
    this.name = "DjangoHttpError";
  }
}

const REQUEST_TIMEOUT_MS = 15_000;

export function createRequestSignal(
  signal?: AbortSignal | null,
  timeoutMs: number = REQUEST_TIMEOUT_MS,
): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

/** Internal SSR-to-Django calls bypass Nginx, so mark the external HTTPS scheme explicitly. */
function internalSsrOrigin(): string {
  const configured = import.meta.env["VITE_API_BASE_URL"];
  if (typeof configured === "string" && configured) return "";
  if (typeof window === "undefined" && typeof process !== "undefined") {
    return process.env["DJANGO_ORIGIN"]?.replace(/\/$/, "") ?? "";
  }
  return "";
}

function urlFor(path: string): string {
  const configured = import.meta.env["VITE_API_BASE_URL"];
  let base = typeof configured === "string" && configured ? configured.replace(/\/$/, "") : "";
  if (!base) base = internalSsrOrigin();
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

function csrfCookie(): string | null {
  if (typeof document === "undefined") return null;
  const item = document.cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith("csrftoken="));
  return item ? decodeURIComponent(item.slice("csrftoken=".length)) : null;
}

async function ensureCsrfCookie(): Promise<void> {
  if (csrfCookie()) return;
  await fetch(urlFor("/api/v1/auth/context/"), {
    method: "GET",
    credentials: "include",
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal: createRequestSignal(),
  });
}

export async function djangoRequest(path: string, init: RequestInit = {}): Promise<unknown> {
  const method = (init.method ?? "GET").toUpperCase();
  const ssrOrigin = internalSsrOrigin();
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  headers.set("Cache-Control", "no-store");
  if (ssrOrigin) headers.set("X-Forwarded-Proto", "https");
  let body: BodyInit | null | undefined = init.body;
  if (
    body !== undefined &&
    body !== null &&
    !(typeof FormData !== "undefined" && body instanceof FormData) &&
    typeof body !== "string"
  ) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(body);
  } else if (typeof body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    await ensureCsrfCookie();
    const token = csrfCookie();
    if (token) headers.set("X-CSRFToken", token);
  }
  const fetchInit: RequestInit = {
    ...init,
    method,
    headers,
    credentials: "include",
    cache: "no-store",
    signal: createRequestSignal(init.signal),
    ...(ssrOrigin ? { redirect: "error" as const } : {}),
  };
  if (body !== undefined) fetchInit.body = body;
  const response = await fetch(urlFor(path), fetchInit);
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) throw new DjangoHttpError(response.status, payload);
  if (payload === null) throw new DjangoHttpError(502, null);
  return payload;
}
