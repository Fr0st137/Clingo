import { MigrationInterface, QueryRunner } from "typeorm";

export class MessageThreads1796083200000 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`
      CREATE TABLE message_threads (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        order_id uuid NOT NULL, visit text NOT NULL, customer_id uuid NOT NULL, account_id uuid NOT NULL,
        last_seq integer NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (order_id, visit, customer_id, account_id)
      );
      CREATE INDEX message_threads_customer ON message_threads(customer_id, updated_at DESC, id);
      CREATE INDEX message_threads_account ON message_threads(account_id, updated_at DESC, id);
      CREATE TABLE thread_messages (
        thread_id uuid NOT NULL REFERENCES message_threads ON DELETE CASCADE,
        seq integer NOT NULL, sender_id uuid NOT NULL, request_id uuid NOT NULL,
        body text NOT NULL, sent_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY(thread_id, seq), UNIQUE(thread_id, sender_id, request_id)
      );
      CREATE TABLE message_tickets (
        hash text PRIMARY KEY, thread_id uuid NOT NULL REFERENCES message_threads ON DELETE CASCADE,
        user_id uuid NOT NULL, session_hash text NOT NULL, expires_at timestamptz NOT NULL
      );
      CREATE INDEX message_ticket_expiry ON message_tickets(expires_at);
      CREATE TABLE thread_reads (
        thread_id uuid NOT NULL REFERENCES message_threads ON DELETE CASCADE,
        user_id uuid NOT NULL, seq integer NOT NULL, PRIMARY KEY(thread_id, user_id)
      )
    `);
  }
  async down(db: QueryRunner) {
    await db.query("DROP TABLE message_tickets, thread_reads, thread_messages, message_threads");
  }
}
