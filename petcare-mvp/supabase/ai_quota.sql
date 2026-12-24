-- Petvia — AI allowance, enforced on the server.
-- The gemini-proxy Edge Function is the only caller (it uses the service role). The app can read
-- its own count through my_ai_usage(). Nothing here is reachable with the anon key.

create table if not exists public.ai_counters (
  key text not null,      -- 'user:<uuid>' (month), 'userday:<uuid>' (day), 'free-all' (day)
  period text not null,   -- 'YYYY-MM' or 'YYYY-MM-DD' (UTC)
  used int not null default 0,
  primary key (key, period)
);
alter table public.ai_counters enable row level security;

-- What the server last learned from RevenueCat about a user. Refreshed by the proxy.
create table if not exists public.pro_status (
  user_id uuid primary key references auth.users (id) on delete cascade,
  is_pro boolean not null default false,
  expires_at timestamptz,
  checked_at timestamptz not null default now()
);
alter table public.pro_status enable row level security;

-- Free: 3 a month per user, and at most 500 free requests a day across everyone (caps the cost of
-- people making new anonymous accounts). Pro: 200 a month and 30 a day per user (fair use).
create or replace function public.consume_ai(p_user uuid, p_pro boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  month_key text := to_char(now() at time zone 'utc', 'YYYY-MM');
  day_key text := to_char(now() at time zone 'utc', 'YYYY-MM-DD');
  month_limit int := case when p_pro then 200 else 3 end;
  day_limit int := case when p_pro then 30 else 3 end;
  m int; d int; g int;
begin
  insert into public.ai_counters (key, period) values ('user:' || p_user, month_key) on conflict do nothing;
  insert into public.ai_counters (key, period) values ('userday:' || p_user, day_key) on conflict do nothing;
  select used into m from public.ai_counters where key = 'user:' || p_user and period = month_key for update;
  select used into d from public.ai_counters where key = 'userday:' || p_user and period = day_key for update;
  if m >= month_limit then
    return jsonb_build_object('ok', false, 'reason', 'month', 'used', m, 'limit', month_limit);
  end if;
  if d >= day_limit then
    return jsonb_build_object('ok', false, 'reason', 'day', 'used', d, 'limit', day_limit);
  end if;
  if not p_pro then
    insert into public.ai_counters (key, period) values ('free-all', day_key) on conflict do nothing;
    select used into g from public.ai_counters where key = 'free-all' and period = day_key for update;
    if g >= 500 then
      return jsonb_build_object('ok', false, 'reason', 'busy', 'used', m, 'limit', month_limit);
    end if;
    update public.ai_counters set used = used + 1 where key = 'free-all' and period = day_key;
  end if;
  update public.ai_counters set used = used + 1 where key = 'user:' || p_user and period = month_key;
  update public.ai_counters set used = used + 1 where key = 'userday:' || p_user and period = day_key;
  return jsonb_build_object('ok', true, 'used', m + 1, 'limit', month_limit);
end;
$$;

-- Gives a request back when Gemini failed, so a failed answer doesn't use up the allowance.
create or replace function public.refund_ai(p_user uuid, p_pro boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  month_key text := to_char(now() at time zone 'utc', 'YYYY-MM');
  day_key text := to_char(now() at time zone 'utc', 'YYYY-MM-DD');
begin
  update public.ai_counters set used = greatest(used - 1, 0)
  where (key = 'user:' || p_user and period = month_key)
     or (key = 'userday:' || p_user and period = day_key)
     or (not p_pro and key = 'free-all' and period = day_key);
end;
$$;

-- The signed-in user's own count this month, for the app to show what's left.
create or replace function public.my_ai_usage()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('used', coalesce((
    select used from public.ai_counters
    where key = 'user:' || auth.uid() and period = to_char(now() at time zone 'utc', 'YYYY-MM')
  ), 0));
$$;

revoke all on function public.consume_ai(uuid, boolean) from public, anon, authenticated;
revoke all on function public.refund_ai(uuid, boolean) from public, anon, authenticated;
grant execute on function public.consume_ai(uuid, boolean) to service_role;
grant execute on function public.refund_ai(uuid, boolean) to service_role;
revoke all on function public.my_ai_usage() from public, anon;
grant execute on function public.my_ai_usage() to authenticated;
