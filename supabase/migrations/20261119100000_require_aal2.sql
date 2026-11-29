-- F5.5 blok M: MFA vynútené aj v databáze, nielen v appke.
--
-- Bez tohto by samotné heslo (aal1 JWT) + verejný publishable kľúč stačili na
-- čítanie všetkého priamo cez PostgREST (/rest/v1/…), úplne mimo Next.
--
-- 1. Existujúce policy *_own: `to authenticated` (predtým public, teda aj anon)
--    a `(select auth.uid())` — vyhodnotí sa raz na dotaz, nie na riadok
--    (Performance Advisor `auth_rls_initplan`). Názvy a príkazy ostávajú.
-- 2. Na každej tabuľke reštriktívna policy `require_aal2`: AND s *_own, takže
--    riadok vidí/mení len vlastník a len s aal2 session.
-- 3. Rola anon nemá v schéme public žiadne práva — ani na budúce tabuľky.
--    Appka anon nepoužíva: prihlásenie ide cez Auth API, téma z cookie.
--
-- Pravidlo (konvencie): každá nová tabuľka dostane RLS, *_own policy
-- `to authenticated` a `require_aal2`. Kontrola na konci to vynúti pre všetky.

do $$
declare
  t text;
  own constant text := 'user_id = (select auth.uid())';
  aal2 constant text := '(select auth.jwt() ->> ''aal'') = ''aal2''';
begin
  foreach t in array array[
    'user_settings',
    'accounts', 'categories', 'recurring_payments', 'transactions', 'budgets',
    'projects', 'tags', 'tasks', 'task_tags',
    'goals', 'goal_milestones', 'habits', 'habit_logs',
    'events', 'calendar_sources', 'calendar_source_calendars', 'external_events'
  ] loop
    execute format('alter policy %I on public.%I to authenticated using (%s)', t || '_select_own', t, own);
    execute format('alter policy %I on public.%I to authenticated with check (%s)', t || '_insert_own', t, own);
    -- task_tags nemá update policy (väzba sa len vkladá a maže).
    if t <> 'task_tags' then
      execute format(
        'alter policy %I on public.%I to authenticated using (%s) with check (%s)', t || '_update_own', t, own, own
      );
    end if;
    execute format('alter policy %I on public.%I to authenticated using (%s)', t || '_delete_own', t, own);

    execute format(
      'create policy require_aal2 on public.%I as restrictive for all to authenticated using (%s) with check (%s)',
      t, aal2, aal2
    );
  end loop;
end $$;

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all functions in schema public from anon;

-- Budúce objekty vytvorené rolou postgres (migrácie) — Supabase im inak dá anon granty automaticky.
alter default privileges for role postgres in schema public revoke all on tables from anon;
alter default privileges for role postgres in schema public revoke all on sequences from anon;
alter default privileges for role postgres in schema public revoke all on functions from anon;

-- Poistka: žiadna tabuľka v public bez RLS a bez require_aal2 (aj keby v zozname vyššie chýbala).
do $$
declare
  missing text;
begin
  select string_agg(c.relname, ', ' order by c.relname) into missing
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind = 'r'
    and (
      not c.relrowsecurity
      or not exists (
        select 1 from pg_policies p
        where p.schemaname = 'public' and p.tablename = c.relname
          and p.policyname = 'require_aal2' and p.permissive = 'RESTRICTIVE'
      )
    );
  if missing is not null then
    raise exception 'Tables without RLS or require_aal2: %', missing;
  end if;
end $$;
