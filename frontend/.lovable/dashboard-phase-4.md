# Phase 4 — Django integration boundary

Phase 4 is a frontend presentation layer only. The routes are `/dashboard/subscription`, `/dashboard/subscription/plans`, `/dashboard/payment/result` and `/dashboard/transactions`. No Django endpoint, payment provider, real price, production discount code or authentication contract is assumed.

## Presentation models

`src/types/subscription.ts` defines provisional `SubscriptionPlan`, `CurrentSubscription`, `SubscriptionHistory`, `SubscriptionCapabilities`, `CheckoutQuote`, `DiscountCodeResponse`, `PaymentSession`, `PaymentResult`, `Transaction` and `TransactionDetails` DTOs. `SubscriptionApi` in the same file is the adaptable service contract. `src/services/subscription-api.ts` provides React Query options and a fail-closed production adapter. Only the explicit development dashboard preview dynamically imports `src/mocks/subscription.ts`.

The shared dashboard loader reads the same subscription overview as the subscription page. The sidebar, overview card, expiration messages and clinical-action presentation use its supplied capabilities. Frontend visibility and disabled states are not authorization.

## Required backend operations

The owner will decide the final routes. The browser needs operations equivalent to:

- Read the current subscription, subscription history and capability flags.
- Read ordered plans and their backend-authored descriptions and comparison features.
- Request an immutable checkout quote for a selected plan.
- Submit a discount code and receive a complete replacement quote or a typed rejection.
- Request an order/payment session and, only when supplied, a safe payment destination.
- Read a backend-confirmed payment result using an opaque server-issued reference.
- Read filtered, sorted and paginated transactions plus one transaction's non-sensitive details.

There must be no frontend-created payment destination, success detection from URL parameters, local subscription activation, client-generated invoice or stored card data. Bale Pay is a possible future provider only; no provider-specific integration is present.

## Currency and amounts

Each monetary value contains both `amount` and `currency` (`IRT` or `IRR`). The frontend displays the supplied unit and performs no conversion or arithmetic. Preview fixtures explicitly use IRT and their prices are illustrative only. `price: null` means «قیمت به‌زودی اعلام می‌شود», never zero or free. Django supplies the base, confirmed discount and final payable amounts in each quote. The owner must confirm the production currency contract and numeric serialization (integer versus decimal) before integration.

## Discounts and checkout

A quote has an opaque `id`, `planId`, all monetary fields, optional confirmed discount code, payment availability and backend-authored notices. Applying a discount returns a typed status and either a complete replacement quote or no quote. Removing it restores the original backend quote. Django must define quote expiry, concurrency/idempotency, code eligibility, response errors and whether removing a code requires its own operation.

## Payment result verification

Success is rendered only from a backend-confirmed `PaymentResult`. Pending and cancelled states do not activate anything. Activation text is data, not a frontend inference. The integration must decide the opaque result-reference flow, redirect contract, expiry and support references. No automatic polling is implemented.

## Subscription lifecycle and capabilities

Possible statuses are active, none, expired, expiredGrace and expiredClosed. Dates, remaining days, progress, result-access deadline and all messages come from Django. The frontend never computes a month, three-month grace period, expiry or renewal result. Clinic members receive `canPurchaseSubscription` and `canRenewSubscription` independently; clinic membership does not imply buyer responsibility.

Provisional capabilities are `canCreateAssessment`, `canRegisterPatient`, `canEditPatient`, `canUploadDocuments`, `canViewResults`, `canDownloadAnalysisPdf`, `canCompareResults`, `canPurchaseSubscription`, `canRenewSubscription` and `canAccessSupport`. Existing dashboard names are mapped only for presentation. Django remains authoritative for every operation, including prior valid assessment links and PDF access.

## Remaining API decisions

Final DTO field names, endpoint paths, authentication transport, quote expiration, payment-session redirect, payment-result lookup, discount removal, transaction verification labels, error envelope, Jalali date source, currency serialization and clinic purchase ownership remain unresolved until the owner supplies the Django contract.
