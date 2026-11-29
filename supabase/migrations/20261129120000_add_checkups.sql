-- F8 Prehliadky (29. 11. 2026): preventívne prehliadky ako časť Kalendára.
--
--   * checkups — druh prehliadky: názov, voliteľne lekár a miesto, interval v mesiacoch a koľko dní pred termínom
--     sa má ukázať „treba sa objednať" (remind_days_before, predvolene 30).
--   * checkup_visits — história návštev; posledná návšteva = max(visited_on). „Bol som" pridá riadok, „Vrátiť"
--     ho zmaže a interval sa prepočíta sám.
--   * events.checkup_id — objednaný termín je obyčajná udalosť s odkazom na druh prehliadky; vždy jednorazová
--     (opakovanie rieši interval), preto events_checkup_one_off_check.
--
-- Súkromie: len druh, lekár/miesto a dátumy — žiadne diagnózy, výsledky ani zdravotné poznámky (žiadny stĺpec na
-- voľný text okrem názvu, lekára a miesta). Zmazanie druhu nechá termín v kalendári ako bežnú udalosť; zmazanie
-- udalosti nechá návštevu v histórii.

create table public.checkups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60 and name = btrim(name)),
  doctor text check (doctor is null or (char_length(doctor) between 1 and 80 and doctor = btrim(doctor))),
  place text check (place is null or (char_length(place) between 1 and 80 and place = btrim(place))),
  interval_months smallint not null check (interval_months between 1 and 120),
  remind_days_before smallint not null default 30 check (remind_days_before between 0 and 365),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create index checkups_user_idx on public.checkups (user_id);

-- Cieľ kompozitných FK z checkup_visits (rovnaký vzor ako M5).
alter table public.events add constraint events_id_user_id_key unique (id, user_id);

create table public.checkup_visits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  checkup_id uuid not null,
  visited_on date not null,
  -- Termín, z ktorého sa návšteva zapísala („Bol som" na udalosti); null = zapísaná zo zoznamu.
  event_id uuid,
  created_at timestamptz not null default now(),
  constraint checkup_visits_checkup_fk foreign key (checkup_id, user_id)
    references public.checkups (id, user_id) on delete cascade,
  constraint checkup_visits_event_fk foreign key (event_id, user_id)
    references public.events (id, user_id) on delete set null (event_id),
  -- Jedinečnosť vždy s user_id: inak by cudzí používateľ s uhádnutým id dostal „duplicate key" namiesto chyby FK
  -- a dozvedel sa, že návšteva existuje. Oba kľúče zároveň slúžia ako index pre FK.
  constraint checkup_visits_checkup_day_key unique (checkup_id, user_id, visited_on), -- ten istý deň = jedna návšteva
  constraint checkup_visits_event_key unique (event_id, user_id)                      -- jeden termín = jedna návšteva
);

create index checkup_visits_user_idx on public.checkup_visits (user_id);

alter table public.events
  add column checkup_id uuid,
  add constraint events_checkup_fk foreign key (checkup_id, user_id)
    references public.checkups (id, user_id) on delete set null (checkup_id),
  add constraint events_checkup_one_off_check check (checkup_id is null or rrule is null);

create index events_checkup_user_idx on public.events (checkup_id, user_id);

do $$
declare
  t text;
  own constant text := 'user_id = (select auth.uid())';
  aal2 constant text := '((select auth.jwt()) ->> ''aal'') = ''aal2''';
begin
  foreach t in array array['checkups', 'checkup_visits'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (%s)', t || '_select_own', t, own);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (%s)', t || '_insert_own', t, own
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (%s) with check (%s)',
      t || '_update_own', t, own, own
    );
    execute format('create policy %I on public.%I for delete to authenticated using (%s)', t || '_delete_own', t, own);
    execute format(
      'create policy require_aal2 on public.%I as restrictive for all to authenticated using (%s) with check (%s)',
      t, aal2, aal2
    );
  end loop;
  execute 'create trigger checkups_set_updated_at before update on public.checkups
    for each row execute function public.set_updated_at()';
end $$;

-- Granty explicitne (default privileges z M8a ich dávajú, ale nespoliehame sa na poradie projektov).
grant select, insert, update, delete on public.checkups, public.checkup_visits to authenticated;

-- Poistky: pri ktoromkoľvek náleze sa celá migrácia vráti.
-- Kópia tohto bloku patrí na koniec KAŽDEJ novej migrácie (test supabase/checks/migration-safety.test.ts
-- overí, že najnovšia migrácia ho obsahuje doslova). Zmena pravidla = zmena tu + v novej migrácii.
do $$
declare
  found text;
begin
  -- a) každá tabuľka v public má zapnuté RLS a require_aal2 v obalenom tvare (qual aj with check)
  select string_agg(c.relname, ', ' order by c.relname) into found
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
    and (
      not c.relrowsecurity
      or not exists (
        select 1 from pg_policies p
        where p.schemaname = 'public' and p.tablename = c.relname
          and p.policyname = 'require_aal2' and p.permissive = 'RESTRICTIVE'
          and p.qual like '%(( SELECT auth.jwt() AS jwt) ->> ''aal''::text)%'
          and p.with_check like '%(( SELECT auth.jwt() AS jwt) ->> ''aal''::text)%'
      )
    );
  if found is not null then raise exception 'RLS or wrapped require_aal2 missing: %', found; end if;
  -- a2) žiadna policy v public neplatí pre rolu public/anon (len authenticated)
  select string_agg(p.tablename || '.' || p.policyname, ', ') into found
  from pg_policies p
  where p.schemaname = 'public' and not (p.roles = array['authenticated']::name[]);
  if found is not null then raise exception 'Policies not limited to authenticated: %', found; end if;
  -- b) žiadnu funkciu v public nemôže anon ani authenticated zavolať priamo
  select string_agg(p.oid::regprocedure::text, ', ') into found
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace
    and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'));
  if found is not null then raise exception 'Functions executable by anon/authenticated: %', found; end if;
  -- c) budúce funkcie od postgres: žiadny default EXECUTE pre PUBLIC, anon ani authenticated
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
  -- d) každá FK v public má index začínajúci presne jej stĺpcami (v poradí)
  select string_agg(con.conname, ', ' order by con.conname) into found
  from pg_constraint con
  where con.contype = 'f' and con.connamespace = 'public'::regnamespace
    and not exists (
      select 1 from pg_index i
      where i.indrelid = con.conrelid
        and (string_to_array(i.indkey::text, ' ')::int2[])[1:cardinality(con.conkey)] = con.conkey
    );
  if found is not null then raise exception 'Foreign keys without a covering index: %', found; end if;
  -- e) FK medzi tabuľkami v public je kompozitná (x_id, user_id) → (id, user_id): riadok nesmie odkazovať na
  --    riadok iného používateľa. FK na auth.users (samotné user_id) sa netýka.
  select string_agg(con.conname, ', ' order by con.conname) into found
  from pg_constraint con
  where con.contype = 'f' and con.connamespace = 'public'::regnamespace
    and con.confrelid in (select oid from pg_class where relnamespace = 'public'::regnamespace)
    and not (
      cardinality(con.conkey) = 2
      and exists (
        select 1 from pg_attribute a
        where a.attrelid = con.conrelid and a.attnum = con.conkey[2] and a.attname = 'user_id'
      )
      and exists (
        select 1 from pg_attribute a
        where a.attrelid = con.confrelid and a.attnum = con.confkey[2] and a.attname = 'user_id'
      )
    );
  if found is not null then raise exception 'Single-column (non user-scoped) foreign keys: %', found; end if;
  -- f) set null nikdy nenuluje user_id: každá ON DELETE SET NULL v public má zoznam stĺpcov bez user_id
  select string_agg(con.conname, ', ' order by con.conname) into found
  from pg_constraint con
  where con.contype = 'f' and con.connamespace = 'public'::regnamespace and con.confdeltype = 'n'
    and (
      con.confdelsetcols is null
      or exists (
        select 1 from pg_attribute a
        where a.attrelid = con.conrelid and a.attnum = any (con.confdelsetcols) and a.attname = 'user_id'
      )
    );
  if found is not null then raise exception 'ON DELETE SET NULL would null user_id: %', found; end if;
  -- g) každá tabuľka v public: authenticated má select, insert, update, delete (inak 42501 v appke — nové
  --    Supabase projekty ich už nedávajú automaticky); anon nemá na tabuľke ani stĺpcoch nič
  select string_agg(c.relname, ', ' order by c.relname) into found
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
    -- has_table_privilege so zoznamom práv = ktorékoľvek z nich, preto každé zvlášť
    and not (
      has_table_privilege('authenticated', c.oid, 'select') and has_table_privilege('authenticated', c.oid, 'insert')
      and has_table_privilege('authenticated', c.oid, 'update') and has_table_privilege('authenticated', c.oid, 'delete')
    );
  if found is not null then raise exception 'Tables missing select/insert/update/delete for authenticated: %', found; end if;
  select string_agg(c.relname, ', ' order by c.relname) into found
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f')
    and (
      has_table_privilege('anon', c.oid, 'select, insert, update, delete, truncate, references, trigger')
      or has_any_column_privilege('anon', c.oid, 'select, insert, update, references')
    );
  if found is not null then raise exception 'Relations accessible to anon: %', found; end if;
  -- h) budúce tabuľky od postgres: default dáva authenticated select/insert/update/delete, PUBLIC ani anon nič
  select string_agg(coalesce(nullif(a.grantee, 0)::regrole::text, 'PUBLIC'), ', ') into found
  from pg_default_acl d, aclexplode(d.defaclacl) a
  where d.defaclrole = 'postgres'::regrole and d.defaclnamespace = 'public'::regnamespace
    and d.defaclobjtype = 'r'
    and (a.grantee = 0 or a.grantee = 'anon'::regrole);
  if found is not null then raise exception 'Default privileges on new tables granted to: %', found; end if;
  if (
    select count(distinct a.privilege_type)
    from pg_default_acl d, aclexplode(d.defaclacl) a
    where d.defaclrole = 'postgres'::regrole and d.defaclnamespace = 'public'::regnamespace
      and d.defaclobjtype = 'r' and a.grantee = 'authenticated'::regrole
      and a.privilege_type in ('SELECT', 'INSERT', 'UPDATE', 'DELETE')
  ) <> 4 then
    raise exception 'Default privileges on new tables do not give authenticated select/insert/update/delete';
  end if;
end $$;
