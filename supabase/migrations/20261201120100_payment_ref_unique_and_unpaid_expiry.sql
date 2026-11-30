-- STEP 2. Additive and safe to re-run. Run after the step 1 check returns no rows.
-- Project: eaomkkswslqtfunkceuc. Nothing here drops, rewrites or deletes existing data.

-- 1. A transaction reference can be verified for only one payment proof.
--    Submitted and rejected proofs are not affected, so customers can still resubmit.
CREATE UNIQUE INDEX IF NOT EXISTS payment_proofs_verified_ref_unique
  ON public.payment_proofs (lower(trim(transaction_ref)))
  WHERE status = 'verified';

-- 2. Orders may be in NPR (Nepal) or AUD (Australia). NOT VALID: existing rows are not
--    re-checked; new and updated rows must use one of the two currencies.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_currency_supported') THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_currency_supported CHECK (currency IN ('NPR', 'AUD')) NOT VALID;
  END IF;
END $$;

-- 3. Indexes for order history, admin lists and the expiry job.
CREATE INDEX IF NOT EXISTS orders_user_created_idx ON public.orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status_created_idx ON public.orders (status, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_pending_payment_updated_idx ON public.orders (updated_at) WHERE status = 'pending_payment';

-- 4. Cancel unpaid orders older than 24 hours (counted from the last status change, so an
--    order whose proof was sent back for resubmission gets a fresh 24 hours).
--    Orders with a payment proof awaiting review are never touched: they are in
--    'payment_submitted', and any order with a 'submitted' proof is skipped as well.
--    Each cancelled order gets an order_status_events row.
CREATE OR REPLACE FUNCTION public.expire_unpaid_orders(max_age interval DEFAULT interval '24 hours')
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  expired_count integer;
BEGIN
  WITH expired AS (
    UPDATE public.orders o
       SET status = 'cancelled', updated_at = now()
     WHERE o.status = 'pending_payment'
       AND o.updated_at < now() - max_age
       AND NOT EXISTS (
         SELECT 1 FROM public.payment_proofs p
          WHERE p.order_id = o.id AND p.status = 'submitted'
       )
    RETURNING o.id
  ), events AS (
    INSERT INTO public.order_status_events (order_id, status, note)
    SELECT id, 'cancelled', 'Cancelled automatically: not paid within 24 hours'
      FROM expired
    RETURNING 1
  )
  SELECT count(*) INTO expired_count FROM events;
  RETURN expired_count;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_unpaid_orders(interval) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.expire_unpaid_orders(interval) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_unpaid_orders(interval) TO service_role;
