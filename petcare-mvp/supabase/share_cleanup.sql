-- Petvia — share cards are removed once they can no longer be opened.
-- A revoked card is deleted at once; an expired card is deleted when the next card is made and,
-- in any case, by a daily job (pg_cron).

create or replace function public.purge_dead_pet_shares()
returns integer
language sql
security definer
set search_path = ''
as $$
  with gone as (
    delete from public.pet_shares where expires_at <= now() or revoked_at is not null returning 1
  )
  select count(*)::int from gone;
$$;
revoke all on function public.purge_dead_pet_shares() from public, anon, authenticated;

create or replace function public.revoke_pet_share(p_token text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from public.pet_shares
  where token_hash = public.pet_share_hash(p_token) and created_by = auth.uid();
  return found;
end;
$$;

create or replace function public.create_pet_share(p_token text, p_payload jsonb, p_expires_at timestamptz)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  open_count int;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if p_token is null or length(p_token) < 32 or p_token !~ '^[A-Za-z0-9_-]+$' then
    return 'invalid';
  end if;
  if p_expires_at <= now() or p_expires_at > now() + interval '30 days' then
    return 'invalid';
  end if;
  perform public.purge_dead_pet_shares();
  select count(*) into open_count from public.pet_shares
  where created_by = auth.uid() and revoked_at is null and expires_at > now();
  if open_count >= 50 then
    return 'too_many';
  end if;
  insert into public.pet_shares (token_hash, created_by, payload, expires_at)
  values (public.pet_share_hash(p_token), auth.uid(), p_payload, p_expires_at);
  return 'ok';
end;
$$;

revoke all on function public.create_pet_share(text, jsonb, timestamptz) from public, anon;
revoke all on function public.revoke_pet_share(text) from public, anon;
grant execute on function public.create_pet_share(text, jsonb, timestamptz) to authenticated;
grant execute on function public.revoke_pet_share(text) to authenticated;

create extension if not exists pg_cron;
select cron.unschedule('petvia-purge-pet-shares') where exists (select 1 from cron.job where jobname = 'petvia-purge-pet-shares');
select cron.schedule('petvia-purge-pet-shares', '17 3 * * *', 'select public.purge_dead_pet_shares()');
