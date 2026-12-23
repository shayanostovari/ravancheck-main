import type { MediaAsset } from "@/types/content";

// Phase 5 provisional presentation DTOs. Django owns ownership, verification, validation,
// password handling and file processing; nothing here is authoritative.
export interface AccountProfile {
  firstName: string;
  lastName: string;
  /** Account username. Read-only until Django defines a verified change flow. */
  mobile: string;
  licenseNumber: string | null;
  photo: MediaAsset | null;
  /** Django decides whether the licence number applies to this account; defaults to optional. */
  licenseField?: "hidden" | "optional" | "required";
  capabilities: { canEditProfile: boolean; canChangePhoto: boolean; canRemovePhoto: boolean };
  /** Optional Django-managed guidance (plain text). */
  guidance: string | null;
}
export interface ProfileUpdateRequest {
  firstName: string;
  lastName: string;
  licenseNumber: string | null;
  /** New photo selected locally; `null` with removePhoto=true removes it. */
  photo: File | null;
  removePhoto: boolean;
}
/** Requirements are rendered as supplied text; the browser only checks confirmation equality. */
export interface PasswordRequirements {
  items: { id: string; text: string }[];
  minLength: number | null;
}
export interface AccountSecurityState {
  passwordConfigured: boolean;
  requirements: PasswordRequirements;
  /** e.g. explanation that Django will ask for verification before setting a first password. */
  verificationNotice: string | null;
  capabilities: { canSetPassword: boolean; canChangePassword: boolean };
}
export interface PasswordChangeRequest {
  currentPassword: string | null;
  newPassword: string;
  confirmPassword: string;
}
export interface MediaUploadConfiguration {
  /** Value for the file input `accept` attribute, supplied by Django. */
  accept: string | null;
  /** Human-readable restriction text supplied by Django. */
  restrictions: string[];
  maxSizeBytes: number | null;
}
export interface PersonalBranding {
  logo: MediaAsset | null;
  upload: MediaUploadConfiguration;
  capabilities: { canUpload: boolean; canRemove: boolean };
  guidance: string | null;
}
export type AccountErrorKind = "unavailable" | "denied" | "validation" | "notFound";
export class AccountApiError extends Error {
  readonly kind: AccountErrorKind;
  readonly fieldErrors: Record<string, string>;
  constructor(kind: AccountErrorKind, message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.kind = kind;
    this.fieldErrors = fieldErrors;
  }
}
export type UploadProgress = (fraction: number) => void;
// The owner adapts this interface to Django; no endpoint is assumed.
export interface AccountApi {
  getProfile(): Promise<AccountProfile>;
  updateProfile(request: ProfileUpdateRequest, onProgress?: UploadProgress): Promise<AccountProfile>;
  getSecurity(): Promise<AccountSecurityState>;
  setPassword(request: PasswordChangeRequest): Promise<AccountSecurityState>;
  getBranding(): Promise<PersonalBranding>;
  uploadLogo(file: File, onProgress?: UploadProgress): Promise<PersonalBranding>;
  removeLogo(): Promise<PersonalBranding>;
}
