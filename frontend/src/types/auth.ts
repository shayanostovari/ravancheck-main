import type { ContentLink, MediaAsset } from "@/types/content";
import type { MediaUploadConfiguration, PasswordRequirements } from "@/types/account";
import type { AccountRole } from "@/features/shell/role";
import type { LegalKind } from "@/types/editorial";

// Phase 9 provisional presentation models. Django owns SMS delivery, codes, accounts, sessions,
// roles and every security decision; nothing in this file is authoritative or a final contract.
export type { AccountRole, PasswordRequirements };
export type LoginMethod = "otp" | "password";
export type AuthPageKey = "login" | "register" | "forgotPassword" | "resetPassword";

export interface AuthenticatedAccount {
  displayName: string;
  /** Supplied by Django only; never taken from the URL, storage, forms or CMS content. */
  role: AccountRole;
  /** Presentation hints; Django still checks every request. */
  capabilities: { canAccessDashboard: boolean; canAccessClinic: boolean };
}
export type AuthenticationState =
  | "authenticated"
  | "unauthenticated"
  | "expired"
  | "unauthorized"
  | "restricted";
export interface AccountSession {
  state: AuthenticationState;
  account: AuthenticatedAccount | null;
}

export interface MobileVerificationRequest {
  /** Usability-normalised local form `09xxxxxxxxx`; Django normalises and validates again. */
  mobile: string;
}
/** Django's confirmation that a code request was accepted. No code is ever present here. */
export interface MobileVerificationResponse {
  challengeId: string;
  codeLength: number;
  /** Seconds until Django will accept a resend; null when it does not say. Display only. */
  resendAfterSeconds: number | null;
  /** Optional masked destination text supplied by Django. */
  destinationHint: string | null;
}
export interface OtpVerificationRequest {
  challengeId: string;
  code: string;
}
export interface OtpVerificationResult {
  session: AccountSession;
}
export interface PasswordLoginRequest {
  mobile: string;
  password: string;
}

export interface RegistrationLegalDocument {
  kind: LegalKind;
  label: string;
  version: string | null;
}
/** Registration form options chosen by Django; required identity fields are fixed. */
export interface RegistrationFormConfiguration {
  licenseField: "hidden" | "optional";
  /** null hides the optional profile photo. */
  photo: MediaUploadConfiguration | null;
  legal: { required: boolean; label: string | null; documents: RegistrationLegalDocument[] };
}
export type RegistrationVerificationResult =
  | {
      outcome: "verified";
      /** Opaque Django context for the verified number; kept in memory only. */
      registrationContext: string;
      mobile: string;
      form: RegistrationFormConfiguration;
    }
  | { outcome: "existingAccount" };
export interface RegistrationRequest {
  registrationContext: string;
  firstName: string;
  lastName: string;
  licenseNumber: string | null;
  photo: File | null;
  acceptedDocuments: { kind: LegalKind; version: string | null }[];
}
export interface RegistrationResult {
  /** A session is present only when Django also signed the new account in. */
  session: AccountSession | null;
}

export type PasswordRecoveryRequest = MobileVerificationRequest;
export interface RecoveryVerificationResult {
  /** Opaque Django context proving the recovery was verified; memory only, never in the URL. */
  recoveryContext: string;
  requirements: PasswordRequirements;
}
export interface PasswordResetRequest {
  recoveryContext: string;
  newPassword: string;
  confirmPassword: string;
}
export interface PasswordResetResult {
  session: AccountSession | null;
}
export interface LogoutResult {
  outcome: "loggedOut";
}

export interface AuthenticationCapabilities {
  otpLogin: boolean;
  passwordLogin: boolean;
  registration: boolean;
  passwordRecovery: boolean;
}
export interface AuthNotice {
  id: string;
  tone: "info" | "warning";
  title: string | null;
  text: string;
}
export interface AuthPageContent {
  title: string | null;
  description: string | null;
  helpText: string | null;
  notices: AuthNotice[];
}
/** Editorial content managed in Django Admin. It never changes security, steps or roles. */
export interface AuthenticationContent {
  pages: Record<AuthPageKey, AuthPageContent>;
  image: MediaAsset | null;
  sections: { id: string; title: string | null; text: string }[];
  supportLinks: (ContentLink & { id: string })[];
  contactNote: string | null;
}
export interface AuthenticationContext {
  content: AuthenticationContent;
  capabilities: AuthenticationCapabilities;
}

export type AuthErrorKind =
  | "unavailable"
  | "network"
  | "server"
  | "validation"
  | "invalidCredentials"
  | "invalidCode"
  | "expiredCode"
  | "tooManyAttempts"
  | "resendRestricted"
  | "restricted"
  | "accountUnavailable"
  | "existingAccount"
  | "registrationClosed"
  | "expiredContext"
  | "invalidContext";
export class AuthApiError extends Error {
  readonly kind: AuthErrorKind;
  readonly fieldErrors: Record<string, string>;
  /** Display hint only; Django decides when a new request is accepted. */
  readonly retryAfterSeconds: number | null;
  constructor(
    kind: AuthErrorKind,
    fieldErrors: Record<string, string> = {},
    retryAfterSeconds: number | null = null,
  ) {
    super(kind);
    this.kind = kind;
    this.fieldErrors = fieldErrors;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

// The owner adapts this interface to Django; no endpoint, transport or token format is assumed.
export interface AuthApi {
  getContext(): Promise<unknown>;
  requestLoginOtp(request: MobileVerificationRequest): Promise<unknown>;
  verifyLoginOtp(request: OtpVerificationRequest): Promise<unknown>;
  passwordLogin(request: PasswordLoginRequest): Promise<unknown>;
  requestRegistrationOtp(request: MobileVerificationRequest): Promise<unknown>;
  verifyRegistrationOtp(request: OtpVerificationRequest): Promise<unknown>;
  completeRegistration(request: RegistrationRequest): Promise<unknown>;
  requestRecoveryOtp(request: PasswordRecoveryRequest): Promise<unknown>;
  verifyRecoveryOtp(request: OtpVerificationRequest): Promise<unknown>;
  resetPassword(request: PasswordResetRequest): Promise<unknown>;
  getSession(): Promise<unknown>;
  logout(): Promise<unknown>;
}
