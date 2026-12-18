import { MigrationInterface, QueryRunner } from "typeorm";

export class ContactChat1796083200001 implements MigrationInterface {
  async up(db: QueryRunner) {
    await db.query(`
      LOCK TABLE message_threads, thread_messages, thread_reads IN SHARE MODE;
      CREATE TABLE contact_threads (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid NOT NULL, account_id uuid NOT NULL,
        last_seq integer NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE(customer_id, account_id)
      );
      CREATE INDEX contact_customer_activity ON contact_threads(customer_id,updated_at DESC,id);
      CREATE INDEX contact_company_activity ON contact_threads(account_id,updated_at DESC,id);
      CREATE TABLE contact_messages (
        LIKE thread_messages INCLUDING ALL,
        FOREIGN KEY(thread_id) REFERENCES contact_threads ON DELETE CASCADE
      );
      CREATE TABLE contact_reads (
        LIKE thread_reads INCLUDING ALL,
        FOREIGN KEY(thread_id) REFERENCES contact_threads ON DELETE CASCADE
      );
      CREATE TABLE contact_tickets (
        LIKE message_tickets INCLUDING ALL,
        FOREIGN KEY(thread_id) REFERENCES contact_threads ON DELETE CASCADE
      );
      INSERT INTO contact_threads(id,customer_id,account_id,updated_at)
      SELECT DISTINCT ON(customer_id,account_id) id,customer_id,account_id,updated_at
      FROM message_threads ORDER BY customer_id,account_id,updated_at DESC,id;

      CREATE TEMP TABLE chat_merge ON COMMIT DROP AS
      SELECT c.id, m.*, row_number() OVER(PARTITION BY c.id ORDER BY sent_at,m.thread_id,seq)::integer AS new_seq,
        row_number() OVER(PARTITION BY c.id,sender_id,request_id ORDER BY sent_at,m.thread_id,seq) AS request_number
      FROM thread_messages m JOIN message_threads t ON t.id=m.thread_id
      JOIN contact_threads c USING(customer_id,account_id);

      INSERT INTO contact_messages(thread_id,seq,sender_id,request_id,body,sent_at)
      SELECT id,new_seq,sender_id,CASE WHEN request_number=1 THEN request_id ELSE gen_random_uuid() END,body,sent_at
      FROM chat_merge;
      UPDATE contact_threads c SET last_seq=s.last_seq FROM
        (SELECT id,max(new_seq) AS last_seq FROM chat_merge GROUP BY id) s WHERE c.id=s.id;

      INSERT INTO contact_reads(thread_id,user_id,seq)
      SELECT c.id,r.user_id,COALESCE(min(m.new_seq) FILTER
        (WHERE m.sender_id<>r.user_id AND m.seq>COALESCE(old.seq,0))-1,c.last_seq)
      FROM contact_threads c
      JOIN (SELECT DISTINCT t.customer_id,t.account_id,r.user_id FROM thread_reads r
        JOIN message_threads t ON t.id=r.thread_id) r USING(customer_id,account_id)
      LEFT JOIN chat_merge m ON m.id=c.id
      LEFT JOIN thread_reads old ON old.thread_id=m.thread_id AND old.user_id=r.user_id
      GROUP BY c.id,r.user_id,c.last_seq;
    `);
  }
  async down() { throw new Error("Contact chat contains independent messages; restore from a deployment backup."); }
}
