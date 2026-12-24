-- Petvia — optional accounts (Google / Apple) with automatic backup.
--
-- An install starts as an anonymous user. Signing in links Google or Apple to that same user, so
-- the user id (and with it family homes, Pro and the AI allowance) stays the same. Backups and
-- photo backups exist only for signed-in (not anonymous) users, and each user reaches only their own.

-- True when the caller is signed in with Google or Apple (not an anonymous install).
create or replace function public.is_signed_in_account()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users u where u.id = auth.uid() and coalesce(u.is_anonymous, false) = false
  );
$$;
revoke all on function public.is_signed_in_account() from public, anon;
grant execute on function public.is_signed_in_account() to authenticated;

create table if not exists public.account_backups (
  user_id uuid primary key references auth.users (id) on delete cascade,
  payload jsonb not null check (octet_length(payload::text) <= 5242880),
  updated_at timestamptz not null
);
alter table public.account_backups enable row level security;

drop policy if exists "Owners read their backup" on public.account_backups;
create policy "Owners read their backup" on public.account_backups
  for select to authenticated
  using (user_id = auth.uid() and public.is_signed_in_account());
-- No insert/update/delete policies: writes go through save_account_backup() below.

-- Saves the caller's backup if nobody saved since p_expected_updated_at (null = there was none).
-- Returns 'ok', 'conflict' (another phone saved first: pull, merge, try again) or 'forbidden'.
create or replace function public.save_account_backup(
  p_payload jsonb,
  p_updated_at timestamptz,
  p_expected_updated_at timestamptz
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  current_at timestamptz;
begin
  if uid is null or not public.is_signed_in_account() then
    return 'forbidden';
  end if;
  select updated_at into current_at from public.account_backups where user_id = uid for update;
  if not found then
    if p_expected_updated_at is not null then return 'conflict'; end if;
    insert into public.account_backups (user_id, payload, updated_at) values (uid, p_payload, p_updated_at);
    return 'ok';
  end if;
  if p_expected_updated_at is null or current_at <> p_expected_updated_at then
    return 'conflict';
  end if;
  update public.account_backups set payload = p_payload, updated_at = p_updated_at where user_id = uid;
  return 'ok';
end;
$$;
revoke all on function public.save_account_backup(jsonb, timestamptz, timestamptz) from public, anon;
grant execute on function public.save_account_backup(jsonb, timestamptz, timestamptz) to authenticated;

-- Photo backup (Pro): private bucket, one folder per user named by the user id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pet-photos', 'pet-photos', false, 3145728, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Pro, as the server last heard from RevenueCat (the pro-status function refreshes it).
create or replace function public.has_fresh_pro()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.pro_status p
    where p.user_id = auth.uid() and p.is_pro
      and (p.expires_at is null or p.expires_at > now())
      and p.checked_at > now() - interval '1 hour'
  );
$$;
revoke all on function public.has_fresh_pro() from public, anon;
grant execute on function public.has_fresh_pro() to authenticated;

drop policy if exists "Owners read their photos" on storage.objects;
create policy "Owners read their photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'pet-photos' and (storage.foldername(name))[1] = auth.uid()::text and public.is_signed_in_account());

drop policy if exists "Pro owners add photos" on storage.objects;
create policy "Pro owners add photos" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'pet-photos' and (storage.foldername(name))[1] = auth.uid()::text
    and public.is_signed_in_account() and public.has_fresh_pro()
  );

-- Removing is always allowed for your own photos, Pro or not.
drop policy if exists "Owners remove their photos" on storage.objects;
create policy "Owners remove their photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'pet-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- Deletes the caller's account and what belongs only to them. The app removes the photo files
-- through the Storage API first (storage files can't be deleted from SQL).
-- Family homes: the caller leaves each one. A home they started passes to another member, so the
-- family keeps its records; a home with nobody left is deleted.
create or replace function public.delete_my_account()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  h record;
  heir uuid;
begin
  if uid is null then return 'forbidden'; end if;

  for h in select s.household_code from public.household_snapshots s
           join public.household_members m on m.household_code = s.household_code
           where m.user_id = uid loop
    delete from public.household_members where household_code = h.household_code and user_id = uid;
    heir := null;
    select user_id into heir from public.household_members where household_code = h.household_code
      order by joined_at limit 1;
    if heir is null then
      delete from public.household_snapshots where household_code = h.household_code;
    else
      update public.household_snapshots set created_by = heir
      where household_code = h.household_code and created_by = uid;
    end if;
  end loop;
  -- Homes they started but had already left: hand on to a member, or delete when empty.
  update public.household_snapshots s
    set created_by = (select m.user_id from public.household_members m
                      where m.household_code = s.household_code order by m.joined_at limit 1)
    where s.created_by = uid
      and exists (select 1 from public.household_members m where m.household_code = s.household_code);
  delete from public.household_snapshots s where s.created_by = uid;

  delete from public.ai_counters where key in ('user:' || uid, 'userday:' || uid);
  delete from auth.users where id = uid; -- cascades: backup, Pro status, pet cards
  return 'ok';
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
