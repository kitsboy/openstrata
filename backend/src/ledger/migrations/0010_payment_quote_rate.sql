-- 0010 — remember the CAD/BTC rate a quote locked.
-- Sats are converted with a host rate, but the payment_request row did not keep
-- it, so an idempotent replay could not echo the figure those sats used.
-- NULL means unknown: old rows stay NULL, and a quote with no positive rate
-- inserts NULL. No backfill.

BEGIN;

ALTER TABLE payment_request
  ADD COLUMN IF NOT EXISTS cad_per_btc BIGINT;

COMMIT;
