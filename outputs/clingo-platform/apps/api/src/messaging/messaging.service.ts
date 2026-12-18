import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { createHash, randomBytes } from "node:crypto";
import { DataSource, EntityManager } from "typeorm";
import { AuthService, objectInput } from "../auth/auth.service";
import { RateLimitService } from "../auth/rate-limit.service";
import { OrderEntity } from "../dashboard/order.entity";
import { bookingJobs } from "../dashboard/booking-bridge";
import { ProviderProfileEntity } from "../dashboard/provider-profile.entity";
import { UserEntity } from "../auth/user.entity";

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const membership = `EXISTS (SELECT 1 FROM provider_memberships m WHERE m.user_id=$1
  AND m.account_id=t.account_id AND m.role IN ('owner','admin'))`;
const visible = `(t.customer_id=$1 OR ${membership})`;
const scopeError = () => new NotFoundException("Nie znaleziono rozmowy.");

export function sequence(value: unknown) {
  const num = Number(value);
  if (!/^\d{1,10}$/.test(String(value)) || !Number.isInteger(num) || num > 2147483647)
    throw new BadRequestException("Niepoprawny numer wiadomości.");
  return num;
}

export function messageInput(value: unknown) {
  const input = objectInput(value);
  if (typeof input.requestId !== "string" || !uuid.test(input.requestId) ||
      typeof input.text !== "string" || !input.text.trim() || input.text.length > 4000)
    throw new BadRequestException("Podaj identyfikator wysyłki i tekst do 4000 znaków.");
  return { requestId: input.requestId, body: input.text.trim() };
}

@Injectable()
export class MessagingService {
  constructor(private db: DataSource, private auth: AuthService, private limits: RateLimitService) {}

  async open(auth: string | undefined, orderId: string, visitId: string) {
    const user = await this.auth.sessionUser(auth);
    return this.db.transaction(async manager => {
      const { customer, accountId } = await this.assignment(manager, orderId, visitId);
      if (user.id !== customer.id) {
        const [member] = await manager.query(
          "SELECT 1 FROM provider_memberships WHERE user_id=$1 AND account_id=$2 AND role IN ('owner','admin') FOR SHARE",
          [user.id, accountId]);
        if (!member) throw scopeError();
      }
      return this.contactThread(manager, customer.id, accountId);
    });
  }

  private async contactThread(manager: EntityManager, customerId: string, accountId: string) {
    const args = [customerId, accountId];
    await manager.query("INSERT INTO contact_threads(customer_id,account_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",args);
    const [thread] = await manager.query("SELECT id FROM contact_threads WHERE customer_id=$1 AND account_id=$2",args);
    return thread;
  }

  async openClient(auth: string, clientId: string) {
    const user = await this.auth.sessionUser(auth);
    return this.db.transaction(async manager => {
      const [contact] = await manager.query(`SELECT u.id,c.account_id FROM provider_clients c
        JOIN users u ON u.email=c.platform_email JOIN provider_memberships m ON m.account_id=c.account_id
        WHERE c.id=$1 AND m.user_id=$2 AND m.role IN ('owner','admin') FOR SHARE`, [clientId,user.id]);
      if (!contact) throw scopeError();
      return this.contactThread(manager,contact.id,contact.account_id);
    });
  }

  private async assignment(manager: EntityManager, orderId: string, visitId: string) {
    const initial = await manager.findOne(OrderEntity, { where: { id: orderId }, select: { providerId: true } });
    if (!initial?.providerId) throw scopeError();
    const profile = await manager.findOne(ProviderProfileEntity, { where: { id: initial.providerId }, lock: { mode: "pessimistic_read" } });
    const order = await manager.findOne(OrderEntity, { where: { id: orderId }, lock: { mode: "pessimistic_read" } });
    if (!order?.userEmail || order.providerId !== initial.providerId) throw scopeError();
    const customer = await manager.findOneBy(UserEntity, { email: order.userEmail });
    const visit = bookingJobs(order).find(job => job.sessionId === visitId);
    if (!profile?.accountId || !customer || !visit) throw scopeError();
    return { customer, accountId: profile.accountId, visit };
  }

  async syncContacts(auth: string, panel: string) {
    if (panel !== "customer" && panel !== "provider") throw new BadRequestException("Nieznany panel.");
    const user = await this.auth.sessionUser(auth);
    const relation = panel === "customer" ? "c.customer_id=$1" : `EXISTS (
      SELECT 1 FROM provider_memberships m WHERE m.account_id=c.account_id
      AND m.user_id=$1 AND m.role IN ('owner','admin'))`;
    await this.db.query(`INSERT INTO contact_threads(customer_id,account_id)
      SELECT c.customer_id,c.account_id FROM (
        SELECT u.id AS customer_id,card.account_id FROM provider_clients card
        JOIN users u ON u.email=card.platform_email
        UNION
        SELECT u.id,p.account_id FROM orders o
        JOIN provider_profiles p ON p.id=o.provider_id AND p.account_id IS NOT NULL
        JOIN users u ON u.email=o.user_email
      ) c
      WHERE ${relation} AND NOT EXISTS (SELECT 1 FROM contact_threads t
        WHERE t.customer_id=c.customer_id AND t.account_id=c.account_id)
      ORDER BY c.customer_id,c.account_id ON CONFLICT(customer_id,account_id) DO NOTHING`,[user.id]);
    return {ok:true};
  }

  async list(auth: string | undefined, offset: unknown, panel?: string) {
    const scope = panel === "provider" ? membership : panel === "customer" ? "t.customer_id=$1" : visible;
    const user = await this.auth.sessionUser(auth);
    return this.db.query(`SELECT t.id,t.updated_at,t.last_seq,
      CASE WHEN t.customer_id=$1 THEN a.name ELSE COALESCE(NULLIF(trim(concat_ws(' ',u.first_name,u.last_name)),''),c.name,u.email) END AS name,
      COALESCE(r.seq,0) AS read_seq, msg.body AS preview, (msg.sender_id=$1) AS preview_mine,
      EXISTS (SELECT 1 FROM contact_messages unread WHERE unread.thread_id=t.id
        AND unread.seq>COALESCE(r.seq,0) AND unread.sender_id<>$1) AS unread
      FROM contact_threads t LEFT JOIN provider_accounts a ON a.id=t.account_id LEFT JOIN users u ON u.id=t.customer_id
      LEFT JOIN provider_clients c ON c.account_id=t.account_id AND c.platform_email=u.email
      LEFT JOIN contact_reads r ON r.thread_id=t.id AND r.user_id=$1
      LEFT JOIN contact_messages msg ON msg.thread_id=t.id AND msg.seq=t.last_seq
      WHERE ${scope} ORDER BY (t.last_seq>0) DESC,t.updated_at DESC,t.id LIMIT 50 OFFSET $2`, [user.id, sequence(offset ?? 0)]);
  }

  async authorize(auth: string | undefined, id: string) {
    const user = await this.auth.sessionUser(auth);
    const [row] = await this.db.query(`SELECT 1 FROM contact_threads t WHERE t.id=$2 AND ${visible}`, [user.id,id]);
    if (!row) throw scopeError();
    return user.id;
  }

  async ticket(auth: string, id: string) {
    const userId = await this.authorize(auth,id);
    await this.limits.consume("message-ticket",userId,60,60);
    const ticket = randomBytes(32).toString("hex");
    const digest = (s: string) => createHash("sha256").update(s).digest("hex");
    await this.db.transaction(async manager => {
      await manager.query("DELETE FROM contact_tickets WHERE expires_at <= now()");
      await manager.query(`INSERT INTO contact_tickets(hash,thread_id,user_id,session_hash,expires_at)
        VALUES ($1,$2,$3,$4,now()+interval '30 seconds')`, [digest(ticket),id,userId,digest(auth.slice(7))]);
    });
    return { ticket };
  }

  async redeem(ticket: string): Promise<string> {
    const hash = createHash("sha256").update(ticket).digest("hex");
    const [row] = await this.db.query(`WITH used AS (DELETE FROM contact_tickets
      WHERE hash=$1 AND expires_at>now() RETURNING *)
      SELECT t.id FROM used JOIN contact_threads t ON t.id=used.thread_id
      JOIN users u ON u.id=used.user_id JOIN auth_sessions s ON s.email=u.email
        AND s."tokenHash"=used.session_hash AND s."expiresAt">now()
      WHERE t.customer_id=u.id OR EXISTS (SELECT 1 FROM provider_memberships m
        WHERE m.user_id=u.id AND m.account_id=t.account_id AND m.role IN ('owner','admin'))`, [hash]);
    if (!row) throw scopeError();
    return row.id;
  }

  async history(auth: string | undefined, id: string, after?: string, before?: string) {
    const userId = await this.authorize(auth, id);
    if (after !== undefined && before !== undefined) throw new BadRequestException("Podaj jeden kursor.");
    const forward = after !== undefined;
    const rows = await this.db.query(`SELECT seq,sender_id,(sender_id=$3) AS mine,body,sent_at,request_id FROM contact_messages
      WHERE thread_id=$1 AND seq ${forward ? ">" : "<"} $2 ORDER BY seq ${forward ? "ASC" : "DESC"} LIMIT 100`,
      [id, sequence(after ?? before ?? 2147483647),userId]);
    return forward ? rows : rows.reverse();
  }

  async read(auth: string | undefined, id: string, value: unknown) {
    const userId = await this.authorize(auth,id);
    const seq = sequence(objectInput(value).seq);
    await this.db.query(`INSERT INTO contact_reads(thread_id,user_id,seq)
      SELECT id,$2,LEAST(last_seq,$3) FROM contact_threads WHERE id=$1 ON CONFLICT(thread_id,user_id)
      DO UPDATE SET seq=GREATEST(contact_reads.seq,EXCLUDED.seq)`, [id,userId,seq]);
    return { ok: true };
  }

  async send(auth: string | undefined, id: string, value: unknown) {
    const { requestId, body } = messageInput(value);
    const user = await this.auth.sessionUser(auth);
    await this.limits.consume("message-send", user.id, 120, 60);
    return this.db.transaction(async manager => {
      const [thread] = await manager.query(`SELECT t.* FROM contact_threads t WHERE t.id=$2 AND ${visible} FOR UPDATE`, [user.id,id]);
      if (!thread) throw scopeError();
      const [existing] = await manager.query(`SELECT seq,body,sent_at FROM contact_messages
        WHERE thread_id=$1 AND sender_id=$2 AND request_id=$3`, [id,user.id,requestId]);
      if (existing) {
        if (existing.body !== body) throw new ConflictException("Identyfikator wysyłki został już wykorzystany.");
        return existing;
      }
      const seq = thread.last_seq + 1;
      const [message] = await manager.query(`INSERT INTO contact_messages(thread_id,seq,sender_id,request_id,body)
        VALUES ($1,$2,$3,$4,$5) RETURNING seq,body,sent_at`, [id,seq,user.id,requestId,body]);
      await manager.query("UPDATE contact_threads SET last_seq=$2,updated_at=clock_timestamp() WHERE id=$1", [id,seq]);
      await manager.query("SELECT pg_notify('clingo_thread_changed',$1)", [id]);
      return message;
    });
  }
}
