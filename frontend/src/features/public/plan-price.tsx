import type { Money } from "@/types/subscription";

const CURRENCY: Record<Money["currency"], string> = { IRT: "تومان", IRR: "ریال" };
// Renders the supplied amount in its supplied unit; never converts or calculates.
export function PlanPrice({ value }: { value: Money | null }) {
  if (value === null)
    return (
      <p className="plan-price-pending">
        <span>قیمت به‌زودی</span>
        <small>اعلام از سوی روانچک</small>
      </p>
    );
  return (
    <p className="plan-price">
      {value.amount.toLocaleString("fa-IR")} <small>{CURRENCY[value.currency]}</small>
    </p>
  );
}
