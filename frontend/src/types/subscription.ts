import type { Paged } from "@/types/workspace";

// Phase 4 presentation DTOs. Django owns every amount, date, status and capability.
export type CurrencyCode = "IRT" | "IRR";
export interface Money {
  amount: number;
  currency: CurrencyCode;
}
export type SubscriptionStatus = "active" | "none" | "expired" | "expiredGrace" | "expiredClosed";
export type AccountType = "individual" | "clinic" | "clinicMember";

export interface SubscriptionCapabilities {
  canCreateAssessment: boolean;
  canRegisterPatient: boolean;
  canEditPatient: boolean;
  canUploadDocuments: boolean;
  canViewResults: boolean;
  canDownloadAnalysisPdf: boolean;
  canCompareResults: boolean;
  canPurchaseSubscription: boolean;
  canRenewSubscription: boolean;
  canAccessSupport: boolean;
}
export interface SubscriptionPlan {
  id: string;
  name: string;
  description: string;
  durationLabel: string;
  accountType: AccountType;
  price: Money | null;
  originalPrice: Money | null;
  promotionalLabel: string | null;
  features: string[];
  available: boolean;
  displayOrder: number;
  recommended: boolean;
  current: boolean;
  discountEligible: boolean;
}
export interface CurrentSubscription {
  plan: SubscriptionPlan | null;
  accountType: AccountType;
  accountTypeLabel: string;
  status: SubscriptionStatus;
  activatedAt: string | null;
  expiresAt: string | null;
  resultAccessEndsAt: string | null;
  remainingDays: number | null;
  progressPercent: number | null;
  accessMessage: string | null;
  features: string[];
  capabilities: SubscriptionCapabilities;
}
export interface SubscriptionHistory {
  id: string;
  planName: string;
  activatedAt: string;
  expiresAt: string;
  status: "expired" | "active";
  transactionReference: string | null;
}
export interface SubscriptionOverview {
  current: CurrentSubscription;
  history: SubscriptionHistory[];
}
export interface PlanCatalog {
  plans: SubscriptionPlan[];
  individualFeatures: string[];
  clinicFeatures: string[];
  comparison: { label: string; individual: boolean; clinic: boolean }[];
}
export interface CheckoutQuote {
  id: string;
  planId: string;
  baseAmount: Money;
  discountAmount: Money | null;
  payableAmount: Money;
  discountCode: string | null;
  paymentAvailable: boolean;
  paymentUnavailableReason: string | null;
  notices: string[];
}
export type DiscountStatus =
  "applied" | "invalid" | "expired" | "notApplicable" | "usageLimit" | "unavailable";
export interface DiscountCodeResponse {
  status: DiscountStatus;
  message: string;
  quote: CheckoutQuote | null;
}
export interface PaymentSession {
  orderId: string;
  status: "ready" | "unavailable";
  destination: string | null;
  message: string | null;
}
export type PaymentStatus = "success" | "failed" | "pending" | "cancelled";
export interface PaymentResult {
  reference: string;
  status: PaymentStatus;
  amount: Money | null;
  planName: string | null;
  paidAt: string | null;
  activationMessage: string | null;
  reason: string | null;
  developmentSimulationAvailable: boolean;
}
export type TransactionStatus = "success" | "failed" | "pending" | "cancelled";
export interface Transaction {
  id: string;
  planId: string;
  planName: string;
  paidAt: string | null;
  originalAmount: Money;
  discountAmount: Money | null;
  finalAmount: Money | null;
  status: TransactionStatus;
  paymentReference: string | null;
}
export interface TransactionDetails extends Transaction {
  orderId: string;
  trackingNumber: string | null;
  verificationStatus: "verified" | "pending" | "failed" | "cancelled";
}
export interface TransactionQuery {
  search: string;
  status: "all" | TransactionStatus;
  plan: string;
  from: string;
  to: string;
  sort: "recent" | "oldest" | "amountAsc" | "amountDesc";
  page: number;
}
export interface TransactionList extends Paged<Transaction> {
  filters: { plans: { id: string; name: string }[] };
}
export type SubscriptionErrorKind =
  "unavailable" | "denied" | "notFound" | "quoteUnavailable" | "paymentUnavailable";
export class SubscriptionApiError extends Error {
  readonly kind: SubscriptionErrorKind;
  constructor(kind: SubscriptionErrorKind, message: string) {
    super(message);
    this.kind = kind;
  }
}

// The owner adapts this interface to Django; no endpoint or currency conversion is assumed.
export interface SubscriptionApi {
  getOverview(): Promise<SubscriptionOverview>;
  listPlans(): Promise<PlanCatalog>;
  getCheckoutQuote(planId: string): Promise<CheckoutQuote>;
  applyDiscount(planId: string, code: string): Promise<DiscountCodeResponse>;
  requestPaymentSession(quoteId: string): Promise<PaymentSession>;
  completeDevelopmentPayment(
    reference: string,
    outcome: "success" | "failed" | "cancelled",
  ): Promise<PaymentResult>;
  /** Reference is an opaque Django result key; preview-only scenario names are isolated in mocks. */
  getPaymentResult(reference: string): Promise<PaymentResult>;
  listTransactions(query: TransactionQuery): Promise<TransactionList>;
  getTransaction(id: string): Promise<TransactionDetails>;
}
