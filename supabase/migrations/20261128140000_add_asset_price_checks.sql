-- F7 blok J (vlastník, 28. 11. 2026): ceny EODHD najviac raz denne na symbol, pamäť v DB.
--
-- Free plán EODHD má 20 volaní denne. Doteraz sa volalo vždy, keď posledná uložená záverečná cena bola staršia
-- ako posledný očakávaný obchodný deň — cez sviatok burzy žiadna nová cena nepríde, takže každé otvorenie appky by
-- minulo ďalšie volanie. Odteraz si aktívum pamätá deň poslednej kontroly (aj neúspešnej) a chybu z nej:
--   * prices_checked_on — v ten deň sa už EODHD pre toto aktívum nevolá (ani tlačidlom „Obnoviť ceny");
--   * price_check_error — posledná trvalá chyba (neznámy symbol, neplatný kľúč, vyčerpaný limit) pre tichú
--     poznámku v UI bez ďalšieho volania; null = posledná kontrola prešla.
-- Výpadok siete / 5xx deň neoznačí (ďalšie otvorenie skúsi znova). Žiadna nová tabuľka ani FK; RLS a
-- require_aal2 z M4 platia.

alter table public.assets
  add column prices_checked_on date,
  add column price_check_error text check (
    price_check_error is null
    or price_check_error in ('not_found', 'invalid_key', 'rate_limited', 'invalid_response')
  );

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
