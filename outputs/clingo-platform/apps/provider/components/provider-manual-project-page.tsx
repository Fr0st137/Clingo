"use client";

import "../app/manual-project.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { manualMoney, manualProjectPricing } from "../../api/src/provider/manual-project-pricing";
import { projectBalance } from "../../api/src/provider/project-work";
import { localDuration } from "../../api/src/dashboard/booking-time";
import { ApiError, providerApi, initials, type Employee } from "../lib/provider-client";
import { offerCategories, offerPrice, minorInput, type Offer } from "../lib/provider-offers";
import { timeLabel, type Job } from "../lib/provider-jobs";
import { clearManualProject, readManualProject, storeManualProject, type ManualProjectDraft, type MultiOrderDetailsDraft } from "../lib/provider-manual-project";
import { projectHref, workLabel, type Project, type ProjectSession } from "../lib/provider-projects";
import { parseDay, shiftDate, weekDates, warsawToday } from "../lib/provider-schedule";
import { ProviderShell } from "./provider-shell";
import { ProviderModal } from "./provider-modal";
import { ProviderMultiOrderEditor } from "./provider-multi-order-editor";
import { ProviderOrderExtrasPicker } from "./provider-order-extras-picker";
import { ProjectSessionFields } from "./provider-project-editor";
import { useProvider } from "./provider-session";
import { SettingsLoadState, useSettingsResource, useUnsavedSettings } from "./provider-settings-state";
import { ProviderProjectNotesDialog } from "./provider-project-notes-dialog";
import { legacyProjectNotes, projectNotesSummary } from "../../api/src/provider/project-notes.types";
import { ProviderOrderHistoryDialog } from "./provider-order-history-dialog";
import { manualHistoryChanges } from "../lib/provider-manual-history";

type Client = { id: string; canChat: boolean; name: string; phone: string; email: string; street: string; postalCode: string; city: string; notes: string };
const sharedAssets: Record<string, string> = { "back.svg": "analytics/angle.svg", "cancel.svg": "orders/details/cancel.svg", "chat.svg": "clients/chat-design.svg", "discount-plus.svg": "orders/single/discount-plus.svg", "empty-employees.png": "clients/empty-orders-design.png", "info.svg": "services/editor/info-addons.svg", "location.svg": "orders/details/map.svg", "maps.png": "orders/details/maps.png", "minus.svg": "orders/single/minus.svg", "next-week.svg": "calendar/angle.svg" };
const asset = (file: string) => `/figma-assets/${sharedAssets[file] ?? `orders/planner/${file}`}`;
const dayNames = ["PON", "WT", "ŚR", "CZW", "PT", "SOB", "ND"];
const rowHeight = 70.4545;
const dated = (date: string) => new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: "short", timeZone: "UTC" }).format(parseDay(date));

function ManualProjectContent() {
  const context = useProvider(), accountId = context?.account?.id, router = useRouter();
  const clients = useSettingsResource<Client[]>("clients"), offers = useSettingsResource<Offer[]>("services"), employees = useSettingsResource<Employee[]>("employees"), jobs = useSettingsResource<Job[]>("jobs");
  const [draft, setDraft] = useState<ManualProjectDraft | null>(null), [loaded, setLoaded] = useState(false), [saved, setSaved] = useState(false);
  const [week, setWeek] = useState(warsawToday), [tab, setTab] = useState<"details" | "extras">("details");
  const [dialog, setDialog] = useState<"details" | "extras" | "price" | "notes" | "comments" | "history" | "discard" | null>(null);
  const [editing, setEditing] = useState<ProjectSession | null>(null), [sessionError, setSessionError] = useState("");
  const [error, setError] = useState(""), [busy, setBusy] = useState(false), [under, setUnder] = useState(false), [over, setOver] = useState(false), [understaffed, setUnderstaffed] = useState(false);
  const [priceDraft, setPriceDraft] = useState("");
  const [conflict, setConflict] = useState(false);
  const pending = useRef(false);
  useEffect(() => { if (accountId) { const initial = readManualProject(accountId); setDraft(initial); if (initial) setWeek(initial.date); setLoaded(true); } }, [accountId]);
  useEffect(() => { if (accountId && draft && !saved) { try { storeManualProject(accountId, draft); } catch { setError("Nie udało się zachować formularza w tej karcie. Sprawdź ustawienia przeglądarki."); } } }, [accountId, draft, saved]);
  useUnsavedSettings(!!draft && !saved);
  const client = clients.data?.find(row => row.id === draft?.clientId), offer = offers.data?.find(row => row.id === draft?.offerId);
  let quote: ReturnType<typeof manualProjectPricing> | null = null, quoteError = "";
  if (draft && offer) { try { quote = manualProjectPricing(offer.configuration, { ...draft, areaSquareMeters: Number(draft.area.replace(",", ".")) }); } catch (failure) { quoteError = (failure as Error).message; } }
  const rows = draft?.sessions ?? [], days = weekDates(week), buffer = offer?.configuration?.bufferEnabled ? offer.configuration.bufferMinutes : 0;
  const balance = quote ? projectBalance(quote.estimate.requiredWorkMinutes, rows.map(row => ({ durationMinutes: localDuration(row.date, row.startMinute, row.endMinute), workers: row.employeeIds.length }))) : null;
  const people = [...new Map(rows.flatMap(row => row.employees).map(row => [row.id, row])).values()];
  const count = quote ? quote.extras.reduce((sum, row) => sum + row.quantity, 0) + quote.positions.length : 0;
  const loading = !loaded || clients.loading || offers.loading || employees.loading || jobs.loading;
  const loadError = clients.error || offers.error || employees.error || jobs.error;
  function change(patch: Partial<ManualProjectDraft>, event?: string) {
    setDraft(previous => {
      if (!previous) return previous;
      const next = { ...previous, ...patch }, changes = manualHistoryChanges(previous, next, offers.data ?? [], clients.data ?? []);
      const at = new Date().toISOString();
      if (!changes.length && event && Object.entries(patch).some(([key, value]) => JSON.stringify(previous[key as keyof ManualProjectDraft]) !== JSON.stringify(value))) changes.push({ type: event, before: "Szczegóły nie są przechowywane w historii", after: "Zmiana zapisana" });
      return { ...next, changeHistory: changes.length ? [...(previous.changeHistory ?? []), { at, changes }].slice(-100) : previous.changeHistory };
    });
    setUnder(false); setOver(false); setUnderstaffed(false); setError("");
  }
  function openSession(date = week, minute = 540) {
    if (rows.length >= 186) { setError("Możesz zaplanować maksymalnie 186 sesji."); return; }
    setEditing({ id: crypto.randomUUID(), date, startMinute: minute, endMinute: Math.min(1440, minute + 60), durationMinutes: 60, employeeIds: [], employees: [], workers: 0, priceMinor: 0, state: "future" }); setSessionError("");
  }
  function saveSession() {
    if (!editing) return;
    let duration: number;
    try { duration = localDuration(editing.date, editing.startMinute, editing.endMinute); } catch { setSessionError("Wybierz poprawny dzień i godziny sesji."); return; }
    if (!Number.isFinite(duration) || duration < 15 || !editing.employeeIds.length) { setSessionError("Wybierz poprawny termin, co najmniej 15 minut i co najmniej jednego dostępnego pracownika."); return; }
    if (rows.some(row => row.id !== editing.id && row.date === editing.date && editing.startMinute < row.endMinute + buffer && row.startMinute < editing.endMinute + buffer)) { setSessionError("Sesje projektu nie mogą się nakładać. Zachowaj również bufor pomiędzy sesjami."); return; }
    const next = [...rows.filter(row => row.id !== editing.id), { ...editing, workers: editing.employeeIds.length, durationMinutes: duration }].sort((a, b) => a.date.localeCompare(b.date) || a.startMinute - b.startMinute);
    change({ sessions: next }, `Zapisano sesję ${dated(editing.date)}, ${timeLabel(editing.startMinute)}–${timeLabel(editing.endMinute)}.`); setWeek(editing.date); setEditing(null);
  }
  async function save() {
    if (pending.current || !draft || !quote || !offer || !balance || !accountId) return;
    if (rows.length < 2) { setError("Dodaj co najmniej dwie sesje z przypisanymi pracownikami."); return; }
    if (balance.state === "shortage" && !under || balance.state === "excess" && !over || rows.some(row => row.employeeIds.length < quote.estimate.estimatedWorkers) && !understaffed) { setError("Potwierdź bilans pracy i ewentualne zmniejszenie obsady przed zapisem."); return; }
    pending.current = true; setBusy(true); setError("");
    try {
      const project = await providerApi<Project>("multi-orders", "POST", { requestId: draft.requestId, clientId: draft.clientId, offerId: draft.offerId, offerRevision: draft.offerRevision, areaSquareMeters: Number(draft.area.replace(",", ".")), ...(draft.basePriceMinor === undefined ? {} : { basePriceMinor: draft.basePriceMinor }), address: draft.address, quantities: draft.quantities, positions: draft.positions, discount: draft.discount, notes: draft.notes,
        sessions: rows.map(({ id, date, startMinute, endMinute, employeeIds }) => ({ id, date, startMinute, endMinute, employeeIds })), confirmUnderplanned: under, confirmOverplanned: over, confirmUnderstaffing: understaffed,
        ...(draft.noteItems === undefined ? {} : { noteItems: draft.noteItems }), ...(draft.photos === undefined ? {} : { photos: draft.photos.map(({ id, dataUrl }) => ({ id, dataUrl })) }) });
      setSaved(true); clearManualProject(accountId); window.dispatchEvent(new Event("provider-bookings-changed")); window.dispatchEvent(new Event("provider-projects-changed")); router.replace(projectHref("manual", project.id));
    } catch (failure) { setError((failure as Error).message); setConflict(failure instanceof ApiError && failure.status === 409); } finally { pending.current = false; setBusy(false); }
  }
  async function refresh() {
    if (!offer || pending.current) return;
    pending.current = true; setBusy(true);
    try { const fresh = await providerApi<Offer>(`services/${offer.id}`); offers.setData(previous => (previous ?? []).map(row => row.id === fresh.id ? fresh : row)); change({ offerRevision: fresh.revision }); jobs.reload(); setConflict(false); }
    catch (failure) { setError((failure as Error).message); }
    finally { pending.current = false; setBusy(false); }
  }
  function updateDetails(details: MultiOrderDetailsDraft) {
    const selected = offers.data?.find(row => row.id === details.offerId);
    change({ ...details, offerRevision: selected?.revision ?? draft!.offerRevision, ...(details.offerId !== draft?.offerId ? { sessions: [], basePriceMinor: undefined } : {}) }, "Zmieniono szczegóły zamówienia."); setDialog(null);
  }
  if (loading || loadError) return <SettingsLoadState loading={loading} error={loadError} retry={() => { clients.reload(); offers.reload(); employees.reload(); jobs.reload(); }} />;
  if (!draft || !client || !offer) return <div className="provider-state"><h1>Rozpocznij nowe zlecenie wielosesyjne</h1><p>Wybierz klienta i usługę na liście zleceń.</p><Link className="settings-button" href="/orders">Przejdź do zleceń</Link></div>;
  const otherJobs = (jobs.data ?? []).filter(row => row.status === "scheduled" && days.includes(row.date));
  const intervals = [...otherJobs.map(row => ({ start: row.startMinute, end: row.startMinute + row.durationMinutes })), ...rows.filter(row => days.includes(row.date)).map(row => ({ start: row.startMinute, end: row.endMinute }))];
  const firstHour = Math.min(8, ...intervals.map(row => Math.floor(row.start / 60))), lastHour = Math.max(21, ...intervals.map(row => Math.ceil(row.end / 60)));
  const hours = Array.from({ length: lastHour - firstHour }, (_, index) => firstHour + index);
  const month = new Intl.DateTimeFormat("pl-PL", { month: "long", timeZone: "UTC" }).format(parseDay(days[0]));
  const weekLabel = days[0].slice(0, 7) === days[6].slice(0, 7) ? `${month.charAt(0).toUpperCase() + month.slice(1)} ${Number(days[0].slice(8))} – ${Number(days[6].slice(8))}` : `${dated(days[0])} – ${dated(days[6])}`;
  return <section className="manual-project" aria-label="Planowanie zlecenia wielosesyjnego">
    <div className="manual-project-top"><div><button type="button" className="manual-button" disabled={busy} onClick={() => setDialog("details")}><img className="manual-back-icon" src={asset("back.svg")} alt="" />Powrót</button><span className="manual-order-number">| Zamówienie własne</span><span className="manual-external-tag">Zewnętrzne</span></div><div><button type="button" className="manual-button is-red" disabled={busy} onClick={() => setDialog("discard")}>Anuluj<img src={asset("cancel.svg")} alt="" /></button><button type="button" className="manual-button is-primary" disabled={busy || !quote} onClick={() => void save()}>{busy ? "Zapisywanie…" : "Zapisz"}<img src={asset("save.svg")} alt="" /></button></div></div>
    {(error || quoteError) && <div className="provider-feedback is-error" role="alert">{error || quoteError}{(conflict || offer.revision !== draft.offerRevision) && <button type="button" className="settings-button" onClick={() => void refresh()}>Odśwież usługę i dostępność</button>}</div>}
    <div className="manual-project-layout"><aside className="manual-project-panel">
      <div className="manual-client"><div><h1>{client.name}</h1><a href={`tel:${client.phone.replace(/[^+\d]/g, "")}`}>{client.phone || "Brak numeru telefonu"}</a></div>{client.canChat && <a className="manual-client-chat" href={`/chat?client=${encodeURIComponent(client.id)}`} target="_blank" rel="noopener noreferrer" aria-label="Otwórz czat z klientem w nowej karcie"><img src={asset("chat.svg")} alt="" /></a>}</div>
      <div className="single-order-tabs manual-panel-tabs" role="tablist" aria-label="Dane planowanego zamówienia"><button type="button" role="tab" aria-selected={tab === "details"} onClick={() => setTab("details")}>Szczegóły</button><button type="button" role="tab" aria-selected={tab === "extras"} onClick={() => setTab("extras")}>Usługi dodatkowe<span>{count}</span></button></div>
      {tab === "details" ? <>
        <button type="button" className="manual-panel-card manual-service" onClick={() => setDialog("details")}><span><strong>{offer.title}</strong><small>{offerCategories.find(row => row.id === offer.category)?.detail ?? offer.category}</small></span><span className="manual-area">{draft.area} m²<img src={asset("area.svg")} alt="" /></span></button>
        <div className="manual-panel-card manual-address"><div><span>{draft.address.split(",")[0]}</span><span><img src={asset("location.svg")} alt="" />{draft.address.split(",").slice(1).join(",").trim() || client.city}</span></div><a className="manual-button" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(draft.address)}`} target="_blank" rel="noreferrer">Google Maps<img src={asset("maps.png")} width="17" height="17" alt="" /></a></div>
        <div className="manual-panel-card manual-price"><div><strong>{offerPrice(quote?.total ?? 0)}</strong><span>{offerPrice(quote ? quote.base / Number(draft.area) : offer.configuration.ratePerSquareMeterMinor)}/m²</span></div><button type="button" className="manual-button" onClick={() => { setPriceDraft(minorInput(quote?.base ?? 0)); setDialog("price"); }}>Rozlicz</button></div>
        <div className="manual-discount"><span>Dodaj rabat</span><div><button type="button" aria-label="Zmniejsz rabat" disabled={!quote?.discountPercent} onClick={() => change({ discount: { mode: "percent", value: String(Math.max(0, Math.floor(quote?.discountPercent ?? 0) - 1)) } })}><img src={asset("minus.svg")} alt="" /></button><span>{quote?.discountPercent ?? 0} %</span><button type="button" aria-label="Zwiększ rabat" disabled={(quote?.discountPercent ?? 0) >= 99} onClick={() => change({ discount: { mode: "percent", value: String(Math.min(99, Math.floor(quote?.discountPercent ?? 0) + 1)) } })}><img className="manual-discount-plus" src={asset("discount-plus.svg")} alt="" /></button></div><label><span>zł</span><input aria-label="Kwota rabatu w zł" inputMode="decimal" maxLength={9} value={draft.discount.mode === "amount" ? draft.discount.value : minorInput(quote?.discountMinor ?? 0)} onChange={event => change({ discount: { mode: "amount", value: event.target.value } })} /></label></div>
        <section className="manual-panel-card manual-work"><h2><img src={asset("work.svg")} alt="" />Przewidziany czas pracy<img src={asset("info.svg")} alt="" title="Zaplanowana praca to czas każdej sesji pomnożony przez jej obsadę." /></h2><div className="manual-work-progress" role="progressbar" aria-label="Pokrycie wymaganej pracy" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, balance?.percentage ?? 0)} aria-valuetext={`${balance?.percentage ?? 0}%`}><span style={{ width: `${Math.min(100, balance?.percentage ?? 0)}%` }} /><small>{balance?.percentage ?? 0}%</small></div><div className="manual-work-metrics"><p><span>Zaplanowane</span><strong>{workLabel(balance?.plannedMinutes ?? 0)}</strong></p><p className={balance?.remainingMinutes ? "has-shortage" : ""}><span>Pozostało</span><strong>{workLabel(balance?.remainingMinutes ?? 0)}</strong></p><p><span>Wymagane</span><strong>{workLabel(balance?.requiredMinutes ?? 0)}</strong></p></div></section>
        <section className="manual-panel-card manual-crew"><h2><img src={asset("crew.svg")} alt="" />Przypisani pracownicy</h2>{people.length ? <details><summary>Pełna lista ({people.length})<img src={asset("expand.svg")} alt="" /></summary>{people.map(person => <p key={person.id}><span className="manual-avatar">{initials(person.name)}</span>{person.name}</p>)}</details> : <><div className="manual-crew-empty"><img src={asset("empty-employees.png")} width="70" height="60" alt="" /><span>Brak pracowników</span></div><span className="manual-crew-empty-list"><img src={asset("expand.svg")} alt="" />Pełna lista</span></>}</section>
      </> : <div className="manual-extras-summary"><button type="button" className="manual-button is-primary" onClick={() => setDialog("extras")}>Dodaj usługę dodatkową</button>{quote?.extras.map(row => <p key={row.id}><span>{row.title} × {row.quantity}</span><strong>{offerPrice(row.amount)}</strong><button type="button" aria-label={`Usuń usługę: ${row.title}`} onClick={() => change({ quantities: { ...draft.quantities, [row.id]: 0 } })}>×</button></p>)}{quote?.positions.map((row, index) => <p key={index}><span>{row.title} × {row.quantity}</span><strong>{offerPrice(row.amount)}</strong></p>)}{count === 0 && <p>Brak wybranych usług dodatkowych.</p>}<button type="button" className="manual-button" onClick={() => setDialog("details")}>Edytuj dodatkowe pozycje</button></div>}
      {rows.length > 0 && balance?.state === "shortage" && <label className="project-warning"><input type="checkbox" checked={under} onChange={event => setUnder(event.target.checked)} />Potwierdzam realizację mimo brakujących {workLabel(balance.remainingMinutes)} na własne ryzyko.</label>}
      {rows.length > 0 && balance?.state === "excess" && <label className="project-warning"><input type="checkbox" checked={over} onChange={event => setOver(event.target.checked)} />Potwierdzam nadmiar zaplanowanej pracy: {workLabel(balance.excessMinutes)}.</label>}
      {rows.some(row => row.employeeIds.length < (quote?.estimate.estimatedWorkers ?? 1)) && <label className="project-warning"><input type="checkbox" checked={understaffed} onChange={event => setUnderstaffed(event.target.checked)} />Usługa jest przewidziana na {quote?.estimate.estimatedWorkers} osób. Potwierdzam realizację sesji z mniejszą obsadą.</label>}
      <div className="manual-notes-actions"><button type="button" onClick={() => setDialog("comments")}>Uwagi klienta<img src={asset("comments.svg")} alt="" /></button><button type="button" onClick={() => setDialog("notes")}>Notatki i zdjęcia<img src={asset("notes.svg")} alt="" /></button></div>
    </aside><div className="manual-project-calendar"><div className="manual-calendar-toolbar"><div className="manual-week"><button type="button" aria-label="Poprzedni tydzień" disabled={days[0] <= weekDates(warsawToday())[0]} onClick={() => setWeek(shiftDate(week, -7))}><img className="manual-previous-week" src={asset("previous-week.svg")} alt="" /></button><span>{weekLabel}</span><button type="button" aria-label="Następny tydzień" onClick={() => setWeek(shiftDate(week, 7))}><img className="manual-next-week" src={asset("next-week.svg")} alt="" /></button></div><div className="manual-calendar-tools"><span className="manual-session-count"><img src={asset("sessions.svg")} alt="" />Sesje {rows.length}</span><span className="manual-legend"><i />Sesje projektu</span><span className="manual-legend is-other"><i />Inne zamówienia</span><button type="button" className="manual-button" onClick={() => setDialog("history")}>Historia zmian<img className="manual-history-icon" src={asset("history.svg")} alt="" /></button><button type="button" className="manual-button is-blue" disabled={busy} onClick={() => openSession(days.find(day => day > warsawToday()) ?? shiftDate(warsawToday(), 1))}>Dodaj sesje<img src={asset("add-session.svg")} alt="" /></button></div></div>
      <div className="manual-calendar-scroll"><div className="manual-calendar-grid"><div className="manual-time-column"><div className="manual-calendar-corner" />{hours.map(hour => <div className="manual-hour" key={hour}>{hour}:00</div>)}</div><div className="manual-days">{days.map((day, index) => {
        const freeDay = !(employees.data ?? []).some(person => person.services.includes(offer.category) && person.schedule.some(shift => shift.day === parseDay(day).getUTCDay() && shift.enabled));
        return <div className={`manual-day${freeDay ? " is-off" : ""}`} key={day}><header><span>{dayNames[index]}</span><strong>{Number(day.slice(8))}</strong></header><div className="manual-day-hours" style={{ height: hours.length * rowHeight }}>{hours.map(hour => <button type="button" key={hour} className="manual-hour-cell" aria-label={`Dodaj sesję ${day} o ${hour}:00`} onClick={() => openSession(day, hour * 60)} />)}{freeDay && <span className="manual-day-off">Dzień wolny</span>}
          {otherJobs.filter(row => row.date === day).map(job => <article className={`manual-calendar-event is-other${job.durationMinutes <= 120 ? " is-compact" : ""}${job.durationMinutes <= 60 ? " is-short" : ""}`} key={job.id} style={{ top: (job.startMinute - firstHour * 60) / 60 * rowHeight + 5, height: Math.max(8, job.durationMinutes / 60 * rowHeight - 10) }} title={`${job.clientName}: ${timeLabel(job.startMinute)}–${timeLabel(job.startMinute + job.durationMinutes)}`}><strong>{job.clientName}</strong><span>{timeLabel(job.startMinute)} – {timeLabel(job.startMinute + job.durationMinutes)}</span><small>{workLabel(job.durationMinutes)}</small><div>{(job.employeeIds ?? (job.employeeId ? [job.employeeId] : [])).map(id => <span className="manual-avatar" key={id}>{initials(employees.data?.find(person => person.id === id)?.name ?? job.employeeName)}</span>)}</div></article>)}
          {rows.filter(row => row.date === day).map((row, rowIndex) => <button type="button" className={`manual-calendar-event is-project${row.durationMinutes <= 120 ? " is-compact" : ""}${row.durationMinutes <= 60 ? " is-short" : ""}`} key={row.id} style={{ top: (row.startMinute - firstHour * 60) / 60 * rowHeight + 5, height: Math.max(8, row.durationMinutes / 60 * rowHeight - 10) }} onClick={() => { setEditing(structuredClone(row)); setSessionError(""); }} aria-label={`Edytuj sesję ${day} ${timeLabel(row.startMinute)}`}><strong>Sesja {rows.indexOf(row) + 1}</strong><span>{timeLabel(row.startMinute)} – {timeLabel(row.endMinute)}</span><small>{workLabel(row.durationMinutes)}</small><div>{row.employees.map(person => <span key={person.id} className="manual-avatar" title={person.name}>{initials(person.name)}</span>)}</div></button>)}
        </div></div>;
      })}</div></div></div>
    </div></div>
    {dialog === "details" && <ProviderMultiOrderEditor initialDraft={draft} date={draft.date} onClose={() => setDialog(null)} onContinue={updateDetails} />}
    {dialog === "extras" && <ProviderOrderExtrasPicker extras={offer.configuration.addOns} quantities={draft.quantities} onClose={() => setDialog(null)} onSave={quantities => { change({ quantities }, "Zmieniono usługi dodatkowe."); setDialog(null); }} />}
    {editing && <ProviderModal className="project-editor" titleId="manual-session-title" onClose={() => setEditing(null)}><header className="project-editor-heading"><h2 id="manual-session-title">{rows.some(row => row.id === editing.id) ? "Edytuj sesję" : "Dodaj sesję"}</h2></header><ProjectSessionFields row={editing} index={Math.max(0, rows.findIndex(row => row.id === editing.id))} project={{ source: "manual", id: draft.requestId, revision: 1, canEdit: true, bufferMinutes: buffer }} all={[...rows.filter(row => row.id !== editing.id), editing]} createOfferId={offer.id} disabled={busy} onChange={patch => setEditing(previous => previous ? { ...previous, ...patch } : previous)} onRemove={() => { change({ sessions: rows.filter(row => row.id !== editing.id) }, "Usunięto sesję."); setEditing(null); }} />{sessionError && <p role="alert" className="provider-feedback is-error">{sessionError}</p>}<div className="project-editor-actions"><button type="button" className="settings-button" onClick={() => setEditing(null)}>Anuluj</button><button type="button" className="employee-save-button" onClick={saveSession}>Zapisz sesję</button></div></ProviderModal>}
    {dialog === "price" && <ProviderModal className="manual-price-dialog" titleId="manual-price-title" onClose={() => setDialog(null)}><h2 id="manual-price-title">Wycena zamówienia</h2><label>Cena usługi podstawowej (zł)<input aria-label="Cena usługi podstawowej (zł)" inputMode="decimal" maxLength={9} value={priceDraft} onChange={event => setPriceDraft(event.target.value)} /></label><p>Usługi dodatkowe: {offerPrice(quote ? quote.subtotal - quote.base : 0)}</p><p>Rabat: {offerPrice(quote?.discountMinor ?? 0)}</p><p>Suma: <strong>{offerPrice(quote?.total ?? 0)}</strong></p><div className="settings-live-actions"><button type="button" className="settings-button" onClick={() => setDialog(null)}>Anuluj</button><button type="button" className="employee-save-button" onClick={() => { try { const basePriceMinor = manualMoney(priceDraft); manualProjectPricing(offer.configuration, { ...draft, basePriceMinor, areaSquareMeters: Number(draft.area) }); change({ basePriceMinor }, "Zmieniono uzgodnioną cenę."); setDialog(null); } catch (failure) { setError((failure as Error).message); } }}>Zapisz cenę</button></div>{error && <p role="alert">{error}</p>}</ProviderModal>}
    {dialog === "notes" && <ProviderProjectNotesDialog value={{ noteItems: draft.noteItems ?? legacyProjectNotes(draft.notes, draft.requestId), photos: draft.photos ?? [] }} onClose={() => setDialog(null)} onChange={next => { const patch = { ...next, notes: projectNotesSummary(next.noteItems) }; try { storeManualProject(accountId!, { ...draft, ...patch }); } catch { throw new Error("Brak miejsca na zdjęcia w tej karcie. Usuń część zdjęć lub wybierz mniejsze pliki."); } change(patch, "Zmieniono notatki i zdjęcia projektu."); }} />}
    {dialog === "comments" && <ProviderModal titleId="manual-comments-title" onClose={() => setDialog(null)}><h2 id="manual-comments-title">Kontakt i uwagi klienta</h2><p>{client.name}</p>{client.phone && <p><a href={`tel:${client.phone.replace(/[^+\d]/g, "")}`}>{client.phone}</a></p>}{client.email && <p><a href={`mailto:${client.email}`}>{client.email}</a></p>}<p>{client.notes || "Brak uwag w kartotece klienta."}</p></ProviderModal>}
    {dialog === "history" && <ProviderOrderHistoryDialog onClose={() => setDialog(null)} entries={[...draft.history.map(entry => { const [at, ...text] = entry.split("|"); return { at, changes: [{ type: text.join("|"), before: "Brak zapisanych wcześniejszych wartości", after: "Zmiana zapisana" }] }; }), ...(draft.changeHistory ?? [])]} />}
    {dialog === "discard" && <ProviderModal titleId="manual-discard-title" onClose={() => setDialog(null)}><h2 id="manual-discard-title">Odrzucić nowe zamówienie?</h2><p>Niezapisany harmonogram i dane formularza zostaną utracone.</p><div className="settings-live-actions"><button type="button" className="settings-button" onClick={() => setDialog(null)}>Wróć do planowania</button><button type="button" className="employee-save-button" onClick={() => { setSaved(true); clearManualProject(accountId!); router.replace("/orders"); }}>Odrzuć zamówienie</button></div></ProviderModal>}
  </section>;
}
export function ProviderManualProjectPage() { return <ProviderShell active="Zlecenia" live figmaNode="6454:14923"><ManualProjectContent /></ProviderShell>; }
