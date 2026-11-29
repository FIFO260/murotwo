-- F5.5 blok M2: nálezy Security a Performance Advisora po M a M1 (19. 11. 2026).
--
-- 1. require_aal2: rovnaké pravidlo, len do (select …) sa obalí samotné volanie auth.jwt() — tvar, ktorý
--    Performance Advisor (auth_rls_initplan) uzná ako vyhodnotený raz na dotaz.
-- 2. Funkcie: EXECUTE má v Postgrese default PUBLIC a anon/authenticated ho dedia — revoke v M (len z anon)
--    preto funkcie nezatvoril. Nikto ich nevolá priamo (appka nemá žiadne .rpc()); trigger ani event trigger
--    EXECUTE pri spustení nekontrolujú (overené), takže set_updated_at aj Supabase `ensure_rls` →
--    rls_auto_enable() fungujú ďalej. To isté pre budúce funkcie vytvorené rolou postgres.
-- 3. Indexy pre všetky FK v public (Performance Advisor unindexed_foreign_keys): index začínajúci presne
--    stĺpcami FK v ich poradí. Jednostĺpcové indexy, ktoré nový (x_id, user_id) úplne nahrádza, sa rušia.
--    Nepoužité indexy (events/external_events *_user_start_at_idx, tasks_user_status_idx) ostávajú — mladá DB.

do $$
declare
  t text;
  aal2 constant text := '((select auth.jwt()) ->> ''aal'') = ''aal2''';
begin
  foreach t in array array[
    'user_settings',
    'accounts', 'categories', 'recurring_payments', 'transactions', 'budgets',
    'projects', 'tags', 'tasks', 'task_tags',
    'goals', 'goal_milestones', 'habits', 'habit_logs',
    'events', 'calendar_sources', 'calendar_source_calendars', 'external_events'
  ] loop
    execute format('alter policy require_aal2 on public.%I using (%s) with check (%s)', t, aal2, aal2);
  end loop;
end $$;

revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from public, anon, authenticated;

-- Financie
create index accounts_user_idx on public.accounts (user_id);
create index categories_user_idx on public.categories (user_id);
create index categories_parent_user_idx on public.categories (parent_id, user_id);
create index recurring_payments_account_user_idx on public.recurring_payments (account_id, user_id);
create index recurring_payments_category_user_idx on public.recurring_payments (category_id, user_id);
drop index public.transactions_account_idx;
create index transactions_account_user_idx on public.transactions (account_id, user_id);
create index transactions_category_user_idx on public.transactions (category_id, user_id);
create index transactions_recurring_payment_user_idx on public.transactions (recurring_payment_id, user_id);
create index budgets_category_user_idx on public.budgets (category_id, user_id);

-- Úlohy (tasks_generated_from_uq je čiastočný — FK index ho nenahrádza ani naopak)
drop index public.tasks_project_idx;
create index tasks_project_user_idx on public.tasks (project_id, user_id);
drop index public.tasks_parent_idx;
create index tasks_parent_user_idx on public.tasks (parent_id, user_id);
create index tasks_generated_from_user_idx on public.tasks (generated_from_task_id, user_id);
create index tasks_goal_user_idx on public.tasks (goal_id, user_id);
create index task_tags_task_user_idx on public.task_tags (task_id, user_id);
drop index public.task_tags_tag_idx;
create index task_tags_tag_user_idx on public.task_tags (tag_id, user_id);
create index task_tags_user_idx on public.task_tags (user_id);

-- Ciele a návyky
create index goal_milestones_goal_user_idx on public.goal_milestones (goal_id, user_id);
create index goal_milestones_user_idx on public.goal_milestones (user_id);
drop index public.habits_goal_idx;
create index habits_goal_user_idx on public.habits (goal_id, user_id);
create index habit_logs_habit_user_idx on public.habit_logs (habit_id, user_id);

-- Kalendár
create index calendar_source_calendars_source_user_idx on public.calendar_source_calendars (source_id, user_id);
create index calendar_source_calendars_user_idx on public.calendar_source_calendars (user_id);
create index external_events_source_calendar_user_idx on public.external_events (source_calendar_id, user_id);

-- Poistky: pri ktoromkoľvek náleze sa celá migrácia vráti.
do $$
declare
  found text;
begin
  -- a) každá tabuľka v public má require_aal2, a to v obalenom tvare (qual aj with check)
  select string_agg(c.relname, ', ' order by c.relname) into found
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
    and not exists (
      select 1 from pg_policies p
      where p.schemaname = 'public' and p.tablename = c.relname
        and p.policyname = 'require_aal2' and p.permissive = 'RESTRICTIVE'
        and p.qual like '%(( SELECT auth.jwt() AS jwt) ->> ''aal''::text)%'
        and p.with_check like '%(( SELECT auth.jwt() AS jwt) ->> ''aal''::text)%'
    );
  if found is not null then raise exception 'require_aal2 missing or not in the wrapped form: %', found; end if;

  -- b) žiadnu funkciu v public nemôže anon ani authenticated zavolať priamo
  select string_agg(p.oid::regprocedure::text, ', ') into found
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'));
  if found is not null then raise exception 'Functions executable by anon/authenticated: %', found; end if;

  -- c) budúce funkcie od postgres: žiadny default EXECUTE pre PUBLIC, anon ani authenticated. Záznam
  --    v pg_default_acl musí existovať — bez neho platí vstavaný default, a ten dáva EXECUTE PUBLIC.
  if not exists (
    select 1 from pg_default_acl
    where defaclrole = 'postgres'::regrole and defaclnamespace = 'public'::regnamespace and defaclobjtype = 'f'
  ) then
    raise exception 'No default privileges for functions of postgres in public — PUBLIC would get EXECUTE';
  end if;
  select string_agg(coalesce(nullif(a.grantee, 0)::regrole::text, 'PUBLIC'), ', ') into found
  from pg_default_acl d, aclexplode(d.defaclacl) a
  where d.defaclrole = 'postgres'::regrole and d.defaclnamespace = 'public'::regnamespace
    and d.defaclobjtype = 'f'
    and (a.grantee = 0 or a.grantee in ('anon'::regrole, 'authenticated'::regrole));
  if found is not null then raise exception 'Default EXECUTE on new functions still granted to: %', found; end if;

  -- d) každá FK v public má index začínajúci presne jej stĺpcami (v poradí) — rovnaké pravidlo ako Advisor,
  --    ktorý berie aj čiastočný index (events, calendar_sources: user_id len v čiastočných indexoch; ten lookup
  --    by potreboval len výmaz používateľa, ktorý sa v tejto appke nedeje)
  select string_agg(con.conname, ', ' order by con.conname) into found
  from pg_constraint con
  where con.contype = 'f' and con.connamespace = 'public'::regnamespace
    and not exists (
      select 1 from pg_index i
      where i.indrelid = con.conrelid
        and (string_to_array(i.indkey::text, ' ')::int2[])[1:cardinality(con.conkey)] = con.conkey
    );
  if found is not null then raise exception 'Foreign keys without a covering index: %', found; end if;
end $$;
