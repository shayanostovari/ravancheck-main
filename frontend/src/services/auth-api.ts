import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { authConfig } from "@/config/auth";
import { djangoRequest, DjangoHttpError } from "@/lib/django-api";
import {
  normalizeAuthContext,
  normalizeAuthResult,
  normalizeChallenge,
  normalizeLogout,
  normalizePasswordReset,
  normalizeRecoveryVerification,
  normalizeRegistrationResult,
  normalizeRegistrationVerification,
  normalizeSession,
} from "@/features/auth/adapter";
import {
  AuthApiError,
  type AuthErrorKind,
  type AuthApi,
  type MobileVerificationRequest,
  type OtpVerificationRequest,
  type PasswordLoginRequest,
  type PasswordResetRequest,
  type RegistrationRequest,
} from "@/types/auth";

const notConnected = () => Promise.reject(new AuthApiError("unavailable"));
const authKinds = [
  "unavailable",
  "network",
  "server",
  "validation",
  "invalidCredentials",
  "invalidCode",
  "expiredCode",
  "tooManyAttempts",
  "resendRestricted",
  "restricted",
  "accountUnavailable",
  "existingAccount",
  "registrationClosed",
  "expiredContext",
  "invalidContext",
] as const satisfies readonly AuthErrorKind[];
const authErrorBodySchema = z.object({
  error: z
    .object({
      kind: z.string().optional(),
      fieldErrors: z.record(z.string(), z.string()).optional(),
      retryAfterSeconds: z.number().int().nonnegative().nullable().optional(),
    })
    .optional(),
});

function isAuthErrorKind(value: unknown): value is AuthErrorKind {
  return typeof value === "string" && authKinds.some((kind) => kind === value);
}

async function authRequest(path: string, body?: unknown, multipart = false): Promise<unknown> {
  try {
    let requestBody: BodyInit | undefined;
    if (multipart && body && typeof body === "object") {
      const form = new FormData();
      for (const [key, value] of Object.entries(body)) {
        if (typeof File !== "undefined" && value instanceof File) form.append(key, value);
        else if (value === null || value === undefined) form.append(key, "");
        else form.append(key, typeof value === "string" ? value : JSON.stringify(value));
      }
      requestBody = form;
    } else if (body !== undefined) {
      requestBody = JSON.stringify(body);
    }
    const requestInit: RequestInit = { method: body === undefined ? "GET" : "POST" };
    if (requestBody !== undefined) requestInit.body = requestBody;
    return await djangoRequest(path, requestInit);
  } catch (error) {
    if (error instanceof DjangoHttpError) {
      const parsed = authErrorBodySchema.safeParse(error.body);
      const raw = parsed.success ? parsed.data.error : undefined;
      const kind = isAuthErrorKind(raw?.kind)
        ? raw.kind
        : error.status === 401
          ? "invalidCredentials"
          : error.status === 429
            ? "tooManyAttempts"
            : error.status >= 500
              ? "unavailable"
              : "server";
      throw new AuthApiError(kind, raw?.fieldErrors ?? {}, raw?.retryAfterSeconds ?? null);
    }
    throw new AuthApiError("network");
  }
}

export const djangoAuthApi: AuthApi = {
  getContext: () => authRequest("/api/v1/auth/context/"),
  requestLoginOtp: (request) => authRequest("/api/v1/auth/login/otp/request/", request),
  verifyLoginOtp: (request) => authRequest("/api/v1/auth/login/otp/verify/", request),
  passwordLogin: (request) => authRequest("/api/v1/auth/login/password/", request),
  requestRegistrationOtp: (request) => authRequest("/api/v1/auth/register/otp/request/", request),
  verifyRegistrationOtp: (request) => authRequest("/api/v1/auth/register/otp/verify/", request),
  completeRegistration: (request) => authRequest("/api/v1/auth/register/complete/", request, true),
  requestRecoveryOtp: (request) => authRequest("/api/v1/auth/recovery/otp/request/", request),
  verifyRecoveryOtp: (request) => authRequest("/api/v1/auth/recovery/otp/verify/", request),
  resetPassword: (request) => authRequest("/api/v1/auth/recovery/password/reset/", request),
  getSession: () => authRequest("/api/v1/auth/session/"),
  logout: () => authRequest("/api/v1/auth/logout/", {}),
};
// Production fails closed until the owner wires Django: no code request, sign-in, registration,
// recovery, session or logout can succeed. Preview fixtures are never imported on this path.
export const unconnectedAuthApi: AuthApi = {
  getContext: notConnected,
  requestLoginOtp: notConnected,
  verifyLoginOtp: notConnected,
  passwordLogin: notConnected,
  requestRegistrationOtp: notConnected,
  verifyRegistrationOtp: notConnected,
  completeRegistration: notConnected,
  requestRecoveryOtp: notConnected,
  verifyRecoveryOtp: notConnected,
  resetPassword: notConnected,
  getSession: notConnected,
  logout: notConnected,
};
export async function authApi(preview = authConfig.preview): Promise<AuthApi> {
  if (import.meta.env.DEV && preview) {
    const { previewAuthApi } = await import("@/mocks/auth");
    return previewAuthApi;
  }
  return djangoAuthApi;
}
type Provider = () => Promise<AuthApi>;

/** An unreadable response is a failure, never a success and never a reason to assume a state. */
async function read<T>(load: Promise<unknown>, normalize: (raw: unknown) => T): Promise<T> {
  let raw: unknown;
  try {
    raw = await load;
  } catch (error) {
    throw error instanceof AuthApiError ? error : new AuthApiError("network");
  }
  try {
    return normalize(raw);
  } catch {
    throw new AuthApiError("server");
  }
}

export function createAuthService(api: Provider = () => authApi()) {
  return {
    context: async () => read((await api()).getContext(), normalizeAuthContext),
    session: async () => read((await api()).getSession(), normalizeSession),
    requestLoginOtp: async (r: MobileVerificationRequest) =>
      read((await api()).requestLoginOtp(r), normalizeChallenge),
    verifyLoginOtp: async (r: OtpVerificationRequest) =>
      read((await api()).verifyLoginOtp(r), normalizeAuthResult),
    passwordLogin: async (r: PasswordLoginRequest) =>
      read((await api()).passwordLogin(r), normalizeAuthResult),
    requestRegistrationOtp: async (r: MobileVerificationRequest) =>
      read((await api()).requestRegistrationOtp(r), normalizeChallenge),
    verifyRegistrationOtp: async (r: OtpVerificationRequest) =>
      read((await api()).verifyRegistrationOtp(r), normalizeRegistrationVerification),
    completeRegistration: async (r: RegistrationRequest) =>
      read((await api()).completeRegistration(r), normalizeRegistrationResult),
    requestRecoveryOtp: async (r: MobileVerificationRequest) =>
      read((await api()).requestRecoveryOtp(r), normalizeChallenge),
    verifyRecoveryOtp: async (r: OtpVerificationRequest) =>
      read((await api()).verifyRecoveryOtp(r), normalizeRecoveryVerification),
    resetPassword: async (r: PasswordResetRequest) =>
      read((await api()).resetPassword(r), normalizePasswordReset),
    logout: async () => read((await api()).logout(), normalizeLogout),
  };
}
export type AuthService = ReturnType<typeof createAuthService>;
export const authService = createAuthService();

export const AUTH_QUERY_ROOT = ["auth"] as const;
export const authQueries = {
  /** Editorial content only; a failure falls back to fixed defaults, never to fixtures. */
  context: (service: AuthService = authService) =>
    queryOptions({
      queryKey: [...AUTH_QUERY_ROOT, "context"],
      queryFn: service.context,
      retry: false,
      staleTime: 300_000,
    }),
  /** Django's session answer. Kept briefly so moving between pages does not re-ask each time. */
  session: (service: AuthService = authService) =>
    queryOptions({
      queryKey: [...AUTH_QUERY_ROOT, "session"],
      queryFn: service.session,
      retry: false,
      staleTime: 30_000,
      gcTime: 60_000,
    }),
};
