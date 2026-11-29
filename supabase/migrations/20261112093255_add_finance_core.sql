-- F2 "Financie — základ": accounts, hierarchical categories, signed
-- transactions (incl. transfers between own accounts), monthly budgets and
-- recurring payments. Table order matches FK dependency: accounts and
-- categories first, then recurring_payments (referenced by transactions),
-- then transactions, then budgets.
--
-- Transfers between own accounts are two transaction rows sharing
-- transfer_group_id (no FK — it's a pure equality-grouping key, not a
-- reference to another table) with opposite signs and no category; both
-- legs are inserted in one statement, which Postgres already commits
-- atomically, so no RPC function is needed for that.
--
-- import_id has no FK yet — the `imports` table doesn't exist until F6.

create or replace function public.set_updated_at()
returns trigger language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('checking', 'savings', 'cash', 'investment', 'credit_card')),
  bank text,
  iban_last4 text,
  currency text not null default 'EUR',
  opening_balance_cents bigint not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.accounts enable row level security;

create policy "accounts_select_own"
  on public.accounts for select
  using (user_id = auth.uid());

create policy "accounts_insert_own"
  on public.accounts for insert
  with check (user_id = auth.uid());

create policy "accounts_update_own"
  on public.accounts for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "accounts_delete_own"
  on public.accounts for delete
  using (user_id = auth.uid());

create trigger accounts_set_updated_at
  before update on public.accounts
  for each row execute function public.set_updated_at();

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('income', 'expense')),
  parent_id uuid references public.categories(id) on delete restrict,
  icon text not null,
  color text not null,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.categories enable row level security;

create policy "categories_select_own"
  on public.categories for select
  using (user_id = auth.uid());

create policy "categories_insert_own"
  on public.categories for insert
  with check (user_id = auth.uid());

create policy "categories_update_own"
  on public.categories for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "categories_delete_own"
  on public.categories for delete
  using (user_id = auth.uid());

create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

create table public.recurring_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  amount_cents bigint not null check (amount_cents <> 0),
  account_id uuid not null references public.accounts(id) on delete restrict,
  category_id uuid references public.categories(id) on delete set null,
  rrule text not null,
  next_due date not null,
  mode text not null check (mode in ('remind', 'auto')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.recurring_payments enable row level security;

create policy "recurring_payments_select_own"
  on public.recurring_payments for select
  using (user_id = auth.uid());

create policy "recurring_payments_insert_own"
  on public.recurring_payments for insert
  with check (user_id = auth.uid());

create policy "recurring_payments_update_own"
  on public.recurring_payments for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "recurring_payments_delete_own"
  on public.recurring_payments for delete
  using (user_id = auth.uid());

create trigger recurring_payments_set_updated_at
  before update on public.recurring_payments
  for each row execute function public.set_updated_at();

create index recurring_payments_user_next_due_idx
  on public.recurring_payments (user_id, next_due);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete restrict,
  date date not null,
  amount_cents bigint not null check (amount_cents <> 0),
  description text,
  counterparty text,
  category_id uuid references public.categories(id) on delete set null,
  note text,
  source text not null check (source in ('manual', 'import', 'recurring')),
  import_id uuid,
  dedupe_hash text,
  transfer_group_id uuid,
  recurring_payment_id uuid references public.recurring_payments(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.transactions enable row level security;

create policy "transactions_select_own"
  on public.transactions for select
  using (user_id = auth.uid());

create policy "transactions_insert_own"
  on public.transactions for insert
  with check (user_id = auth.uid());

create policy "transactions_update_own"
  on public.transactions for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "transactions_delete_own"
  on public.transactions for delete
  using (user_id = auth.uid());

create trigger transactions_set_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

create index transactions_user_date_idx
  on public.transactions (user_id, date);

create index transactions_account_idx
  on public.transactions (account_id);

-- Idempotency guard for recurring-payment catch-up: re-running it after a
-- crash just hits this on the already-materialized occurrence and is
-- treated as "already applied" rather than an error.
create unique index transactions_recurring_occurrence_uq
  on public.transactions (recurring_payment_id, date)
  where recurring_payment_id is not null;

-- Nullable and scoped per user (not globally) so manual entries (null
-- dedupe_hash) never collide and F6 import can start populating it later.
create unique index transactions_user_dedupe_hash_uq
  on public.transactions (user_id, dedupe_hash)
  where dedupe_hash is not null;

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  month date not null,
  amount_cents bigint not null check (amount_cents > 0),
  rollover boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, category_id, month)
);

alter table public.budgets enable row level security;

create policy "budgets_select_own"
  on public.budgets for select
  using (user_id = auth.uid());

create policy "budgets_insert_own"
  on public.budgets for insert
  with check (user_id = auth.uid());

create policy "budgets_update_own"
  on public.budgets for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "budgets_delete_own"
  on public.budgets for delete
  using (user_id = auth.uid());

create trigger budgets_set_updated_at
  before update on public.budgets
  for each row execute function public.set_updated_at();
