"use client";

import { TimePicker } from "../../../shared/time-picker";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { DatePicker } from "./date-picker";
import { ProviderModal } from "./provider-modal";
import { ProviderOrderExtrasPicker } from "./provider-order-extras-picker";
import { useSettingsResource, useUnsavedSettings } from "./provider-settings-state";
import { ApiError, providerApi, type Employee } from "../lib/provider-client";
import { offerPrice, type Offer } from "../lib/provider-offers";
import { timeLabel, type Job } from "../lib/provider-jobs";
import { orderQuote, singleOrderBaseMinor, type AdditionalPosition } from "../lib/provider-single-order";
import { SingleOrderExtras, SingleOrderSummary, type DiscountDraft, type InvoiceDraft } from "./provider-single-order-steps";

type Client = { id: string; name: string; street: string; postalCode: string; city: string };
type Availability = { key: string; employeeIds: string[] } | { key: string; error: string };
const asset = (name: string) => `/figma-assets/orders/single/${name}`;
const minute = (time: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : NaN;
const durationLabel = (value: number) => `${Math.floor(value / 60)}h${value % 60 ? ` ${value % 60}min` : ""}`;

export function ProviderSingleOrderEditor({ date, clientId = "", onClose, onSaved }: { date: string; clientId?: string; onClose: () => void; onSaved: (job: Job) => void }) {
  const clients = useSettingsResource<Client[]>("clients");
  const offers = useSettingsResource<Offer[]>("services");
  const employees = useSettingsResource<Employee[]>("employees");
  const [draft, setDraft] = useState({ clientId, offerId: "", employeeIds: [] as string[], area: "100", date, start: "09:00", end: "10:00", address: "", notes: "" });
  const [addressEdited, setAddressEdited] = useState(false);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [tab, setTab] = useState<"details" | "extras">("details");
  const [review, setReview] = useState(false);
  const [positions, setPositions] = useState<AdditionalPosition[]>([{ id: "initial", title: "", quantity: "", price: "" }]);
  const [discount, setDiscount] = useState<DiscountDraft>({ mode: "percent", value: "0" });
  const [invoiceEnabled, setInvoiceEnabled] = useState(false);
  const [invoice, setInvoice] = useState<InvoiceDraft>({ company: "", taxId: "", address: "" });
  const [employeePicker, setEmployeePicker] = useState(false);
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [extrasPicker, setExtrasPicker] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const endEdited = useRef(false);
  useUnsavedSettings(dirty);
  const client = clients.data?.find(row => row.id === draft.clientId);
  const offer = offers.data?.find(row => row.id === draft.offerId);
  const assignedEmployees = (employees.data ?? []).filter(row => draft.employeeIds.includes(row.id));
  const address = addressEdited ? draft.address : [client?.street, [client?.postalCode, client?.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const { date: orderDate, offerId } = draft;
  const startMinute = minute(draft.start), endMinute = minute(draft.end);
  const duration = endMinute - startMinute;
  const validDate = /^20\d{2}-\d{2}-\d{2}$/.test(orderDate) && Number.isFinite(Date.parse(orderDate + "T12:00:00Z")) && new Date(orderDate + "T12:00:00Z").toISOString().slice(0, 10) === orderDate;
  const availabilityKey = offer && offer.status !== "archived" && validDate && duration >= 15 ? `${offerId}:${orderDate}:${startMinute}:${endMinute}` : "";
  const hasAssignment = draft.employeeIds.length > 0;
  const currentAvailability = availability?.key === availabilityKey ? availability : null;
  const availableIds = currentAvailability && "employeeIds" in currentAvailability ? currentAvailability.employeeIds : null;
  const availabilityError = currentAvailability && "error" in currentAvailability ? currentAvailability.error : "";
  const employeeUnavailable = availableIds && draft.employeeIds.some(id => !availableIds.includes(id));
  useEffect(() => {
    if (!availabilityKey || (!employeePicker && !hasAssignment)) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void providerApi<{ available: Array<{ id: string }> }>("jobs/availability", "POST",
        { offerId, date: orderDate, startMinute, endMinute }, controller.signal)
        .then(({ available }) => {
          if (!controller.signal.aborted) setAvailability({ key: availabilityKey, employeeIds: available.map(row => row.id) });
        })
        .catch(error => {
          if (!controller.signal.aborted) setAvailability({ key: availabilityKey, error: (error as Error).message });
        });
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [availabilityKey, employeePicker, hasAssignment, offerId, orderDate, startMinute, endMinute]);
  const extras = offer?.configuration?.addOns ?? [];
  const selectedExtras = extras.filter(row => quantities[row.id] > 0);
  const extrasTotal = selectedExtras.reduce((total, row) => total + row.priceMinor * quantities[row.id], 0);
  const extraCount = selectedExtras.reduce((count, row) => count + quantities[row.id], 0) + positions.filter(row => row.title.trim()).length;
  const extraLines = selectedExtras.map(row => ({ label: `${row.title} × ${quantities[row.id]}`, amount: row.priceMinor * quantities[row.id] }));
  const basePrice = offer ? singleOrderBaseMinor(offer, Number(draft.area)) : null;
  let quote = { positions: [] as Array<{ label: string; amount: number }>, subtotal: (basePrice ?? 0) + extrasTotal, discountMinor: 0, total: (basePrice ?? 0) + extrasTotal, discountPercent: 0 };
  let quoteError = "";
  try { quote = orderQuote(basePrice ?? 0, extraLines, positions, discount); }
  catch (failure) { quoteError = (failure as Error).message; }
  const suggested = offer?.configuration?.areaTiers?.find(tier => Number(draft.area) >= tier.minSquareMeters && (tier.maxSquareMeters === null || Number(draft.area) <= tier.maxSquareMeters))?.workers;
  const loading = clients.loading || offers.loading || employees.loading;
  const loadError = clients.error || offers.error || employees.error;
  function suggestedEnd(selected: Offer | undefined, area: string, start: string) {
    const size = Number(area);
    const config = selected?.configuration;
    const tier = config?.areaTiers?.find(row => size >= row.minSquareMeters && (row.maxSquareMeters === null || size <= row.maxSquareMeters));
    const minutes = tier && config?.durationPer100SquareMetersMinutes
      ? Math.max(15, Math.ceil(size * config.durationPer100SquareMetersMinutes / (100 * tier.workers * 15)) * 15)
      : selected?.durationMinutes ?? 60;
    const end = minute(start) + minutes;
    return end < 1440 ? timeLabel(end) : "";
  }
  function change<K extends keyof typeof draft>(key: K, value: typeof draft[K]) {
    if (key === "end") endEdited.current = value !== "";
    const autoEnd = !endEdited.current;
    setDraft(previous => {
      const next = { ...previous, [key]: value };
      if (offer && (key === "area" || key === "start") && autoEnd) {
        next.end = suggestedEnd(offer, next.area, next.start);
      }
      return next;
    });
    setDirty(true); setError("");
  }
  function close() { if (!pending.current) { if (dirty) setConfirmClose(true); else onClose(); } }
  function selectOffer(id: string) {
    endEdited.current = false;
    const next = offers.data?.find(row => row.id === id);
    setDraft(previous => ({ ...previous, offerId: id, end: suggestedEnd(next, previous.area, previous.start) }));
    setQuantities({}); setDirty(true); setError("");
  }
  function validate() {
    if (!draft.clientId || !offer || offer.status === "archived") return "Wybierz klienta i usługę.";
    if (!/^\d{1,5}$/.test(draft.area) || Number(draft.area) < 1 || Number(draft.area) > 10000) return "Podaj powierzchnię od 1 do 10 000 m² w liczbach całkowitych.";
    if (basePrice === null) return "Powierzchnia nie mieści się w konfiguracji wybranej usługi lub przekracza dopuszczalną kwotę.";
    if (!validDate) return "Wybierz poprawną datę w latach 2000–2099.";
    if (!Number.isFinite(duration) || duration < 15) return "Wybierz godziny w tym samym dniu, z czasem trwania co najmniej 15 minut.";
    if (!hasAssignment) return "Wybierz pracownika do realizacji zamówienia.";
    if (employeeUnavailable) return "Przypisany pracownik jest niedostępny w tym terminie. Zmień termin lub przypisanie.";
    if (!address.trim() || address.trim().length > 420) return "Podaj dokładny adres (maksymalnie 420 znaków).";
    if (basePrice + extrasTotal > 10000000) return "Podaj poprawną kwotę; suma nie może przekroczyć 100 000 zł.";
    return "";
  }
  function next() {
    const message = validate(); setError(message);
    if (message) { setTab("details"); return; }
    setEmployeePicker(false);
    if (tab === "details") { setTab("extras"); return; }
    if (quoteError) { setError(quoteError); return; }
    setReview(true);
  }
  async function save() {
    if (pending.current) return;
    const message = validate(); if (message) { setError(message); setReview(false); setTab("details"); return; }
    if (quoteError) { setError(quoteError); return; }
    if (invoiceEnabled && (!invoice.company.trim() || !invoice.taxId.trim() || !invoice.address.trim())) { setError("Uzupełnij nazwę firmy, NIP i adres do faktury."); return; }
    const notes = draft.notes.trim();
    pending.current = true; setBusy(true); setError("");
    try { const job = await providerApi<Job>("jobs", "POST", { clientId: draft.clientId, offerId, employeeIds: draft.employeeIds, date: orderDate, startMinute, durationMinutes: duration, priceMinor: quote.total, address: address.trim(), status: "scheduled", notes,
      details: { offerRevision: offer!.revision, areaSquareMeters: Number(draft.area), quantities: Object.fromEntries(selectedExtras.map(row => [row.id, quantities[row.id]])), positions, discount, invoice: invoiceEnabled ? { companyName: invoice.company.trim(), taxId: invoice.taxId.trim(), address: invoice.address.trim() } : null } }); setDirty(false); onSaved(job); }
    catch (failure) { setError((failure as Error).message); if (failure instanceof ApiError && failure.status === 409) { offers.reload(); setReview(false); setTab("details"); } }
    finally { pending.current = false; setBusy(false); }
  }
  if (extrasPicker) return <ProviderOrderExtrasPicker extras={extras} quantities={quantities}
    onClose={() => setExtrasPicker(false)}
    onSave={value => { setQuantities(value); setDirty(true); setError(""); setExtrasPicker(false); }} />;

  return <ProviderModal className={`single-order-modal${!confirmClose && review ? " is-summary" : !confirmClose && tab === "extras" ? " is-continuation" : ""}`} titleId="single-order-title" descriptionId="single-order-description" onClose={close}>
    <div className="single-order-heading"><h2 id="single-order-title">{confirmClose ? "Odrzucić zmiany?" : review ? "Dodaj zamówienie - podsumowanie" : "Dodaj zamówienie jednosesyjne"}</h2><p id="single-order-description">{confirmClose ? "Niezapisane zmiany zostaną utracone." : review ? "Sprawdź, czy wszystko się zgadza i dodaj zamówienie do kalendarza" : "Wypełnij pola, aby dodać zamówienie spoza Clingo."}</p></div>
    {confirmClose ? <div className="single-order-actions"><button type="button" onClick={() => setConfirmClose(false)}>Wróć</button><button type="button" className="is-primary" onClick={onClose}>Odrzuć zmiany</button></div> : loading || loadError ? <div className="provider-state" role={loadError ? "alert" : "status"}>{loading ? "Wczytywanie klientów, usług i pracowników…" : <><p>{loadError}</p><button type="button" onClick={() => { clients.reload(); offers.reload(); employees.reload(); }}>Spróbuj ponownie</button></>}</div> : !clients.data?.length || !offers.data?.some(row => row.status !== "archived") ? <div className="provider-state"><p>Dodaj klienta i usługę, aby utworzyć zamówienie.</p><Link href="/clients">Dodaj klienta</Link><br /><Link href="/services">Dodaj usługę</Link></div> : <>
      {review ? <SingleOrderSummary lines={[{ label: "Dojazd", amount: 0 }, { label: `Powierzchnia (${draft.area}m²)`, amount: basePrice ?? 0 }, ...extraLines, ...quote.positions]} total={quote.total} discount={discount} discountMinor={quote.discountMinor} discountPercent={quote.discountPercent} onDiscount={value => { setDiscount(value); setDirty(true); setError(""); }} invoice={invoice} invoiceEnabled={invoiceEnabled} onInvoiceEnabled={value => { setInvoiceEnabled(value); setDirty(true); setError(""); }} onInvoice={value => { setInvoice(value); setDirty(true); setError(""); }} busy={busy} /> : <>
        <div className="single-order-tabs" role="tablist" aria-label="Dane zamówienia"><button id="single-details-tab" type="button" role="tab" aria-selected={tab === "details"} aria-controls="single-details" onClick={() => setTab("details")}>Szczegóły</button><button id="single-extras-tab" type="button" role="tab" aria-selected={tab === "extras"} aria-controls="single-extras" onClick={() => setTab("extras")}>Usługi dodatkowe<span>{extraCount}</span></button></div>
        {tab === "details" ? <div className="single-order-details" role="tabpanel" id="single-details" aria-labelledby="single-details-tab">
          <div className="single-order-row"><label className="single-order-client single-order-control"><span className="single-order-client-icon"><img src={asset("client.svg")} alt="" /></span><span className="single-order-select-text">{client?.name || "Wybierz Klienta"}</span><img src={asset("next.svg")} alt="" /><select aria-label="Klient" value={draft.clientId} onChange={event => { change("clientId", event.target.value); setAddressEdited(false); }}><option value="">Wybierz Klienta</option>{clients.data.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label><label className="single-order-control single-order-area"><input aria-label="Powierzchnia w m²" type="number" min={1} max={100000} value={draft.area} onChange={event => change("area", event.target.value)} /><span>m²</span><img src={asset("area.svg")} alt="" /></label></div>
          <div className="single-order-row"><label className="single-order-control single-order-service"><span className="single-order-select-text">{offer?.title || "Wybierz usługę"}</span><img src={asset("next.svg")} alt="" /><select aria-label="Usługa" value={draft.offerId} onChange={event => selectOffer(event.target.value)}><option value="">Wybierz usługę</option>{offers.data?.filter(row => row.status !== "archived").map(row => <option key={row.id} value={row.id}>{row.title}</option>)}</select></label><div className="single-order-control single-order-frequency">Jednorazowa<img src={asset("frequency.svg")} alt="" /></div></div>
          <div className="single-order-datetime">
            <DatePicker value={draft.date} onChange={day => change("date", day)}
              min="2000-01-01" max="2099-12-31" triggerClassName="single-order-control single-order-date"
              label={<><span className="sr-only">Data zamówienia: </span><span>{new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(draft.date + "T12:00:00Z"))}</span><img src={asset("calendar.svg")} alt="" /></>} />
            <div className="single-order-time-range"><TimePicker label="Godzina rozpoczęcia" value={draft.start} onChange={value => change("start", value)} required className="single-order-hour-picker" /><div className="single-order-duration"><span>{Number.isFinite(duration) && duration >= 0 ? durationLabel(duration) : "—"}</span><img src={asset("arrow.svg")} alt="" /></div><TimePicker label="Godzina zakończenia" value={draft.end} onChange={value => change("end", value)} required className="single-order-hour-picker" /></div></div>
          <label className="single-order-control single-order-address"><img src={asset("location.png")} width="17" height="17" alt="" /><input aria-label="Dokładny adres lokalizacji objętej usługą" placeholder="Dokładny adres lokalizacji objętej usługą" maxLength={420} value={address} onChange={event => { setAddressEdited(true); change("address", event.target.value); }} /></label>
          <div className="single-order-staff">
            <div className="single-order-staff-heading">
              <button type="button" className="single-order-add-employee" aria-expanded={employeePicker} onClick={() => {
                if (!employeePicker) setAvailability(null);
                setEmployeePicker(!employeePicker);
              }}>Dodaj pracownika<img src={asset("plus.svg")} alt="" /></button>
              <span>Sugerowani pracownicy: {suggested ?? "—"}</span>
            </div>
            {employeePicker && <div className="single-order-employee-picker">
              <label>Pracownik<select aria-label="Dodaj pracownika do zamówienia" value="" onChange={event => {
                if (event.target.value) change("employeeIds", [...draft.employeeIds, event.target.value]);
                setEmployeePicker(false);
              }}>
                <option value="">Wybierz pracownika</option>
                {employees.data?.filter(row => !draft.employeeIds.includes(row.id)).map(row => <option key={row.id} value={row.id} disabled={!availableIds?.includes(row.id)}>
                  {row.name}{availableIds && !availableIds.includes(row.id) ? " — niedostępny" : ""}
                </option>)}
              </select></label>
              {!employees.data?.length ? <Link href="/employees/add">Dodaj pracownika do firmy</Link>
                : !availabilityKey ? <p>Wybierz usługę, datę i godziny zlecenia.</p>
                : availabilityError ? <p role="alert">{availabilityError}</p>
                : !availableIds ? <p role="status">Sprawdzamy dostępność pracowników…</p>
                : !availableIds.length && <p>Brak dostępnych pracowników. Sprawdź grafik, kategorię usługi, nieobecności i przerwy między zleceniami.</p>}
            </div>}
            {assignedEmployees.length ? assignedEmployees.map(employee => <div className="single-order-assigned" key={employee.id}>
              <span>{employee.name}{availableIds && !availableIds.includes(employee.id) ? " - niedostępny w tym terminie" : ""}</span>
              <button type="button" aria-label={`Usuń przypisanie: ${employee.name}`} onClick={() => change("employeeIds", draft.employeeIds.filter(id => id !== employee.id))}>Usuń przypisanie</button>
            </div>)
              : <div className="single-order-empty"><img src={asset("empty-employees.png")} width="100" height="85" alt="" /><span>Przypisz pracowników</span></div>}
          </div>
        </div> : <SingleOrderExtras onOpenPicker={() => setExtrasPicker(true)} extras={extras} quantities={quantities} onQuantity={(id, count) => { setQuantities(previous => ({ ...previous, [id]: count })); setDirty(true); setError(""); }} positions={positions} onPositions={rows => { setPositions(rows); setDirty(true); setError(""); }} />}
      </>}
      {(error || review && quoteError) && <p className="single-order-error" role="alert">{error || quoteError}</p>}
      <div className="single-order-actions"><button type="button" disabled={busy} onClick={review ? () => { setReview(false); setTab("extras"); setError(""); } : close}>{review ? "Cofnij" : "Anuluj"}</button><button type="button" className="is-primary" disabled={busy} onClick={review ? save : next}>{busy ? "Zapisywanie…" : review ? "Dodaj zamówienie" : "Dalej"}</button></div>
    </>}
  </ProviderModal>;
}
