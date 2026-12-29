-- Custom trainings for an existing Prevod database.
-- Run in Supabase → SQL Editor → New query → paste all → Run.

create table if not exists public.trainings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  dictionary_id uuid not null references public.dictionaries on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.training_entries (
  training_id uuid not null references public.trainings on delete cascade,
  entry_id uuid not null references public.dictionary_entries on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (training_id, entry_id)
);

create index if not exists trainings_dictionary_idx
  on public.trainings (dictionary_id);
create index if not exists training_entries_entry_idx
  on public.training_entries (entry_id);

alter table public.trainings enable row level security;
alter table public.training_entries enable row level security;

drop policy if exists trainings_own on public.trainings;
create policy trainings_own on public.trainings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists training_entries_own on public.training_entries;
create policy training_entries_own on public.training_entries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

grant select, insert, update, delete on table public.trainings to authenticated, service_role;
grant select, insert, update, delete on table public.training_entries to authenticated, service_role;

notify pgrst, 'reload schema';
