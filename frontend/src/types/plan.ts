import type { Money } from "@/types/subscription";

// Shared presentation model for public pricing and authenticated subscription pages.
// Every value comes from Django; the browser never calculates prices or discounts.
export interface PlanPresentation {
  id: string;
  name: string;
  planType: "individual" | "clinic";
  durationLabel: string;
  price: Money | null;
  originalPrice: Money | null;
  promotionalLabel: string | null;
  description: string;
  features: string[];
  available: boolean;
  recommended: boolean;
  discountEligible: boolean;
  order: number;
}
