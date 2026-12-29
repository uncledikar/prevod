-- Run this once in Supabase → SQL Editor if saving a word does nothing.
-- Tables already exist, but the Data API cannot write to them without grants.

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on table public.settings to authenticated, service_role;
grant select, insert, update, delete on table public.dictionaries to authenticated, service_role;
grant select, insert, update, delete on table public.dictionary_entries to authenticated, service_role;
grant select, insert, update, delete on table public.dictionary_translations to authenticated, service_role;
grant select, insert, update, delete on table public.trainings to authenticated, service_role;
grant select, insert, update, delete on table public.training_entries to authenticated, service_role;

-- Check: authenticated must appear for every table below.
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in (
    'settings',
    'dictionaries',
    'dictionary_entries',
    'dictionary_translations',
    'trainings',
    'training_entries'
  )
  and grantee in ('authenticated', 'anon', 'service_role')
order by table_name, grantee, privilege_type;
