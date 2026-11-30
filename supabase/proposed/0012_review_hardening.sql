-- PROPOSED, NOT APPLIED. Review, then run once in the Supabase SQL editor for
-- project eaomkkswslqtfunkceuc. Every statement is additive and idempotent.

-- 1. A transaction reference can be verified for only one payment proof.
--    Rejected/submitted proofs are not affected, so customers can still resubmit.
--    Fails to create if two verified proofs already share a reference: check first with
--    SELECT lower(trim(transaction_ref)), count(*) FROM public.payment_proofs
--    WHERE status = 'verified' GROUP BY 1 HAVING count(*) > 1;
CREATE UNIQUE INDEX IF NOT EXISTS payment_proofs_verified_ref_unique
  ON public.payment_proofs (lower(trim(transaction_ref)))
  WHERE status = 'verified';

-- Note: keep EXECUTE on public.has_role for anon. The public product and category
-- read policies call it, so revoking it would break the storefront.

-- 2. Speed up admin lists and customer order history as orders grow.
CREATE INDEX IF NOT EXISTS orders_user_created_idx ON public.orders (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status_created_idx ON public.orders (status, created_at DESC);
