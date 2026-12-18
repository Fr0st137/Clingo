import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { AuthService } from "../auth/auth.service";
import { ProviderAccountEntity, ProviderMembershipEntity } from "./provider.entity";
import { ProviderClientEntity } from "./provider-clients.entity";
import { clientInput } from "./provider-clients.input";
import { clientEmail } from "./provider-booking-client";

const clientView = (row: ProviderClientEntity) => ({ id: row.id, canChat: !!row.platformEmail, name: row.name, email: row.email, phone: row.phone, street: row.street, postalCode: row.postalCode, city: row.city, notes: row.notes, revision: row.revision });
@Injectable()
export class ProviderClientsService {
  constructor(private readonly auth: AuthService,
    @InjectRepository(ProviderMembershipEntity) private readonly memberships: Repository<ProviderMembershipEntity>,
    @InjectRepository(ProviderClientEntity) private readonly clients: Repository<ProviderClientEntity>) {}
  private async accountId(authorization?: string) {
    const user = await this.auth.sessionUser(authorization);
    const membership = await this.memberships.findOneBy({ userId: user.id });
    if (!membership || !["owner", "admin"].includes(membership.role)) throw new ForbiddenException("Brak uprawnień do kartoteki klientów.");
    return membership.accountId;
  }
  async list(authorization?: string) {
    const accountId = await this.accountId(authorization);
    return (await this.clients.find({ where: { accountId }, order: { name: "ASC", id: "ASC" } })).map(clientView);
  }
  async get(authorization: string | undefined, id: string) {
    const accountId = await this.accountId(authorization);
    const client = await this.clients.findOneBy({ id, accountId });
    if (!client) throw new NotFoundException("Nie znaleziono klienta.");
    return clientView(client);
  }
  async create(authorization: string | undefined, value: unknown) {
    const accountId = await this.accountId(authorization);
    const input = clientInput(value);
    return this.clients.manager.transaction(async manager => {
      const account = await manager.findOne(ProviderAccountEntity, { where: { id: accountId }, lock: { mode: "pessimistic_write" } });
      if (!account) throw new NotFoundException("Nie znaleziono działalności.");
      if (input.email) {
        const clients = await manager.find(ProviderClientEntity, { where: { accountId } });
        if (clients.some(client => clientEmail(client.email) === input.email || client.platformEmail === input.email)) throw new BadRequestException("Klient z tym adresem e-mail jest już w kartotece. Otwórz istniejący kontakt.");
      }
      return clientView(await manager.save(ProviderClientEntity, manager.create(ProviderClientEntity, { ...input, accountId, platformEmail: null, revision: 1 })));
    });
  }
  async update(authorization: string | undefined, id: string, value: unknown) {
    const accountId = await this.accountId(authorization);
    const { revision, ...input } = clientInput(value, true);
    return this.clients.manager.transaction(async manager => {
      const account = await manager.findOne(ProviderAccountEntity, { where: { id: accountId }, lock: { mode: "pessimistic_write" } });
      if (!account) throw new NotFoundException("Nie znaleziono działalności.");
      const existing = await manager.findOneBy(ProviderClientEntity, { id, accountId });
      if (!existing) throw new NotFoundException("Nie znaleziono klienta.");
      const nextRevision = revision! + 1;
      const result = await manager.update(ProviderClientEntity, { id, accountId, revision }, { ...input, revision: nextRevision });
      if (result.affected !== 1) throw new ConflictException("Dane klienta zmieniły się w innym oknie. Wczytaj aktualną wersję przed zapisem.");
      return { id, canChat: !!existing.platformEmail, ...input, revision: nextRevision };
    });
  }
}
