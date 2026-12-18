import { catalogueServiceType, type CatalogueListing } from "../../api/src/dashboard/catalogue-search";
import { normalizedAddOnId } from "./add-on-selection";

export type SearchAddOns = Record<string, Array<{ id: string; label: string }>>;

export function searchAddOnsByService(listings: Array<CatalogueListing & { addOns?: Array<{ id: string; label: string }> }>): SearchAddOns {
  const groups: Record<string, Map<string, { id: string; label: string }>> = {};
  for (const listing of listings) {
    const service = catalogueServiceType(listing);
    if (!service) continue;
    const group = groups[service] ??= new Map();
    for (const addOn of listing.addOns ?? []) {
      const id = normalizedAddOnId(addOn.id);
      if (!group.has(id)) group.set(id, { id, label: addOn.label });
    }
  }
  return Object.fromEntries(Object.entries(groups).map(([service, group]) => [service, [...group.values()]]));
}
