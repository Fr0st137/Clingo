import type { manualProjectPricing, ManualDiscount, ManualPosition } from "./manual-project-pricing";

export type ManualOrderDetailsInput = {
  offerRevision: number; areaSquareMeters: number; quantities: Record<string, number>;
  positions: ManualPosition[]; discount: ManualDiscount;
  invoice: { companyName: string; taxId: string; address: string } | null;
};
export type ManualOrderPricing = Pick<ReturnType<typeof manualProjectPricing>, "base" | "extras" | "positions" | "subtotal" | "discountMinor" | "total" | "discountPercent">;
export type ManualOrderDetails = {
  version: 1; offerRevision: number | null; areaSquareMeters: number;
  pricing: ManualOrderPricing; discount: ManualDiscount; invoice: ManualOrderDetailsInput["invoice"];
};
