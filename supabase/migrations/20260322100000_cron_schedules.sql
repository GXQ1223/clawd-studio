-- ============================================================
-- pg_cron Schedules for Proactive Agent Behaviors
-- ============================================================
-- Requires: pg_cron extension (enabled in initial migration)
-- Requires: CRON_SECRET and SUPABASE_URL set in vault/env

-- ─── Swipe Queue Generator ──────────────────────────────────
-- Runs every 30 minutes. Checks for active users with low
-- swipe queue and generates new batches across unlocked categories.
select cron.schedule(
  'swipe-queue-generator',
  '*/30 * * * *',
  $$
  select net.http_post(
    url := current_setting('app.settings.supabase_url') || '/functions/v1/cron-swipe-queue',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.settings.cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);

-- ─── Preference Check-In ────────────────────────────────────
-- Runs once daily at 10:00 AM UTC. The function internally
-- filters to users who haven't been checked in for 3+ days.
select cron.schedule(
  'preference-check-in',
  '0 10 * * *',
  $$
  select net.http_post(
    url := current_setting('app.settings.supabase_url') || '/functions/v1/cron-check-in',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.settings.cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);

-- ─── Streak Reminder ────────────────────────────────────────
-- Runs daily at 8:00 PM UTC. Identifies users with active
-- streaks who haven't swiped today and posts a reminder.
select cron.schedule(
  'streak-reminder',
  '0 20 * * *',
  $$
  select net.http_post(
    url := current_setting('app.settings.supabase_url') || '/functions/v1/cron-streak-reminder',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || current_setting('app.settings.cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);
