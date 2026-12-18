import { IsNull, type EntityManager } from "typeorm";
import type { OrderEntity } from "../dashboard/order.entity";
import { ProviderClientEntity } from "./provider-clients.entity";

export const clientEmail = (value: string) => value.trim().toLowerCase();
const contactText = (value: unknown, maximum: number) => typeof value === "string" ? value.replace(/[\x00-\x1f\x7f]/g, " ").trim().slice(0, maximum) : "";

// The caller holds the organisation lock used by bookings and client edits.
// This identity is independent of the editable contact email in the client card.
export async function ensureBookingClient(manager: EntityManager, accountId: string | null | undefined, order: Pick<OrderEntity, "userEmail" | "selectedOptions">) {
  if (!accountId || !order.userEmail) return null;
  const email = clientEmail(order.userEmail);
  if (!email || email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  const linked = await manager.findOneBy(ProviderClientEntity, { accountId, platformEmail: email });
  if (linked) return linked;
  const clients = await manager.find(ProviderClientEntity, { where: { accountId, platformEmail: IsNull() }, order: { createdAt: "ASC", id: "ASC" } });
  const matches = clients.filter(client => !client.platformEmail && clientEmail(client.email) === email);
  const phone = contactText(order.selectedOptions?.contactPhone, 40);
  // Multiple older contacts sharing an email are ambiguous; keep their notes and
  // manual histories separate and create one dedicated platform contact.
  if (matches.length === 1) {
    const current = matches[0];
    return manager.save(ProviderClientEntity, { ...current, platformEmail: email, phone: current.phone || phone, revision: current.revision + 1 });
  }
  return manager.save(ProviderClientEntity, manager.create(ProviderClientEntity, {
    accountId, platformEmail: email, name: contactText(order.selectedOptions?.contactName, 180) || email.slice(0, 180),
    email, phone, street: "", postalCode: "", city: "", notes: "", revision: 1
  }));
}
