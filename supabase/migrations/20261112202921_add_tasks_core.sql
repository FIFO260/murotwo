create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  color text not null,
  icon text not null,
  archived boolean not null default false,
  position text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.projects enable row level security;

create policy "projects_select_own"
  on public.projects for select
  using (user_id = auth.uid());

create policy "projects_insert_own"
  on public.projects for insert
  with check (user_id = auth.uid());

create policy "projects_update_own"
  on public.projects for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "projects_delete_own"
  on public.projects for delete
  using (user_id = auth.uid());

create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

create index projects_user_idx on public.projects (user_id);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  color text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name)
);

alter table public.tags enable row level security;

create policy "tags_select_own"
  on public.tags for select
  using (user_id = auth.uid());

create policy "tags_insert_own"
  on public.tags for insert
  with check (user_id = auth.uid());

create policy "tags_update_own"
  on public.tags for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "tags_delete_own"
  on public.tags for delete
  using (user_id = auth.uid());

create trigger tags_set_updated_at
  before update on public.tags
  for each row execute function public.set_updated_at();

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'done')),
  priority text not null default 'P4' check (priority in ('P1', 'P2', 'P3', 'P4')),
  due_date date,
  due_time time,
  project_id uuid references public.projects(id) on delete set null,
  parent_id uuid references public.tasks(id) on delete cascade,
  position text not null,
  rrule text,
  completed_at timestamptz,
  generated_from_task_id uuid references public.tasks(id) on delete set null,
  goal_id uuid,                                 -- bez FK, tabuľka goals prichádza vo F4
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (due_time is null or due_date is not null),
  check (rrule is null or due_date is not null)
);

alter table public.tasks enable row level security;

create policy "tasks_select_own"
  on public.tasks for select
  using (user_id = auth.uid());

create policy "tasks_insert_own"
  on public.tasks for insert
  with check (user_id = auth.uid());

create policy "tasks_update_own"
  on public.tasks for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "tasks_delete_own"
  on public.tasks for delete
  using (user_id = auth.uid());

create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

create index tasks_user_status_idx on public.tasks (user_id, status);
create index tasks_user_due_date_idx on public.tasks (user_id, due_date);
create index tasks_project_idx on public.tasks (project_id);
create index tasks_parent_idx on public.tasks (parent_id);

-- Zaručuje, že z jednej úlohy môže vzniknúť najviac jeden ďalší výskyt navždy —
-- ochrana proti dvojkliku na "Dokončiť" aj proti reopen -> complete znova.
create unique index tasks_generated_from_uq
  on public.tasks (generated_from_task_id) where generated_from_task_id is not null;

create table public.task_tags (
  task_id uuid not null references public.tasks(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (task_id, tag_id)
);

alter table public.task_tags enable row level security;

create policy "task_tags_select_own"
  on public.task_tags for select
  using (user_id = auth.uid());

create policy "task_tags_insert_own"
  on public.task_tags for insert
  with check (user_id = auth.uid());

create policy "task_tags_delete_own"
  on public.task_tags for delete
  using (user_id = auth.uid());

create index task_tags_tag_idx on public.task_tags (tag_id);
