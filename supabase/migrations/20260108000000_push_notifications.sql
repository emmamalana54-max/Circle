-- Circle: Web Push (notifications that reach a phone even when the site is closed).
--
-- Same security model as the other tables: RLS enabled with NO policies and no grants for anon/authenticated,
-- so only the Next.js server routes (service role) can read or write them.
-- Run this once on an existing database (Supabase SQL Editor, or `npm run db:reset` locally).

-- One row per browser/phone that allowed notifications. `endpoint` is unique: it identifies the device's push channel,
-- so signing in as someone else on the same phone simply re-points the row to the new person.
create table if not exists public.push_subscriptions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  endpoint      text not null unique,
  p256dh        text not null,
  auth          text not null,
  -- The device's IANA time zone (e.g. 'Asia/Manila'). Event times are stored without a zone and are shown in each
  -- viewer's own zone, so reminders are computed the same way.
  tz            text not null default 'UTC',
  user_agent    text,
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- Remembers which reminders were already pushed to which device, so the scheduler can run as often as it likes without repeats.
-- The key looks like '<subscription id>:<item key>:<start ms>:<soon|now>'. Rows are pruned by the reminder job.
create table if not exists public.push_deliveries (
  dedupe_key  text primary key,
  created_at  timestamptz not null default now()
);
create index if not exists push_deliveries_created_idx on public.push_deliveries (created_at);

alter table public.push_subscriptions enable row level security;
alter table public.push_deliveries enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
revoke all on public.push_deliveries from anon, authenticated;
