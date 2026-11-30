-- STEP 1 (read-only). Run first in the Supabase SQL editor for project eaomkkswslqtfunkceuc.
-- It must return NO rows. If it returns rows, two verified payments share one transaction
-- reference: review those orders and set the wrong proof's status to 'rejected' before step 2.
SELECT lower(trim(transaction_ref)) AS reference,
       count(*)                     AS verified_proofs,
       array_agg(order_id)          AS order_ids
FROM public.payment_proofs
WHERE status = 'verified'
GROUP BY 1
HAVING count(*) > 1;
