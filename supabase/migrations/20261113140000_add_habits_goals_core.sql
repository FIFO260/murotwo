-- F4 "Návyky + ciele": goals, goal_milestones, habits, habit_logs. Poradie
-- podľa FK závislosti: goals -> goal_milestones -> habits -> habit_logs.
-- Na konci sa dopĺňa FK na tasks.goal_id, ktorý vo F3 vznikol zámerne bez
-- FK (tabuľka goals ešte neexistovala) — rovnaký vzor ako
-- transactions.import_id čakajúci na F6 `imports`.
--
-- savings_goals.goal_id (F6) sa teraz nepripravuje na strane goals —
-- tabuľka savings_goals zatiaľ neexistuje, FK sa doplní vo F6 presne tak,
-- ako teraz doplnil tasks.goal_id.

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text,
  area text not null check (area in ('finance', 'health', 'education', 'career', 'personal', 'other')),
  deadline date,
  status text not null default 'active' check (status in ('active', 'completed', 'archived')),
  icon text not null,
  color text not null,
  progress_mode text not null default 'auto' check (progress_mode in ('auto', 'manual')),
  -- Len pre progress_mode='manual' — v 'auto' režime sa ignoruje.
  manual_progress_percent smallint check (manual_progress_percent is null or manual_progress_percent between 0 and 100),
  -- Váhy MEDZI KATEGÓRIAMI (milestones/tasks/habits), nie medzi položkami
  -- v rámci jednej kategórie — vnútri kategórie má každá položka rovnakú
  -- váhu. null = rovnomerne medzi tým, čo je prepojené (počíta
  -- computeGoalProgressPercent, nie DB default). Tvar:
  -- {"milestones"?: number, "tasks"?: number, "habits"?: number} — klúče
  -- zodpovedajú kategóriám, ktoré computeGoalProgressPercent pozná; nová
  -- kategória "savings" (F6) sa doplní bez zmeny existujúceho tvaru.
  progress_weights jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.goals enable row level security;

create policy "goals_select_own"
  on public.goals for select
  using (user_id = auth.uid());

create policy "goals_insert_own"
  on public.goals for insert
  with check (user_id = auth.uid());

create policy "goals_update_own"
  on public.goals for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "goals_delete_own"
  on public.goals for delete
  using (user_id = auth.uid());

create trigger goals_set_updated_at
  before update on public.goals
  for each row execute function public.set_updated_at();

create index goals_user_status_idx on public.goals (user_id, status);

create table public.goal_milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  title text not null,
  due_date date,
  done boolean not null default false,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.goal_milestones enable row level security;

create policy "goal_milestones_select_own"
  on public.goal_milestones for select
  using (user_id = auth.uid());

create policy "goal_milestones_insert_own"
  on public.goal_milestones for insert
  with check (user_id = auth.uid());

create policy "goal_milestones_update_own"
  on public.goal_milestones for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "goal_milestones_delete_own"
  on public.goal_milestones for delete
  using (user_id = auth.uid());

create trigger goal_milestones_set_updated_at
  before update on public.goal_milestones
  for each row execute function public.set_updated_at();

create index goal_milestones_goal_due_idx on public.goal_milestones (goal_id, due_date);

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  icon text not null,
  color text not null,
  frequency_type text not null check (frequency_type in ('daily', 'times_per_week', 'specific_weekdays')),
  -- Len pre frequency_type='times_per_week'.
  frequency_times_per_week smallint,
  -- Len pre frequency_type='specific_weekdays' — ISO deň v týždni, 1=po..7=ne
  -- (rovnaká konvencia ako date-fns getISODay, nie 0=ne JS Date.getDay()).
  frequency_weekdays smallint[],
  -- null = boolean návyk (hotovo/nehotovo). Nenulová hodnota = denný
  -- číselný cieľ (napr. 8 = "8 pohárov vody").
  target_count integer check (target_count is null or target_count > 0),
  -- Zobrazovacia jednotka pre target_count (napr. "pohárov vody"); len
  -- pri nastavenom target_count.
  target_unit text,
  goal_id uuid references public.goals(id) on delete set null,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (frequency_type = 'daily' and frequency_times_per_week is null and frequency_weekdays is null)
    or (frequency_type = 'times_per_week' and frequency_times_per_week between 1 and 7 and frequency_weekdays is null)
    or (
      frequency_type = 'specific_weekdays' and frequency_times_per_week is null
      and frequency_weekdays is not null
      and cardinality(frequency_weekdays) > 0
      and frequency_weekdays <@ array[1,2,3,4,5,6,7]::smallint[]
    )
  ),
  check (target_unit is null or target_count is not null)
);

alter table public.habits enable row level security;

create policy "habits_select_own"
  on public.habits for select
  using (user_id = auth.uid());

create policy "habits_insert_own"
  on public.habits for insert
  with check (user_id = auth.uid());

create policy "habits_update_own"
  on public.habits for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "habits_delete_own"
  on public.habits for delete
  using (user_id = auth.uid());

create trigger habits_set_updated_at
  before update on public.habits
  for each row execute function public.set_updated_at();

create index habits_user_archived_idx on public.habits (user_id, archived);
create index habits_goal_idx on public.habits (goal_id);

create table public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  habit_id uuid not null references public.habits(id) on delete cascade,
  date date not null,
  -- Absolútna hodnota za deň, nie delta — count=0 sa nikdy neuloží
  -- (setHabitLog zmaže riadok namiesto uloženia nuly, aby "žiadny riadok"
  -- ostalo jediným tvarom "nesplnené").
  count integer not null default 1 check (count > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (habit_id, date)
);

alter table public.habit_logs enable row level security;

-- 4 policy (nie 3 ako task_tags) — habit_logs.count sa MENÍ (setHabitLog
-- robí upsert na (habit_id, date), ktorý pri konflikte spraví UPDATE),
-- bez habit_logs_update_own by ten upsert na existujúcom riadku padal na
-- RLS, nie na unique constraint.
create policy "habit_logs_select_own"
  on public.habit_logs for select
  using (user_id = auth.uid());

create policy "habit_logs_insert_own"
  on public.habit_logs for insert
  with check (user_id = auth.uid());

create policy "habit_logs_update_own"
  on public.habit_logs for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "habit_logs_delete_own"
  on public.habit_logs for delete
  using (user_id = auth.uid());

create trigger habit_logs_set_updated_at
  before update on public.habit_logs
  for each row execute function public.set_updated_at();

create index habit_logs_user_date_idx on public.habit_logs (user_id, date);

-- tasks.goal_id vznikol vo F3 (20261112202921_add_tasks_core.sql) zámerne
-- bez FK — tabuľka goals vtedy ešte neexistovala. Stará migrácia sa
-- neupravuje (migrácie sú po aplikovaní nemenné), FK sa dopĺňa tu.
alter table public.tasks
  add constraint tasks_goal_id_fkey foreign key (goal_id) references public.goals(id) on delete set null;
