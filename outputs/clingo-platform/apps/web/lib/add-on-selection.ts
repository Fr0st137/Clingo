const legacyIds: Record<string, string> = {
  "mycie-okien": "window-cleaning", lodowka: "fridge-cleaning", naczynia: "dishes",
  piekarnik: "oven-cleaning", okap: "hood-cleaning", mikrofalowka: "microwave",
  "prasowanie-1": "ironing", "prasowanie-2": "ironing", szafa: "wardrobe-inside",
  szafki: "cabinet-inside", kuweta: "litter-box"
};

Object.assign(legacyIds, {
  windows: "window-cleaning", fridge: "fridge-cleaning", oven: "oven-cleaning",
  hood: "hood-cleaning", wardrobe: "wardrobe-inside", cabinets: "cabinet-inside", litter: "litter-box"
});

export const normalizedAddOnId = (id: string) => legacyIds[id] ?? id;

// Historical homepage links use Polish IDs. Normalize once before quoting or navigation.
export function parsedAddOnQuantities(value = "", available?: ReadonlyArray<{ id: string }>) {
  const quantities = new Map<string, number>();
  for (const entry of value.split(",")) {
    const [rawId, rawQuantity] = entry.split(":");
    const normalized = normalizedAddOnId(rawId);
    // Keep the offer's real ID when sending a selection to the booking API.
    const id = available?.find(item => normalizedAddOnId(item.id) === normalized)?.id ?? normalized;
    const quantity = rawQuantity === undefined ? 1 : Number(rawQuantity);
    if (id && Number.isInteger(quantity) && quantity >= 1 && quantity <= 20) {
      quantities.set(id, Math.min(20, (quantities.get(id) ?? 0) + quantity));
    }
  }
  return quantities;
}
