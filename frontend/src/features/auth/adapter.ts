import { z } from "zod";
import { contentLinkSchema, mediaAssetSchema } from "@/types/content";
import { parseEach, safeLink, safeMedia, visibleSorted } from "@/features/content/adapter";
import type {
  AccountSession,
  AuthPageContent,
  AuthPageKey,
  AuthenticationContext,
  LogoutResult,
  MobileVerificationResponse,
  OtpVerificationResult,
  PasswordResetResult,
  RecoveryVerificationResult,
  RegistrationResult,
  RegistrationVerificationResult,
} from "@/types/auth";

// Single mapping point between Django responses and the Phase 9 presentation models. A response
// that does not match is an error state: it is never completed with assumed values.
const text = z.string().nullish();
const order = z.number().default(0);
const visible = z.boolean().default(true);

const noticeSchema = z.object({
  id: z.string(),
  tone: z.enum(["info", "warning"]).default("info"),
  title: text,
  text: z.string().min(1),
  order,
  visible,
});
const pageSchema = z.object({
  title: text,
  description: text,
  helpText: text,
  notices: z.array(z.unknown()).default([]),
});
const sectionSchema = z.object({ id: z.string(), title: text, text: z.string().min(1), order, visible });
const supportLinkSchema = contentLinkSchema.extend({ id: z.string(), order, visible });
const contextSchema = z.object({
  content: z
    .object({
      pages: z.record(z.string(), z.unknown()).default({}),
      image: mediaAssetSchema.nullish(),
      sections: z.array(z.unknown()).default([]),
      supportLinks: z.array(z.unknown()).default([]),
      contactNote: text,
    })
    .default({ pages: {}, sections: [], supportLinks: [] }),
  capabilities: z
    .object({
      otpLogin: z.boolean().default(true),
      passwordLogin: z.boolean().default(true),
      registration: z.boolean().default(true),
      passwordRecovery: z.boolean().default(true),
    })
    .default({ otpLogin: true, passwordLogin: true, registration: true, passwordRecovery: true }),
});

const emptyPage: AuthPageContent = { title: null, description: null, helpText: null, notices: [] };
const PAGE_KEYS: AuthPageKey[] = ["login", "register", "forgotPassword", "resetPassword"];
function page(raw: unknown): AuthPageContent {
  const parsed = pageSchema.safeParse(raw);
  if (!parsed.success) return emptyPage;
  return {
    title: parsed.data.title?.trim() || null,
    description: parsed.data.description?.trim() || null,
    helpText: parsed.data.helpText?.trim() || null,
    notices: visibleSorted(parseEach(noticeSchema, parsed.data.notices)).map((n) => ({
      id: n.id,
      tone: n.tone,
      title: n.title ?? null,
      text: n.text,
    })),
  };
}
/** Editorial defaults used when Django content is missing or unavailable: forms stay usable. */
export const EMPTY_AUTH_CONTEXT: AuthenticationContext = {
  content: {
    pages: { login: emptyPage, register: emptyPage, forgotPassword: emptyPage, resetPassword: emptyPage },
    image: null,
    sections: [],
    supportLinks: [],
    contactNote: null,
  },
  capabilities: { otpLogin: true, passwordLogin: true, registration: true, passwordRecovery: true },
};
export function normalizeAuthContext(input: unknown): AuthenticationContext {
  const raw = contextSchema.parse(input);
  const pages = Object.fromEntries(
    PAGE_KEYS.map((key) => [key, page(raw.content.pages[key])]),
  ) as Record<AuthPageKey, AuthPageContent>;
  return {
    content: {
      pages,
      image: safeMedia(raw.content.image),
      sections: visibleSorted(parseEach(sectionSchema, raw.content.sections)).map((s) => ({
        id: s.id,
        title: s.title ?? null,
        text: s.text,
      })),
      supportLinks: visibleSorted(parseEach(supportLinkSchema, raw.content.supportLinks)).flatMap(
        (l) => (safeLink(l) ? [{ id: l.id, label: l.label, destination: l.destination }] : []),
      ),
      contactNote: raw.content.contactNote?.trim() || null,
    },
    capabilities: raw.capabilities,
  };
}

const challengeSchema = z.object({
  challengeId: z.string().min(1),
  // The length is Django's; the range only rejects values no code field could present.
  codeLength: z.number().int().min(3).max(10),
  resendAfterSeconds: z.number().nonnegative().nullish(),
  destinationHint: text,
});
export function normalizeChallenge(input: unknown): MobileVerificationResponse {
  const raw = challengeSchema.parse(input);
  return {
    challengeId: raw.challengeId,
    codeLength: raw.codeLength,
    resendAfterSeconds: raw.resendAfterSeconds ?? null,
    destinationHint: raw.destinationHint ?? null,
  };
}

const accountSchema = z.object({
  displayName: z.string().default(""),
  // An unknown role fails parsing: the browser never guesses or substitutes a role.
  role: z.enum(["psychologist", "clinicManager"]),
  capabilities: z
    .object({ canAccessDashboard: z.boolean().default(false), canAccessClinic: z.boolean().default(false) })
    .default({ canAccessDashboard: false, canAccessClinic: false }),
});
const sessionSchema = z.object({
  state: z.enum(["authenticated", "unauthenticated", "expired", "unauthorized", "restricted"]),
  account: accountSchema.nullish(),
});
export function normalizeSession(input: unknown): AccountSession {
  const raw = sessionSchema.parse(input);
  // "authenticated" without an account is contradictory and treated as an unreadable response.
  if (raw.state === "authenticated" && !raw.account) throw new Error("account missing");
  return { state: raw.state, account: raw.state === "authenticated" ? (raw.account ?? null) : null };
}
/** Sign-in results count only when Django confirms an authenticated session. */
export function normalizeAuthResult(input: unknown): OtpVerificationResult {
  const session = normalizeSession(z.object({ session: z.unknown() }).parse(input).session);
  if (session.state !== "authenticated") throw new Error("not authenticated");
  return { session };
}
const optionalSession = (value: unknown) =>
  value === null || value === undefined ? null : normalizeSession(value);

const uploadSchema = z.object({
  accept: text,
  restrictions: z.array(z.string()).default([]),
  maxSizeBytes: z.number().positive().nullish(),
});
const legalDocSchema = z.object({
  kind: z.enum(["terms", "privacy"]),
  label: z.string().min(1),
  version: text,
});
const formSchema = z.object({
  licenseField: z.enum(["hidden", "optional"]).default("optional"),
  photo: uploadSchema.nullish(),
  legal: z
    .object({ required: z.boolean().default(false), label: text, documents: z.array(z.unknown()).default([]) })
    .default({ required: false, documents: [] }),
});
const registrationVerificationSchema = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("verified"),
    registrationContext: z.string().min(1),
    mobile: z.string().min(1),
    form: formSchema,
  }),
  z.object({ outcome: z.literal("existingAccount") }),
]);
export function normalizeRegistrationVerification(input: unknown): RegistrationVerificationResult {
  const raw = registrationVerificationSchema.parse(input);
  if (raw.outcome === "existingAccount") return raw;
  return {
    outcome: "verified",
    registrationContext: raw.registrationContext,
    mobile: raw.mobile,
    form: {
      licenseField: raw.form.licenseField,
      photo: raw.form.photo
        ? {
            accept: raw.form.photo.accept ?? null,
            restrictions: raw.form.photo.restrictions,
            maxSizeBytes: raw.form.photo.maxSizeBytes ?? null,
          }
        : null,
      legal: {
        required: raw.form.legal.required,
        label: raw.form.legal.label?.trim() || null,
        documents: parseEach(legalDocSchema, raw.form.legal.documents).map((d) => ({
          kind: d.kind,
          label: d.label,
          version: d.version ?? null,
        })),
      },
    },
  };
}
export function normalizeRegistrationResult(input: unknown): RegistrationResult {
  const raw = z.object({ outcome: z.literal("created"), session: z.unknown().optional() }).parse(input);
  return { session: optionalSession(raw.session) };
}
export function normalizeRecoveryVerification(input: unknown): RecoveryVerificationResult {
  const raw = z
    .object({
      recoveryContext: z.string().min(1),
      requirements: z
        .object({
          items: z.array(z.object({ id: z.string(), text: z.string() })).default([]),
          minLength: z.number().positive().nullish(),
        })
        .default({ items: [] }),
    })
    .parse(input);
  return {
    recoveryContext: raw.recoveryContext,
    requirements: { items: raw.requirements.items, minLength: raw.requirements.minLength ?? null },
  };
}
export function normalizePasswordReset(input: unknown): PasswordResetResult {
  const raw = z.object({ outcome: z.literal("reset"), session: z.unknown().optional() }).parse(input);
  return { session: optionalSession(raw.session) };
}
export function normalizeLogout(input: unknown): LogoutResult {
  return z.object({ outcome: z.literal("loggedOut") }).parse(input);
}
