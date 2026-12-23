-- Prevod schema: settings, per-native-language dictionaries, study stats.
-- Run in Supabase → SQL Editor → New query → paste all → Run.

create table if not exists public.settings (
  user_id uuid primary key references auth.users on delete cascade,
  theme text not null default 'light' check (theme in ('light', 'dark')),
  language text check (
    language is null
    or language in ('ru', 'sr', 'en', 'fr', 'es', 'zh', 'th')
  ),
  updated_at timestamptz not null default now()
);

create table if not exists public.dictionaries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  native_lang text not null check (native_lang in ('ru', 'sr', 'en', 'fr', 'es', 'zh', 'th')),
  source_lang text not null check (source_lang in ('ru', 'sr', 'en', 'fr', 'es', 'zh', 'th')),
  created_at timestamptz not null default now(),
  unique (user_id, native_lang, source_lang),
  check (native_lang <> source_lang)
);

create table if not exists public.dictionary_entries (
  id uuid primary key default gen_random_uuid(),
  dictionary_id uuid not null references public.dictionaries on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  source_text text not null,
  source_normalized text not null,
  in_study boolean not null default true,
  knowledge_score real not null default 0 check (knowledge_score >= 0 and knowledge_score <= 100),
  times_seen integer not null default 0,
  times_correct integer not null default 0,
  last_score real,
  last_reviewed_at timestamptz,
  learned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (dictionary_id, source_normalized)
);

create table if not exists public.dictionary_translations (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.dictionary_entries on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  translation_text text not null,
  explanation text,
  examples jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists dictionaries_user_native_idx
  on public.dictionaries (user_id, native_lang);
create index if not exists dictionary_entries_dict_idx
  on public.dictionary_entries (dictionary_id);
create index if not exists dictionary_entries_user_idx
  on public.dictionary_entries (user_id);
create index if not exists dictionary_translations_entry_idx
  on public.dictionary_translations (entry_id);

alter table public.settings enable row level security;
alter table public.dictionaries enable row level security;
alter table public.dictionary_entries enable row level security;
alter table public.dictionary_translations enable row level security;

drop policy if exists settings_own on public.settings;
create policy settings_own on public.settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists dictionaries_own on public.dictionaries;
create policy dictionaries_own on public.dictionaries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists dictionary_entries_own on public.dictionary_entries;
create policy dictionary_entries_own on public.dictionary_entries
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists dictionary_translations_own on public.dictionary_translations;
create policy dictionary_translations_own on public.dictionary_translations
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- New Supabase projects do not expose tables to the Data API until these grants exist.
grant select, insert, update, delete on table public.settings to authenticated, service_role;
grant select, insert, update, delete on table public.dictionaries to authenticated, service_role;
grant select, insert, update, delete on table public.dictionary_entries to authenticated, service_role;
grant select, insert, update, delete on table public.dictionary_translations to authenticated, service_role;
