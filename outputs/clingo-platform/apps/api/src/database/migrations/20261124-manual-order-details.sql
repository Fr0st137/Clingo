BEGIN;
ALTER TABLE provider_jobs ADD COLUMN IF NOT EXISTS order_details jsonb;
COMMIT;
