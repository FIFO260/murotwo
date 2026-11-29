-- Kontrola k migrácii 20261119100100_composite_user_fks.sql (F5.5 M1).
--
-- Spúšťa sa v Supabase Dashboard → SQL Editor (rola postgres, RLS sa obchádza).
-- Nič neostane: všetky vložené riadky sa na konci vrátia (rollback cez výnimku).
-- Výsledok je v záložke Messages/Notices; chyba = konkrétna FK, ktorá sa správa inak.
--
-- Časť 1 (ON DELETE každej z 16 FK) musí prejsť PRED aj PO migrácii — to je dôkaz,
-- že mazanie rodiča sa správa presne ako predtým. Časť 2 (cudzí odkaz sa odmietne)
-- beží len po migrácii a len ak existujú aspoň dvaja používatelia.

do $$
declare
  u uuid := (select id from auth.users order by created_at limit 1);
  other uuid := (select id from auth.users order by created_at offset 1 limit 1);
  composite boolean := (
    select cardinality(conkey) = 2 from pg_constraint where conname = 'transactions_account_id_fkey'
  );
  acc uuid; cat uuid; sub_cat uuid; rp uuid; tx uuid; bud uuid;
  proj uuid; tag uuid; task uuid; sub_task uuid; next_task uuid;
  goal uuid; ms uuid; habit uuid; hlog uuid;
  n int;
  -- Set when a statement is refused: restrict_violation (ON DELETE RESTRICT) or foreign_key_violation.
  rejected boolean;
begin
  if u is null then
    raise exception 'No user in auth.users — nothing to test with.';
  end if;

  begin
    -- Setup: one row in every parent and child table, all owned by u.
    insert into public.accounts (user_id, name, type) values (u, 'fk-check', 'cash') returning id into acc;
    insert into public.categories (user_id, name, kind, icon, color)
      values (u, 'fk-check', 'expense', 'tag', '#000000') returning id into cat;
    insert into public.categories (user_id, name, kind, icon, color, parent_id)
      values (u, 'fk-check child', 'expense', 'tag', '#000000', cat) returning id into sub_cat;
    insert into public.recurring_payments (user_id, name, amount_cents, account_id, category_id, rrule, next_due, mode)
      values (u, 'fk-check', 100, acc, sub_cat, 'FREQ=MONTHLY', current_date, 'remind') returning id into rp;
    insert into public.transactions (user_id, account_id, date, amount_cents, category_id, source, recurring_payment_id)
      values (u, acc, current_date, 100, sub_cat, 'manual', rp) returning id into tx;
    insert into public.budgets (user_id, category_id, month, amount_cents)
      values (u, sub_cat, date_trunc('month', current_date)::date, 100) returning id into bud;

    insert into public.projects (user_id, name, color, icon, position)
      values (u, 'fk-check', '#000000', 'folder', 'a0') returning id into proj;
    insert into public.tags (user_id, name, color) values (u, 'fk-check ' || gen_random_uuid(), '#000000')
      returning id into tag;
    insert into public.goals (user_id, name, area, icon, color)
      values (u, 'fk-check', 'other', 'target', '#000000') returning id into goal;
    insert into public.tasks (user_id, title, position, project_id, goal_id)
      values (u, 'fk-check', 'a0', proj, goal) returning id into task;
    insert into public.tasks (user_id, title, position, parent_id) values (u, 'fk-check sub', 'a0', task)
      returning id into sub_task;
    insert into public.tasks (user_id, title, position, generated_from_task_id)
      values (u, 'fk-check next', 'a1', sub_task) returning id into next_task;
    insert into public.task_tags (task_id, tag_id, user_id) values (task, tag, u);
    insert into public.goal_milestones (user_id, goal_id, title) values (u, goal, 'fk-check') returning id into ms;
    insert into public.habits (user_id, name, icon, color, frequency_type, goal_id)
      values (u, 'fk-check', 'check', '#000000', 'daily', goal) returning id into habit;
    insert into public.habit_logs (user_id, habit_id, date) values (u, habit, current_date) returning id into hlog;

    -- RESTRICT: categories.parent_id, recurring_payments.account_id, transactions.account_id.
    rejected := false;
    begin
      delete from public.categories where id = cat;
    exception when foreign_key_violation or restrict_violation then rejected := true;
    end;
    if not rejected then raise exception 'categories.parent_id: expected RESTRICT'; end if;

    rejected := false;
    begin
      delete from public.accounts where id = acc;
    exception when foreign_key_violation or restrict_violation then rejected := true;
    end;
    if not rejected then raise exception 'accounts ← transactions/recurring_payments: expected RESTRICT'; end if;

    -- SET NULL: transactions.recurring_payment_id (row stays, user_id intact).
    delete from public.recurring_payments where id = rp;
    select count(*) into n from public.transactions where id = tx and recurring_payment_id is null and user_id = u;
    if n <> 1 then raise exception 'transactions.recurring_payment_id: expected SET NULL'; end if;
    -- RESTRICT on transactions.account_id alone (recurring payment is gone now).
    rejected := false;
    begin
      delete from public.accounts where id = acc;
    exception when foreign_key_violation or restrict_violation then rejected := true;
    end;
    if not rejected then raise exception 'transactions.account_id: expected RESTRICT'; end if;

    -- recurring_payments.category_id SET NULL: a fresh recurring payment on sub_cat.
    insert into public.recurring_payments (user_id, name, amount_cents, account_id, category_id, rrule, next_due, mode)
      values (u, 'fk-check 2', 100, acc, sub_cat, 'FREQ=MONTHLY', current_date, 'remind') returning id into rp;
    -- Deleting sub_cat: transactions/recurring SET NULL, budgets CASCADE.
    delete from public.categories where id = sub_cat;
    select count(*) into n from public.transactions where id = tx and category_id is null and user_id = u;
    if n <> 1 then raise exception 'transactions.category_id: expected SET NULL'; end if;
    select count(*) into n from public.recurring_payments where id = rp and category_id is null and user_id = u;
    if n <> 1 then raise exception 'recurring_payments.category_id: expected SET NULL'; end if;
    select count(*) into n from public.budgets where id = bud;
    if n <> 0 then raise exception 'budgets.category_id: expected CASCADE'; end if;

    -- recurring_payments.account_id RESTRICT alone (transaction removed first).
    delete from public.transactions where id = tx;
    rejected := false;
    begin
      delete from public.accounts where id = acc;
    exception when foreign_key_violation or restrict_violation then rejected := true;
    end;
    if not rejected then raise exception 'recurring_payments.account_id: expected RESTRICT'; end if;

    -- Tasks: project SET NULL, goal SET NULL.
    delete from public.projects where id = proj;
    select count(*) into n from public.tasks where id = task and project_id is null and user_id = u;
    if n <> 1 then raise exception 'tasks.project_id: expected SET NULL'; end if;

    -- Goal: tasks/habits SET NULL, milestones CASCADE.
    delete from public.goals where id = goal;
    select count(*) into n from public.tasks where id = task and goal_id is null and user_id = u;
    if n <> 1 then raise exception 'tasks.goal_id: expected SET NULL'; end if;
    select count(*) into n from public.habits where id = habit and goal_id is null and user_id = u;
    if n <> 1 then raise exception 'habits.goal_id: expected SET NULL'; end if;
    select count(*) into n from public.goal_milestones where id = ms;
    if n <> 0 then raise exception 'goal_milestones.goal_id: expected CASCADE'; end if;

    -- Habit: logs CASCADE.
    delete from public.habits where id = habit;
    select count(*) into n from public.habit_logs where id = hlog;
    if n <> 0 then raise exception 'habit_logs.habit_id: expected CASCADE'; end if;

    -- Tag: task_tags CASCADE.
    delete from public.tags where id = tag;
    select count(*) into n from public.task_tags where task_id = task;
    if n <> 0 then raise exception 'task_tags.tag_id: expected CASCADE'; end if;
    insert into public.tags (user_id, name, color) values (u, 'fk-check ' || gen_random_uuid(), '#000000')
      returning id into tag;
    insert into public.task_tags (task_id, tag_id, user_id) values (task, tag, u);

    -- Parent task: subtask CASCADE, whose deletion SET NULLs next_task.generated_from_task_id; task_tags CASCADE.
    delete from public.tasks where id = task;
    select count(*) into n from public.tasks where id = sub_task;
    if n <> 0 then raise exception 'tasks.parent_id: expected CASCADE'; end if;
    select count(*) into n from public.tasks where id = next_task and generated_from_task_id is null and user_id = u;
    if n <> 1 then raise exception 'tasks.generated_from_task_id: expected SET NULL'; end if;
    select count(*) into n from public.task_tags where tag_id = tag;
    if n <> 0 then raise exception 'task_tags.task_id: expected CASCADE'; end if;

    raise notice 'Part 1 OK: all 16 FKs keep their ON DELETE behaviour.';

    -- Part 2: a reference to another user's row is rejected (only after M1).
    if not composite then
      raise notice 'Part 2 skipped: FKs are still single-column (run again after the migration).';
    elsif other is null then
      raise notice 'Part 2 skipped: needs a second user in auth.users.';
    else
      rejected := false;
      begin
        insert into public.transactions (user_id, account_id, date, amount_cents, source)
          values (other, acc, current_date, 100, 'manual');
      exception when foreign_key_violation or restrict_violation then rejected := true;
      end;
      if not rejected then raise exception 'transactions.account_id accepted another user''s account'; end if;

      rejected := false;
      begin
        insert into public.goals (user_id, name, area, icon, color)
          values (u, 'fk-check', 'other', 'target', '#000000') returning id into goal;
        insert into public.habits (user_id, name, icon, color, frequency_type, goal_id)
          values (other, 'fk-check', 'check', '#000000', 'daily', goal);
      exception when foreign_key_violation or restrict_violation then rejected := true;
      end;
      if not rejected then raise exception 'habits.goal_id accepted another user''s goal'; end if;

      raise notice 'Part 2 OK: references to another user''s rows are rejected.';
    end if;

    raise exception using errcode = 'P0001', message = 'fk_check_rollback';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'fk_check_rollback' then raise; end if;
  end;

  raise notice 'Done — every test row was rolled back.';
end $$;
