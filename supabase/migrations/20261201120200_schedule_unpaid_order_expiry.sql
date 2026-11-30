-- STEP 3. Schedules the 24-hour expiry with pg_cron (free on all Supabase plans).
-- If CREATE EXTENSION fails, enable "pg_cron" under Database -> Extensions
-- (or Integrations -> Cron) in the dashboard, then run this file again.
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;

-- Every 15 minutes. Scheduling again with the same name replaces the job, so this is safe to re-run.
SELECT cron.schedule(
  'mtdgc-expire-unpaid-orders',
  '*/15 * * * *',
  $$SELECT public.expire_unpaid_orders();$$
);

-- To check it later:  SELECT * FROM cron.job WHERE jobname = 'mtdgc-expire-unpaid-orders';
-- Recent runs:        SELECT * FROM cron.job_run_details ORDER BY start_time DESC LIMIT 5;
-- To stop it:         SELECT cron.unschedule('mtdgc-expire-unpaid-orders');
