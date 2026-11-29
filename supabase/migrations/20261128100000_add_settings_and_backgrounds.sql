-- F7 M8 (vlastník, 27.–28. 11. 2026, shape N0): nastavenia a vlastné pozadia.
--
-- Rozhodnutia N0:
--   * Téma = len farby (pár akcentov). Pozadie sa volí zvlášť: vstavané video (background_id = null) alebo jedno
--     z max. 5 vlastných (fotka alebo video). Vstavané sa do limitu neráta a nie je riadkom v backgrounds.
--   * Limit 5 stráži akcia aj DB: before insert trigger so zámkom na používateľa (súbežné inserty).
--   * Fotky sa na klientovi prekódujú na JPEG (≤ 3840 px, ≤ 10 MB); video MP4 ≤ 25 MB + JPEG poster.
-- Súbory sú v Storage (bucket backgrounds, M9) pod '<user_id>/…'; tu sú len metadáta.
--
-- Pravidlá F5.5 + M8a: RLS, 4× *_own `to authenticated` s (select auth.uid()), reštriktívna require_aal2
-- v obalenom tvare, kompozitné FK (x_id, user_id) s `set null (x_id)`, index pre každú FK, granty pre
-- authenticated (default privileges ich dávajú, poistka g) to overí), funkcie bez EXECUTE pre anon/authenticated.

create table public.backgrounds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('image', 'video')),
  name text not null check (char_length(name) between 1 and 60),
  storage_path text not null,
  -- Len video: snímka z ~1. sekundy (JPEG), zobrazuje sa pred spustením a pri „len poster".
  poster_path text,
  size_bytes bigint not null check (size_bytes > 0),
  width integer check (width is null or width between 1 and 7680),
  height integer check (height is null or height between 1 and 7680),
  scrim_pct smallint not null default 45 check (scrim_pct between 20 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (storage_path),
  constraint backgrounds_poster_kind_check check ((kind = 'video') = (poster_path is not null)),
  constraint backgrounds_size_check check ((kind = 'video' and size_bytes <= 26214400) or (kind = 'image' and size_bytes <= 10485760)),
  -- Cesta vždy v priečinku vlastníka: '<user_id>/<id>.mp4|.jpg', poster '<user_id>/<id>-poster.jpg'.
  constraint backgrounds_storage_path_check check (storage_path = user_id::text || '/' || id::text || case kind when 'video' then '.mp4' else '.jpg' end),
  constraint backgrounds_poster_path_check check (poster_path is null or poster_path = user_id::text || '/' || id::text || '-poster.jpg')
);

create index backgrounds_user_created_idx on public.backgrounds (user_id, created_at);

-- Limit 5 vlastných pozadí na používateľa. Zámok na user_id serializuje súbežné inserty (dve karty naraz).
create function public.enforce_backgrounds_limit()
returns trigger language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('backgrounds:' || new.user_id::text, 0));
  if (select count(*) from public.backgrounds where user_id = new.user_id) >= 5 then
    raise exception 'backgrounds_limit' using errcode = 'check_violation',
      hint = 'Najviac 5 vlastných pozadí — najprv jedno zmaž.';
  end if;
  return new;
end;
$$;

revoke execute on function public.enforce_backgrounds_limit() from public, anon, authenticated;

create trigger backgrounds_enforce_limit
  before insert on public.backgrounds
  for each row execute function public.enforce_backgrounds_limit();

-- Nastavenia: aktívne pozadie (null = vstavané video), video na mobile, jednoklávesové skratky kalendára.
alter table public.user_settings
  add column background_id uuid,
  add column video_on_mobile boolean not null default true,
  add column keyboard_shortcuts boolean not null default true,
  add constraint user_settings_background_fk foreign key (background_id, user_id)
    references public.backgrounds (id, user_id) on delete set null (background_id);

create index user_settings_background_user_idx on public.user_settings (background_id, user_id);

-- Vlastný názov zdroja kalendára (.ics má dnes len maskovanú URL v account_label).
alter table public.calendar_sources
  add column display_name text check (display_name is null or char_length(display_name) between 1 and 60);

-- RLS, policy a updated_at trigger — rovnaký tvar ako M4 ----------------------------------------------------

do $$
declare
  t constant text := 'backgrounds';
  own constant text := 'user_id = (select auth.uid())';
  aal2 constant text := '((select auth.jwt()) ->> ''aal'') = ''aal2''';
begin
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
  execute format(
    'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
    t || '_set_updated_at', t
  );
end $$;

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
