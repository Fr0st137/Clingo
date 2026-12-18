import { ProviderOrdersPage } from "../../components/provider-orders-page";

export const metadata = { title: "Zlecenia | Panel wykonawcy Clingo" };

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  return <ProviderOrdersPage bookingId={typeof query.booking === "string" ? query.booking : ""} editId={typeof query.edit === "string" ? query.edit : ""} />;
}
