BEGIN;
ALTER TABLE provider_clients ADD COLUMN IF NOT EXISTS platform_email varchar(320);
CREATE UNIQUE INDEX IF NOT EXISTS provider_clients_platform_email_idx ON provider_clients(account_id, platform_email) WHERE platform_email IS NOT NULL;
COMMIT;
