-- ============================================================
-- Add unique constraint on taste_profile_history for upsert
-- ============================================================
alter table public.taste_profile_history
  add constraint taste_profile_history_user_date_unique
  unique (user_id, snapshot_date);

-- ============================================================
-- pg_cron Schedule: Weekly Taste Report
-- ============================================================
-- Runs every Sunday at 10:00 AM UTC.
-- Generates a weekly taste report for all active users.
select cron.schedule(
  'weekly-taste-report',
  '0 10 * * 0',
  $$
  select net.http_post(
    url := current_setting('app.settings.supabase_url') || '/functions/v1/generate-weekly-report',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.settings.cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);
