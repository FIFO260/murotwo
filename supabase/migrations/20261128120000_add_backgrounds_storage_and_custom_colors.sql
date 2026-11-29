-- F7 M9 (vlastník, 28. 11. 2026): Storage pre vlastné pozadia, podlaha stmavenia a vlastné farby. Jeden push.
--
-- 1. Bucket `backgrounds` — privátny, max. 25 MB na súbor (fotku do 10 MB stráži backgrounds_size_check z M8),
--    súbory len pod '<user_id>/…'. Typy = lib/settings/background-files.ts (test ich drží zhodné): JPEG, PNG, WebP,
--    MP4 a QuickTime — iPhone posiela videá ako originál z galérie, zvyčajne HEVC v .mov (overené 28. 11. 2026 zo
--    zdrojov, na zariadení v bloku I); fotky appka aj tak prekóduje na JPEG. Cesta videa preto smie končiť .mov
--    (nahrádza backgrounds_storage_path_check z M8, ktorý pre video pripúšťal len .mp4).
-- 2. Policy na storage.objects (pravidlo z [[bezpecnost-financnych-dat]]): 4× vlastný priečinok `to authenticated`
--    + reštriktívna aal2 obmedzená na tento bucket. Žiadna policy pre anon.
-- 3. Podlaha stmavenia (štrukturálna záruka čitateľnosti): každé pozadie má min_scrim_pct z najjasnejšieho
--    (rozmazaného) miesta, ktoré zmeria klient pri nahrávaní (lib/theme/glass-floor); stmavenie pod ňu DB
--    odmietne.
--    Sklo tak nikdy nie je jasnejšie ako GLASS_CEILING a kontroly farieb platia nad akýmkoľvek pozadím.
-- 4. Vlastné farby: dva hex stĺpce (oba, alebo žiadny), theme 'custom' len s nimi. Čitateľnosť páru overuje
--    akcia (lib/theme/custom-colors) — DB stráži tvar, nie kontrast.

-- 1. Bucket ---------------------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'backgrounds', 'backgrounds', false, 26214400,
  array['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime']
);

-- 2. Policy na storage.objects ---------------------------------------------------------------------------------

create policy backgrounds_select_own on storage.objects for select to authenticated
  using (bucket_id = 'backgrounds' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy backgrounds_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'backgrounds' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy backgrounds_update_own on storage.objects for update to authenticated
  using (bucket_id = 'backgrounds' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'backgrounds' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy backgrounds_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'backgrounds' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Heslo samo nestačí ani na súbory. Obmedzené na tento bucket, aby nezasahovalo do iných (dnes žiadne nie sú).
create policy backgrounds_require_aal2 on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'backgrounds' or ((select auth.jwt()) ->> 'aal') = 'aal2')
  with check (bucket_id <> 'backgrounds' or ((select auth.jwt()) ->> 'aal') = 'aal2');

-- Video môže byť .mp4 aj .mov (fotka vždy .jpg po prekódovaní); M8 pripúšťal len .mp4.
alter table public.backgrounds
  drop constraint backgrounds_storage_path_check,
  add constraint backgrounds_storage_path_check check (
    (kind = 'image' and storage_path = user_id::text || '/' || id::text || '.jpg')
    or (kind = 'video' and storage_path in (
      user_id::text || '/' || id::text || '.mp4',
      user_id::text || '/' || id::text || '.mov'
    ))
  );

-- 3. Podlaha stmavenia ------------------------------------------------------------------------------------------

alter table public.backgrounds
  add column min_scrim_pct smallint not null default 20 check (min_scrim_pct between 20 and 80),
  add constraint backgrounds_scrim_floor_check check (scrim_pct >= min_scrim_pct);

-- 4. Vlastné farby ----------------------------------------------------------------------------------------------

alter table public.user_settings
  add column custom_accent text,
  add column custom_accent_contrast text,
  add constraint user_settings_custom_colors_check check (
    -- Výslovne `is not null`: `null ~ '…'` je null a null check prejde — jedna farba by inak prekĺzla.
    (custom_accent is null and custom_accent_contrast is null)
    or (
      custom_accent is not null and custom_accent_contrast is not null
      and custom_accent ~ '^#[0-9a-f]{6}$' and custom_accent_contrast ~ '^#[0-9a-f]{6}$'
    )
  ),
  add constraint user_settings_theme_check check (
    theme in ('ink-violet', 'midnight', 'amber', 'ember')
    or (theme = 'custom' and custom_accent is not null)
  );

-- Poistka pre Storage (bloky nižšie strážia len public): bucket je privátny a má presne týchto 5 policy.
do $$
begin
  if not exists (select 1 from storage.buckets where id = 'backgrounds' and not public) then
    raise exception 'Bucket backgrounds missing or public';
  end if;
  if (
    select count(*) from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname like 'backgrounds\_%'
      and roles = array['authenticated']::name[]
  ) <> 5 then
    raise exception 'Expected 5 backgrounds policies on storage.objects for authenticated only';
  end if;
  if exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects' and policyname = 'backgrounds_require_aal2'
      and (permissive <> 'RESTRICTIVE'
        or qual not like '%(( SELECT auth.jwt() AS jwt) ->> ''aal''::text)%'
        or with_check not like '%(( SELECT auth.jwt() AS jwt) ->> ''aal''::text)%')
  ) then
    raise exception 'backgrounds_require_aal2 is not restrictive or not in the wrapped form';
  end if;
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
