-- F5.5 blok M1: väzby medzi používateľskými tabuľkami cez (id, user_id).
--
-- Jednostĺpcová FK (napr. transactions.account_id → accounts.id) overí len,
-- že účet existuje — nie, že patrí tomu istému používateľovi. RLS insert
-- kontroluje len vlastný user_id riadku, takže bez kompozitnej FK by sa dal
-- odkázať cudzí riadok (keby niekto poznal jeho id). Kalendár (F5) to už má.
--
-- Každá FK si ponecháva pôvodné ON DELETE aj názov. SET NULL je v stĺpcovom
-- tvare `set null (<stĺpec>)` (Postgres 15+): nuluje len odkaz, nikdy
-- user_id (NOT NULL — inak by zmazanie rodiča zlyhalo). MATCH SIMPLE
-- (default): null odkaz sa nekontroluje, presne ako doteraz.
--
-- Celá migrácia beží v jednej transakcii: ak by existujúce dáta obsahovali
-- cudzí odkaz, ADD CONSTRAINT zlyhá a nič sa nezmení.
-- Overenie správania: supabase/checks/fk_on_delete.sql.

-- Cieľ kompozitnej FK musí mať unique constraint presne na (id, user_id).
alter table public.accounts add constraint accounts_id_user_id_key unique (id, user_id);
alter table public.categories add constraint categories_id_user_id_key unique (id, user_id);
alter table public.recurring_payments add constraint recurring_payments_id_user_id_key unique (id, user_id);
alter table public.projects add constraint projects_id_user_id_key unique (id, user_id);
alter table public.tags add constraint tags_id_user_id_key unique (id, user_id);
alter table public.tasks add constraint tasks_id_user_id_key unique (id, user_id);
alter table public.goals add constraint goals_id_user_id_key unique (id, user_id);
alter table public.habits add constraint habits_id_user_id_key unique (id, user_id);

-- Financie (F2)
alter table public.categories
  drop constraint categories_parent_id_fkey,
  add constraint categories_parent_id_fkey foreign key (parent_id, user_id)
    references public.categories (id, user_id) on delete restrict;

alter table public.recurring_payments
  drop constraint recurring_payments_account_id_fkey,
  add constraint recurring_payments_account_id_fkey foreign key (account_id, user_id)
    references public.accounts (id, user_id) on delete restrict,
  drop constraint recurring_payments_category_id_fkey,
  add constraint recurring_payments_category_id_fkey foreign key (category_id, user_id)
    references public.categories (id, user_id) on delete set null (category_id);

alter table public.transactions
  drop constraint transactions_account_id_fkey,
  add constraint transactions_account_id_fkey foreign key (account_id, user_id)
    references public.accounts (id, user_id) on delete restrict,
  drop constraint transactions_category_id_fkey,
  add constraint transactions_category_id_fkey foreign key (category_id, user_id)
    references public.categories (id, user_id) on delete set null (category_id),
  drop constraint transactions_recurring_payment_id_fkey,
  add constraint transactions_recurring_payment_id_fkey foreign key (recurring_payment_id, user_id)
    references public.recurring_payments (id, user_id) on delete set null (recurring_payment_id);

alter table public.budgets
  drop constraint budgets_category_id_fkey,
  add constraint budgets_category_id_fkey foreign key (category_id, user_id)
    references public.categories (id, user_id) on delete cascade;

-- Úlohy (F3)
alter table public.tasks
  drop constraint tasks_project_id_fkey,
  add constraint tasks_project_id_fkey foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete set null (project_id),
  drop constraint tasks_parent_id_fkey,
  add constraint tasks_parent_id_fkey foreign key (parent_id, user_id)
    references public.tasks (id, user_id) on delete cascade,
  drop constraint tasks_generated_from_task_id_fkey,
  add constraint tasks_generated_from_task_id_fkey foreign key (generated_from_task_id, user_id)
    references public.tasks (id, user_id) on delete set null (generated_from_task_id),
  drop constraint tasks_goal_id_fkey,
  add constraint tasks_goal_id_fkey foreign key (goal_id, user_id)
    references public.goals (id, user_id) on delete set null (goal_id);

alter table public.task_tags
  drop constraint task_tags_task_id_fkey,
  add constraint task_tags_task_id_fkey foreign key (task_id, user_id)
    references public.tasks (id, user_id) on delete cascade,
  drop constraint task_tags_tag_id_fkey,
  add constraint task_tags_tag_id_fkey foreign key (tag_id, user_id)
    references public.tags (id, user_id) on delete cascade;

-- Ciele a návyky (F4)
alter table public.goal_milestones
  drop constraint goal_milestones_goal_id_fkey,
  add constraint goal_milestones_goal_id_fkey foreign key (goal_id, user_id)
    references public.goals (id, user_id) on delete cascade;

alter table public.habits
  drop constraint habits_goal_id_fkey,
  add constraint habits_goal_id_fkey foreign key (goal_id, user_id)
    references public.goals (id, user_id) on delete set null (goal_id);

alter table public.habit_logs
  drop constraint habit_logs_habit_id_fkey,
  add constraint habit_logs_habit_id_fkey foreign key (habit_id, user_id)
    references public.habits (id, user_id) on delete cascade;

-- Poistka: žiadna FK medzi dvoma tabuľkami v public nesmie ostať jednostĺpcová.
do $$
declare
  single text;
begin
  select string_agg(conname, ', ' order by conname) into single
  from pg_constraint
  where contype = 'f'
    and connamespace = 'public'::regnamespace
    and confrelid in (select oid from pg_class where relnamespace = 'public'::regnamespace)
    and cardinality(conkey) = 1;
  if single is not null then
    raise exception 'Single-column FKs between user tables left: %', single;
  end if;
end $$;
