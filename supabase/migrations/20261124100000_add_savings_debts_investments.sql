-- F6 blok A4 (M4): sporiace ciele, dlhy, investície a plán sporenia/investovania.
-- Poradie podľa FK závislosti: savings_goals → savings_contributions → contacts → debts → debt_payments →
-- assets → investment_transactions → asset_prices → investment_plans → investment_plan_allocations.
--
-- Pravidlá F5.5 pre každú novú tabuľku (konvencie, záväzné):
--   * RLS + 4 policy *_own `to authenticated` s user_id = (select auth.uid()) + reštriktívna require_aal2
--     v obalenom tvare ((select auth.jwt()) ->> 'aal');
--   * odkaz na používateľskú tabuľku len kompozitnou FK (x_id, user_id) → (id, user_id), set null v tvare
--     `set null (x_id)`, aby sa user_id nikdy nenulovalo;
--   * index začínajúci stĺpcami každej FK (aj user_id → auth.users).
-- Peniaze bigint v centoch; množstvá a jednotkové ceny numeric(28,10).
--
-- Zámerne bez tabuľky fx_rates: kurzy ECB sú verejné dáta (Frankfurter cez 'use cache'), cost basis je zmrazený
-- v amount_eur_cents. Investičný nákup nevytvára pohyb na účte sám — transaction_id je voliteľné prepojenie.

-- transactions je od teraz cieľom kompozitných FK (vklad, splátka, investičná transakcia → transakcia).
alter table public.transactions add constraint transactions_id_user_id_key unique (id, user_id);

-- Sporiace ciele ---------------------------------------------------------------------------------------------

create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  target_cents bigint not null check (target_cents > 0),
  target_date date,
  -- Voliteľne účet, na ktorom sa šetrí (len informácia + predvoľba pre prevod pri vklade).
  account_id uuid,
  -- Prepojenie na všeobecný cieľ (F4): progres cieľa dostane kategóriu `savings`.
  goal_id uuid,
  icon text,
  color text,
  status text not null default 'active' check (status in ('active', 'reached', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete set null (account_id),
  foreign key (goal_id, user_id) references public.goals (id, user_id) on delete set null (goal_id)
);

create index savings_goals_user_status_idx on public.savings_goals (user_id, status);
create index savings_goals_account_user_idx on public.savings_goals (account_id, user_id);
create index savings_goals_goal_user_idx on public.savings_goals (goal_id, user_id);

create table public.savings_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  savings_goal_id uuid not null,
  -- Záporné = výber zo sporenia.
  amount_cents bigint not null check (amount_cents <> 0),
  date date not null,
  note text check (note is null or char_length(note) <= 500),
  -- Voliteľne transakcia (prevod na sporiaci účet), ktorá vklad zaznamenala aj v účtoch.
  transaction_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (savings_goal_id, user_id) references public.savings_goals (id, user_id) on delete cascade,
  foreign key (transaction_id, user_id) references public.transactions (id, user_id) on delete set null (transaction_id)
);

create index savings_contributions_goal_user_idx on public.savings_contributions (savings_goal_id, user_id);
create index savings_contributions_transaction_user_idx on public.savings_contributions (transaction_id, user_id);
create index savings_contributions_user_date_idx on public.savings_contributions (user_id, date);

-- Dlhy -------------------------------------------------------------------------------------------------------

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name),
  unique (id, user_id)
);

create table public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  -- restrict: osoba s dlhmi sa nedá zmazať potichu (história dlhov by zmizla).
  contact_id uuid not null,
  direction text not null check (direction in ('i_owe', 'owes_me')),
  amount_cents bigint not null check (amount_cents > 0),
  description text check (description is null or char_length(description) <= 200),
  date date not null,
  due_date date,
  -- Stav nastavuje len akcia: splátky >= suma → settled; „Odpustiť" → forgiven.
  status text not null default 'open' check (status in ('open', 'settled', 'forgiven')),
  settled_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'open') = (settled_at is null)),
  unique (id, user_id),
  foreign key (contact_id, user_id) references public.contacts (id, user_id) on delete restrict
);

create index debts_user_status_due_idx on public.debts (user_id, status, due_date);
create index debts_contact_user_idx on public.debts (contact_id, user_id);

create table public.debt_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  debt_id uuid not null,
  amount_cents bigint not null check (amount_cents > 0),
  date date not null,
  note text check (note is null or char_length(note) <= 500),
  transaction_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (debt_id, user_id) references public.debts (id, user_id) on delete cascade,
  foreign key (transaction_id, user_id) references public.transactions (id, user_id) on delete set null (transaction_id)
);

create index debt_payments_debt_user_idx on public.debt_payments (debt_id, user_id);
create index debt_payments_transaction_user_idx on public.debt_payments (transaction_id, user_id);
create index debt_payments_user_idx on public.debt_payments (user_id);

-- Investície -------------------------------------------------------------------------------------------------

create table public.assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null check (char_length(symbol) between 1 and 30),
  name text not null check (char_length(name) between 1 and 120),
  -- managed = spravované portfólio (Portu): len vklady/výbery a snímky celkovej hodnoty, žiadne kusy.
  kind text not null check (kind in ('etf', 'stock', 'crypto', 'managed')),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  price_provider text not null check (price_provider in ('eodhd', 'coingecko', 'manual')),
  -- Identifikátor u poskytovateľa ('VWCE.XETRA', 'bitcoin'); pri manual nepovinný.
  provider_id text check (provider_id is null or char_length(provider_id) <= 60),
  -- Len popis (XTB, Trading212, Portu…).
  broker text check (broker is null or char_length(broker) <= 40),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind <> 'managed' or price_provider = 'manual'),
  check (price_provider = 'manual' or provider_id is not null),
  unique (user_id, kind, symbol),
  unique (id, user_id)
);

create table public.investment_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  -- restrict: aktívum s históriou sa archivuje, nemaže.
  asset_id uuid not null,
  account_id uuid,
  -- contribution/withdrawal len pre kind 'managed', buy/sell len pre ostatné — vynúti Zod v akcii
  -- (kontrola naprieč tabuľkami by potrebovala trigger).
  type text not null check (type in ('buy', 'sell', 'dividend', 'fee', 'contribution', 'withdrawal')),
  date date not null,
  quantity numeric(28, 10),
  -- Celková suma v mene transakcie, bez poplatku.
  amount_cents bigint not null check (amount_cents >= 0),
  fee_cents bigint not null default 0 check (fee_cents >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  -- Zmrazené kurzom ECB ku dňu transakcie — cost basis sa neprepočítava pri zmene kurzu.
  amount_eur_cents bigint not null check (amount_eur_cents >= 0),
  fee_eur_cents bigint not null default 0 check (fee_eur_cents >= 0),
  transaction_id uuid,
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((type in ('buy', 'sell')) = (quantity is not null and quantity > 0)),
  check (type = 'fee' or amount_cents > 0),
  foreign key (asset_id, user_id) references public.assets (id, user_id) on delete restrict,
  foreign key (account_id, user_id) references public.accounts (id, user_id) on delete set null (account_id),
  foreign key (transaction_id, user_id) references public.transactions (id, user_id) on delete set null (transaction_id)
);

create index investment_transactions_asset_user_date_idx on public.investment_transactions (asset_id, user_id, date);
create index investment_transactions_account_user_idx on public.investment_transactions (account_id, user_id);
create index investment_transactions_transaction_user_idx on public.investment_transactions (transaction_id, user_id);
create index investment_transactions_user_date_idx on public.investment_transactions (user_id, date);

create table public.asset_prices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  asset_id uuid not null,
  date date not null,
  -- Záverečná cena za kus v mene aktíva; pri kind 'managed' snímka CELKOVEJ hodnoty portfólia k dátumu.
  close numeric(28, 10) not null check (close > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  source text not null check (source in ('eodhd', 'coingecko', 'manual')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Jeden riadok na deň (upsert pri obnove); index zároveň kryje FK (asset_id, user_id).
  unique (asset_id, user_id, date),
  foreign key (asset_id, user_id) references public.assets (id, user_id) on delete cascade
);

create index asset_prices_user_idx on public.asset_prices (user_id);

-- Plán sporenia a investovania -------------------------------------------------------------------------------

create table public.investment_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  monthly_cents bigint not null check (monthly_cents > 0),
  -- Stredný scenár v bázických bodoch (700 = 7 % p. a.); pesimistický/optimistický počíta appka.
  expected_return_bp integer not null check (expected_return_bp between 0 and 5000),
  horizon_years smallint not null check (horizon_years between 1 and 60),
  start_date date not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create index investment_plans_user_idx on public.investment_plans (user_id);

create table public.investment_plan_allocations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null,
  -- Presne jeden cieľ: aktívum alebo sporiaci cieľ. Zmazanie cieľa zmaže aj alokáciu (plán potom ukáže
  -- súčet < 100 % a vyzve na úpravu).
  asset_id uuid,
  savings_goal_id uuid,
  -- Bázické body; súčet 10000 za plán vynúti akcia (delete + insert všetkých alokácií plánu).
  percent_bp integer not null check (percent_bp > 0 and percent_bp <= 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(asset_id, savings_goal_id) = 1),
  foreign key (plan_id, user_id) references public.investment_plans (id, user_id) on delete cascade,
  foreign key (asset_id, user_id) references public.assets (id, user_id) on delete cascade,
  foreign key (savings_goal_id, user_id) references public.savings_goals (id, user_id) on delete cascade
);

create index investment_plan_allocations_plan_user_idx on public.investment_plan_allocations (plan_id, user_id);
create index investment_plan_allocations_user_idx on public.investment_plan_allocations (user_id);
create index investment_plan_allocations_asset_user_idx on public.investment_plan_allocations (asset_id, user_id);
create index investment_plan_allocations_goal_user_idx
  on public.investment_plan_allocations (savings_goal_id, user_id);
create unique index investment_plan_allocations_plan_asset_uq
  on public.investment_plan_allocations (plan_id, asset_id) where asset_id is not null;
create unique index investment_plan_allocations_plan_goal_uq
  on public.investment_plan_allocations (plan_id, savings_goal_id) where savings_goal_id is not null;

-- RLS, policy a updated_at trigger — rovnaký tvar pre všetky nové tabuľky ------------------------------------

do $$
declare
  t text;
  own constant text := 'user_id = (select auth.uid())';
  aal2 constant text := '((select auth.jwt()) ->> ''aal'') = ''aal2''';
begin
  foreach t in array array[
    'savings_goals', 'savings_contributions', 'contacts', 'debts', 'debt_payments',
    'assets', 'investment_transactions', 'asset_prices', 'investment_plans', 'investment_plan_allocations'
  ] loop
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
  end loop;
end $$;

-- Poistky: pri ktoromkoľvek náleze sa celá migrácia vráti. a)–d) ako M2, e) nové pre F6.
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
