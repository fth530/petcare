-- Petvia — Supabase schema for Cloud Sync, Family Sharing and pet share cards
--
-- Run this in the Supabase SQL Editor, then in Authentication → Sign In / Providers
-- turn on "Allow anonymous sign-ins". Every app install signs in anonymously and
-- only household members can read or change a household.
--
-- Upgrading from the first version of this file? It let anyone with the public anon key
-- read and overwrite every household. The `drop policy` lines below remove those policies.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.household_snapshots (
  household_code text primary key check (household_code ~ '^PET-[A-Z0-9]{6,16}$'),
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade
);

-- Existing installs: add the owner column (old rows have no owner and become unreachable,
-- which is intended — re-create the household from the app).
alter table public.household_snapshots
  add column if not exists created_by uuid references auth.users (id) on delete cascade;

create table if not exists public.household_members (
  household_code text not null references public.household_snapshots (household_code) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (household_code, user_id)
);

alter table public.household_snapshots enable row level security;
alter table public.household_members enable row level security;

drop policy if exists "Allow household read by invite code" on public.household_snapshots;
drop policy if exists "Allow household upsert by invite code" on public.household_snapshots;
drop policy if exists "Allow household update by invite code" on public.household_snapshots;

create or replace function public.is_household_member(p_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.household_members m
    where m.household_code = p_code and m.user_id = auth.uid()
  );
$$;

drop policy if exists "Members read their household" on public.household_snapshots;
create policy "Members read their household"
  on public.household_snapshots for select to authenticated
  using (public.is_household_member(household_code));

-- No insert/update policies: households are written only through save_household() below,
-- which checks membership itself. (A plain upsert can't work under RLS here: Postgres checks the
-- UPDATE policy even when the row is new, before the creator has become a member.)
drop policy if exists "Signed-in users create a household" on public.household_snapshots;
drop policy if exists "Members update their household" on public.household_snapshots;

drop policy if exists "Members see fellow members" on public.household_members;
create policy "Members see fellow members"
  on public.household_members for select to authenticated
  using (public.is_household_member(household_code));

drop policy if exists "Members leave a household" on public.household_members;
create policy "Members leave a household"
  on public.household_members for delete to authenticated
  using (user_id = auth.uid());

-- No insert policy on household_members: people join only through the functions below.

drop trigger if exists household_creator_membership on public.household_snapshots;
drop function if exists public.add_household_creator();

-- Creates the household (the caller becomes its first member) or, for an existing household,
-- saves the new snapshot if the caller is a member.
-- p_expected_updated_at is the version the app merged against: if someone else saved since then,
-- nothing is written and 'conflict' is returned, so the app pulls, merges again and retries
-- instead of overwriting their changes.
-- Returns 'ok', 'conflict' or 'forbidden' (the code belongs to a household the caller hasn't joined).
drop function if exists public.save_household(text, jsonb, timestamptz);
create or replace function public.save_household(
  p_code text,
  p_payload jsonb,
  p_updated_at timestamptz,
  p_expected_updated_at timestamptz default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_version timestamptz;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;

  insert into public.household_snapshots (household_code, payload, updated_at, created_by)
  values (p_code, p_payload, coalesce(p_updated_at, now()), auth.uid())
  on conflict (household_code) do nothing;

  if found then
    insert into public.household_members (household_code, user_id) values (p_code, auth.uid());
    return 'ok';
  end if;

  if not public.is_household_member(p_code) then
    return 'forbidden';
  end if;

  select updated_at into current_version
  from public.household_snapshots
  where household_code = p_code
  for update;

  if p_expected_updated_at is distinct from current_version then
    return 'conflict';
  end if;

  update public.household_snapshots
  set payload = p_payload, updated_at = coalesce(p_updated_at, now())
  where household_code = p_code;
  return 'ok';
end;
$$;

-- Joining with an invite code. Returns false if no household has that code.
create or replace function public.join_household(p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if not exists (select 1 from public.household_snapshots where household_code = p_code) then
    return false;
  end if;
  insert into public.household_members (household_code, user_id)
  values (p_code, auth.uid())
  on conflict do nothing;
  return true;
end;
$$;

revoke all on function public.save_household(text, jsonb, timestamptz, timestamptz) from public, anon;
grant execute on function public.save_household(text, jsonb, timestamptz, timestamptz) to authenticated;
revoke all on function public.join_household(text) from public, anon;
grant execute on function public.join_household(text) to authenticated;
revoke all on function public.is_household_member(text) from public, anon;
grant execute on function public.is_household_member(text) to authenticated;

-- ─── Pet share cards ─────────────────────────────────────────────────────────
-- An owner can share a read-only card about one pet (with a vet or a sitter) through a link or QR
-- code. Only what the owner picked is copied into the card. The link holds a random token; the
-- database keeps only its SHA-256 hash, so the table alone can't be turned back into links.
-- A card stops working when it expires (at most 30 days) or when the owner revokes it.

create table if not exists public.pet_shares (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  payload jsonb not null check (octet_length(payload::text) <= 65536),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  check (expires_at > created_at and expires_at <= created_at + interval '30 days')
);

-- No policies: nobody reads or writes the table directly. The functions below do it.
alter table public.pet_shares enable row level security;

create or replace function public.pet_share_hash(p_token text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
$$;

-- Creates a card. p_token must be long and random (the app uses 32 random bytes, base64url).
-- Returns 'ok', 'too_many' (over 50 cards still open for this user) or 'invalid'.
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

-- Revokes one of the caller's own cards. Returns false when the token isn't theirs.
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
  update public.pet_shares set revoked_at = now()
  where token_hash = public.pet_share_hash(p_token) and created_by = auth.uid() and revoked_at is null;
  return found;
end;
$$;

-- Reads a card by its token. Anyone with the link can call this, signed in or not. Returns null
-- for an unknown, expired or revoked card, without saying which.
create or replace function public.get_pet_share(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('payload', s.payload, 'expiresAt', s.expires_at)
  from public.pet_shares s
  where length(p_token) >= 32
    and s.token_hash = public.pet_share_hash(p_token)
    and s.revoked_at is null
    and s.expires_at > now();
$$;

revoke all on function public.create_pet_share(text, jsonb, timestamptz) from public, anon;
revoke all on function public.revoke_pet_share(text) from public, anon;
grant execute on function public.create_pet_share(text, jsonb, timestamptz) to authenticated;
grant execute on function public.revoke_pet_share(text) to authenticated;
grant execute on function public.get_pet_share(text) to anon, authenticated;
