-- F6 A7 (vlastník, 25. 11. 2026):
-- 1) Kategória „Investície" (príjem aj výdavok) pre transakcie z obchodov, dividend a vkladov do Portu. Rozpočty,
--    mesačný súhrn a rozpad kategórií ju vynechávajú ako „Dlhy" a prevody; dividendy sa rátajú do zisku portfólia.
-- 2) assets.account_id: účet brokera (XTB, Trading212) — výber z účtov namiesto voľného textu, aby sa názvy
--    nerozišli; pri spravovanom portfóliu (Portu) účet, z ktorého idú vklady. Ten istý účet predvyplní
--    „Odpísať z účtu". Stĺpec broker ostáva len ako popis pre spravované portfólio.
-- Žiadna nová tabuľka; RLS, policy a require_aal2 ostávajú z F2 a M4.

alter table public.categories drop constraint categories_system_key_check;
alter table public.categories
  add constraint categories_system_key_check check (system_key is null or system_key in ('debts', 'investments'));

alter table public.assets add column account_id uuid;

alter table public.assets
  add constraint assets_account_id_user_id_fkey
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete set null (account_id);

create index assets_account_user_idx on public.assets (account_id, user_id);

-- Poistky (rovnaké ako M4): pri ktoromkoľvek náleze sa celá migrácia vráti.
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
end $$;
