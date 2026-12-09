-- PetCare MVP — Supabase Cloud Sync & Family Sharing Schema
-- Run this SQL in your Supabase SQL Editor to enable live cloud sync.

create table if not exists public.household_snapshots (
  household_code text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.household_snapshots enable row level security;

-- NOTE: For production apps with user accounts, restrict policies using auth.uid().
-- This starter policy enables invite-code based family sharing with the anon key.
create policy "Allow household read by invite code"
  on public.household_snapshots
  for select
  using (true);

create policy "Allow household upsert by invite code"
  on public.household_snapshots
  for insert
  with check (length(household_code) >= 6);

create policy "Allow household update by invite code"
  on public.household_snapshots
  for update
  using (length(household_code) >= 6);
