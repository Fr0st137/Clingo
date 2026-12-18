import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";
import { AuthService, objectInput } from "../auth/auth.service";
import { ProviderAccountEntity, ProviderEmployeeEntity, ProviderMembershipEntity } from "./provider.entity";
import { ProviderClientEntity } from "./provider-clients.entity";
import { ProviderOfferEntity } from "./provider-offers.entity";
import { ProviderJobEntity } from "./provider-jobs.entity";
import { jobInput } from "./provider-jobs.input";
import { ProviderBookingsService } from "./provider-bookings.service";
import { accountBookings, bookingJobs } from "../dashboard/booking-bridge";
import { freeEmployees, loadStaffing } from "../dashboard/staffing";
import { ProviderProfileEntity } from "../dashboard/provider-profile.entity";
import { warsawDate } from "../dashboard/booking";
import { ProviderMultiOrderEntity } from "./provider-multi-orders.entity";
import { createManualOrderDetails, legacyManualOrderDetails, manualOrderDetailsView } from "./manual-order-details";

import { projectInterval } from "./project-plan";

export function jobView(row: ProviderJobEntity, completion?: import("./project-completion").ProjectCompletion) {
  const employees=row.employees??(row.employeeId?[{id:row.employeeId,name:row.employeeName}]:[]);
  const employeeName=employees.map(employee=>employee.name).join(", ")||row.employeeName;
  const details = row.multiOrderId ? null : row.orderDetails ?? legacyManualOrderDetails(row.notes, row.priceMinor);
  return { id: row.id, clientId: row.clientId, offerId: row.offerId, employeeId: row.employeeId, employees, employeeIds:employees.map(row=>row.id), date: row.date, startMinute: row.startMinute, durationMinutes: row.durationMinutes, priceMinor: row.priceMinor, status: row.status, notes: row.notes, clientName: row.clientName, clientPhone: row.clientPhone, clientEmail: row.clientEmail, address: row.address, serviceTitle: row.serviceTitle, employeeName, multiOrderId: row.multiOrderId, sessionIndex: row.sessionIndex, sessionCount: row.sessionCount, revision: row.revision,projectCompletedAt:completion?.at,releasedByCompletion:completion?.releasedSessionIds.includes(row.projectSessionId??row.id)??false,
    ...(details ? manualOrderDetailsView(details, row.priceMinor, row.durationMinutes) : {}) };
}
@Injectable()
export class ProviderJobsService {
  constructor(private readonly auth: AuthService,
    @InjectRepository(ProviderMembershipEntity) private readonly memberships: Repository<ProviderMembershipEntity>,
    @InjectRepository(ProviderJobEntity) private readonly jobs: Repository<ProviderJobEntity>,
    private readonly bookings: ProviderBookingsService) {}
  private async accountId(authorization?: string) {
    const user = await this.auth.sessionUser(authorization);
    const membership = await this.memberships.findOneBy({ userId: user.id });
    if (!membership || !["owner", "admin"].includes(membership.role)) throw new ForbiddenException("Brak uprawnień do zleceń działalności.");
    return membership.accountId;
  }
  async list(authorization?: string) {
    const accountId = await this.accountId(authorization);
    const [jobs, bookings] = await Promise.all([this.jobs.find({ where: { accountId }, order: { date: "ASC", startMinute: "ASC", id: "ASC" } }), this.bookings.forAccount(accountId)]);
    const ids=[...new Set(jobs.flatMap(row=>row.multiOrderId?[row.multiOrderId]:[]))];
    const projects=ids.length?await this.jobs.manager.find(ProviderMultiOrderEntity,{where:{accountId,id:In(ids)}}):[];
    return [...jobs.map(row=>jobView(row,projects.find(project=>project.id===row.multiOrderId)?.projectData?.completion)), ...bookings].sort((a, b) => a.date.localeCompare(b.date) || a.startMinute - b.startMinute || a.id.localeCompare(b.id));
  }
  async get(authorization: string | undefined, id: string) {
    const accountId = await this.accountId(authorization);
    const job = await this.jobs.findOneBy({ id, accountId });
    if (!job) throw new NotFoundException("Nie znaleziono zlecenia.");
    const project=job.multiOrderId?await this.jobs.manager.findOneBy(ProviderMultiOrderEntity,{id:job.multiOrderId,accountId}):null;
    return jobView(job,project?.projectData?.completion);
  }
  private async availableEmployees(manager: Repository<ProviderJobEntity>["manager"], accountId: string, offer: ProviderOfferEntity, date: string, startMinute: number, durationMinutes: number, jobId?: string) {
    const staff = await loadStaffing(manager, { accountId, id: "manual" } as ProviderProfileEntity, { jobId, skipUnassignedManualJobs: true });
    if (!staff) return [];
    staff.category = offer.category;
    const start = warsawDate(date, `${String(Math.floor(startMinute / 60)).padStart(2, "0")}:${String(startMinute % 60).padStart(2, "0")}`);
    const buffer = offer.configuration?.bufferEnabled ? offer.configuration.bufferMinutes : 0;
    return freeEmployees(staff, start, new Date(+start + durationMinutes * 60_000), buffer);
  }
  async availability(authorization: string | undefined, value: unknown) {
    const accountId = await this.accountId(authorization);
    const input = objectInput(value);
    if (typeof input.offerId !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(input.offerId)) throw new BadRequestException("Wybierz usługę.");
    projectInterval(input);
    const offer = await this.jobs.manager.findOneBy(ProviderOfferEntity, { id: input.offerId, accountId });
    if (!offer || offer.status === "archived") throw new BadRequestException("Usługa nie jest dostępna w Twojej działalności.");
    return { available: await this.availableEmployees(this.jobs.manager, accountId, offer, input.date as string, Number(input.startMinute), Number(input.endMinute) - Number(input.startMinute)) };
  }
  async save(authorization: string | undefined, value: unknown, id?: string) {
    const accountId = await this.accountId(authorization);
    return this.jobs.manager.transaction(async manager => {
      // A database row lock serializes every create/edit for this account, including
      // changes of employee/date. The overlap check and write cannot race.
      const account = await manager.findOne(ProviderAccountEntity, { where: { id: accountId }, lock: { mode: "pessimistic_write" } });
      if (!account) throw new NotFoundException("Nie znaleziono działalności.");
      const existing = id ? await manager.findOneBy(ProviderJobEntity, { id, accountId }) : null;
      if (id && !existing) throw new NotFoundException("Nie znaleziono zlecenia.");
      const { revision, details, employeeIds, ...input } = jobInput(value, !!id, !!existing?.multiOrderId);
      if (existing && existing.revision !== revision) throw new ConflictException("Zlecenie zmieniło się w innym oknie. Wczytaj aktualną wersję przed zapisem.");
      if (existing?.multiOrderId) {
        const fields = ["clientId","offerId","employeeId","date","startMinute","durationMinutes","priceMinor"] as const;
        const startedAt = warsawDate(existing.date, `${String(Math.floor(existing.startMinute / 60)).padStart(2,"0")}:${String(existing.startMinute % 60).padStart(2,"0")}`);
        const completed = existing.status === "scheduled" && input.status === "completed" && +startedAt + existing.durationMinutes * 60000 <= Date.now();
        if (fields.some(key => input[key] !== existing[key]) || input.address !== undefined && input.address !== existing.address || input.status !== existing.status && !completed) throw new BadRequestException("Edytuj tę sesję z poziomu projektu, aby przeliczyć bilans roboczogodzin.");
        existing.notes = input.notes; existing.status = input.status; existing.revision++;
        await manager.increment(ProviderMultiOrderEntity, {id:existing.multiOrderId,accountId}, "revision", 1);
        const project=await manager.findOneBy(ProviderMultiOrderEntity,{id:existing.multiOrderId,accountId});
        return jobView(await manager.save(ProviderJobEntity, existing),project?.projectData?.completion);
      }
      const client = await manager.findOneBy(ProviderClientEntity, { id: input.clientId, accountId });
      const offer = await manager.findOneBy(ProviderOfferEntity, { id: input.offerId, accountId });
      const selectedIds = employeeIds ?? (input.employeeId && input.employeeId === existing?.employeeId && existing.employees?.length
        ? existing.employees.map(employee => employee.id) : input.employeeId ? [input.employeeId] : []);
      const selected = await Promise.all(selectedIds.map(employeeId => manager.findOneBy(ProviderEmployeeEntity, { id: employeeId, accountId })));
      const employees = selected.flatMap(employee => employee ? [{ id: employee.id, name: employee.name }] : []);
      if (!client || !offer || employees.length !== selectedIds.length) throw new BadRequestException("Wybrany klient, usługa lub pracownik nie jest dostępny w Twojej działalności. Odśwież listę.");
      if (offer.status === "archived" && existing?.offerId !== offer.id) throw new BadRequestException("Przywróć usługę z archiwum przed utworzeniem zlecenia.");
      // Save a quote snapshot, so later catalogue edits and note/status updates
      // cannot silently change the agreed order parameters or prices.
      let orderDetails = existing?.orderDetails ?? (existing ? legacyManualOrderDetails(existing.notes, existing.priceMinor) : null);
      if (details) {
        if (offer.revision !== details.offerRevision) throw new ConflictException("Konfiguracja usługi zmieniła się. Wczytaj aktualną usługę i sprawdź wycenę przed zapisem.");
        orderDetails = createManualOrderDetails(offer.configuration, details);
        if (input.priceMinor !== orderDetails.pricing.total) throw new BadRequestException("Kwota zamówienia nie zgadza się z metrażem, dodatkami i rabatem.");
      }
      if (input.status === "completed") {
        const now = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
        const today = now.slice(0,10), minute = Number(now.slice(11,13)) * 60 + Number(now.slice(14,16));
        if (input.date > today || (input.date === today && input.startMinute + input.durationMinutes > minute)) throw new BadRequestException("Możesz zakończyć zlecenie po upływie zaplanowanego terminu.");
      }
      if (input.status === "scheduled" && !employees.length) {
        const reservations = (await accountBookings(manager, accountId)).flatMap(bookingJobs);
        if (reservations.some(booking => booking.status === "scheduled" && booking.date === input.date && input.startMinute < booking.startMinute + booking.durationMinutes && booking.startMinute < input.startMinute + input.durationMinutes)) throw new BadRequestException("Termin jest zajęty przez rezerwację klienta. Wybierz inny termin.");
      }
      if (employees.length && input.status === "scheduled") {
        const available = await this.availableEmployees(manager, accountId, offer, input.date, input.startMinute, input.durationMinutes, id);
        const unavailable = employees.filter(employee => !available.some(row => row.id === employee.id));
        if (unavailable.length) throw new BadRequestException(`Niedostępna obsada: ${unavailable.map(row => row.name).join(", ")}. Sprawdź grafik, kategorię usługi, nieobecności i przerwy między zleceniami.`);
      }
      const sameClient = existing?.clientId === client.id;
      const row = manager.create(ProviderJobEntity, { ...(existing ?? {}), ...input, employees, accountId, orderDetails,
        clientName: sameClient ? existing!.clientName : client.name, clientPhone: sameClient ? existing!.clientPhone : client.phone, clientEmail: sameClient ? existing!.clientEmail : client.email,
        address: input.address ?? (sameClient ? existing!.address : [client.street, [client.postalCode, client.city].filter(Boolean).join(" ")].filter(Boolean).join(", ")),
        serviceTitle: existing?.offerId === offer.id ? existing.serviceTitle : offer.title,
        employeeName: employees[0]?.name ?? (existing?.employeeId === null && input.employeeId === null ? existing.employeeName : ""), revision: existing ? existing.revision + 1 : 1 });
      return jobView(await manager.save(ProviderJobEntity, row));
    });
  }
}
