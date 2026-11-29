-- Kontrola k migrácii 20261124100000_add_savings_debts_investments.sql (F6 M4).
--
-- Spúšťa sa v Supabase Dashboard → SQL Editor (rola postgres, RLS sa obchádza) PO pushi M4.
-- Nič neostane: všetky vložené riadky sa na konci vrátia (rollback cez výnimku).
-- Výsledok je v záložke Messages/Notices; chyba = konkrétna FK alebo check, ktorý sa správa inak.
-- Rovnaký postup ako fk_on_delete.sql (F5.5 M1); tú kontrolu M4 nemení.

do $$
declare
  u uuid := (select id from auth.users order by created_at limit 1);
  other uuid := (select id from auth.users order by created_at offset 1 limit 1);
  acc uuid; acc2 uuid; tx uuid; goal uuid; sg uuid; sc uuid; ct uuid; debt uuid; dp uuid;
  etf uuid; portu uuid; plan uuid;
  n int;
  -- Set when a statement is refused (RESTRICT, FK or check).
  rejected boolean;
begin
  if u is null then
    raise exception 'No user in auth.users — nothing to test with.';
  end if;

  begin
    -- Setup: one row in every new table, all owned by u.
    insert into public.accounts (user_id, name, type) values (u, 'fk-check', 'cash') returning id into acc;
    insert into public.accounts (user_id, name, type) values (u, 'fk-check 2', 'savings') returning id into acc2;
    insert into public.transactions (user_id, account_id, date, amount_cents, source)
      values (u, acc, current_date, -100, 'manual') returning id into tx;
    insert into public.goals (user_id, name, area, icon, color)
      values (u, 'fk-check', 'finance', 'target', '#000000') returning id into goal;
    insert into public.savings_goals (user_id, name, target_cents, account_id, goal_id)
      values (u, 'fk-check', 1000, acc2, goal) returning id into sg;
    insert into public.savings_contributions (user_id, savings_goal_id, amount_cents, date, transaction_id)
      values (u, sg, 100, current_date, tx) returning id into sc;
    insert into public.contacts (user_id, name) values (u, 'fk-check') returning id into ct;
    insert into public.debts (user_id, contact_id, direction, amount_cents, date)
      values (u, ct, 'owes_me', 500, current_date) returning id into debt;
    insert into public.debt_payments (user_id, debt_id, amount_cents, date, transaction_id)
      values (u, debt, 100, current_date, tx) returning id into dp;
    insert into public.assets (user_id, symbol, name, kind, currency, price_provider, provider_id)
      values (u, 'FKCHECK', 'fk-check', 'etf', 'EUR', 'eodhd', 'FKCHECK.XETRA') returning id into etf;
    insert into public.assets (user_id, symbol, name, kind, currency, price_provider)
      values (u, 'FKCHECK-M', 'fk-check', 'managed', 'EUR', 'manual') returning id into portu;
    insert into public.investment_transactions
      (user_id, asset_id, account_id, type, date, quantity, amount_cents, currency, amount_eur_cents)
      values (u, etf, acc, 'buy', current_date, 1, 100, 'EUR', 100);
    insert into public.investment_transactions (user_id, asset_id, type, date, amount_cents, currency, amount_eur_cents)
      values (u, portu, 'contribution', current_date, 100, 'EUR', 100);
    insert into public.asset_prices (user_id, asset_id, date, close, currency, source)
      values (u, portu, current_date, 100, 'EUR', 'manual');
    insert into public.investment_plans (user_id, name, monthly_cents, expected_return_bp, horizon_years, start_date)
      values (u, 'fk-check', 100, 700, 10, current_date) returning id into plan;
    insert into public.investment_plan_allocations (user_id, plan_id, asset_id, percent_bp) values (u, plan, etf, 7000);
    insert into public.investment_plan_allocations (user_id, plan_id, savings_goal_id, percent_bp)
      values (u, plan, sg, 3000);

    -- Part 1: ON DELETE of every new FK.
    rejected := false;
    begin
      delete from public.contacts where id = ct;
    exception when foreign_key_violation or restrict_violation then rejected := true;
    end;
    if not rejected then raise exception 'debts.contact_id: expected RESTRICT'; end if;

    rejected := false;
    begin
      delete from public.assets where id = etf;
    exception when foreign_key_violation or restrict_violation then rejected := true;
    end;
    if not rejected then raise exception 'investment_transactions.asset_id: expected RESTRICT'; end if;

    delete from public.goals where id = goal;
    select count(*) into n from public.savings_goals where id = sg and goal_id is null and user_id = u;
    if n <> 1 then raise exception 'savings_goals.goal_id: expected SET NULL (goal_id)'; end if;

    delete from public.investment_transactions where asset_id = etf;
    delete from public.transactions where id = tx;
    select count(*) into n from public.savings_contributions where id = sc and transaction_id is null and user_id = u;
    if n <> 1 then raise exception 'savings_contributions.transaction_id: expected SET NULL (transaction_id)'; end if;
    select count(*) into n from public.debt_payments where id = dp and transaction_id is null and user_id = u;
    if n <> 1 then raise exception 'debt_payments.transaction_id: expected SET NULL (transaction_id)'; end if;

    delete from public.accounts where id = acc2;
    select count(*) into n from public.savings_goals where id = sg and account_id is null and user_id = u;
    if n <> 1 then raise exception 'savings_goals.account_id: expected SET NULL (account_id)'; end if;

    delete from public.savings_goals where id = sg;
    select count(*) into n from public.savings_contributions where id = sc;
    if n <> 0 then raise exception 'savings_contributions.savings_goal_id: expected CASCADE'; end if;
    select count(*) into n from public.investment_plan_allocations where plan_id = plan;
    if n <> 1 then raise exception 'investment_plan_allocations.savings_goal_id: expected CASCADE'; end if;

    delete from public.assets where id = etf;
    select count(*) into n from public.investment_plan_allocations where plan_id = plan;
    if n <> 0 then raise exception 'investment_plan_allocations.asset_id: expected CASCADE'; end if;

    delete from public.debts where id = debt;
    select count(*) into n from public.debt_payments where id = dp;
    if n <> 0 then raise exception 'debt_payments.debt_id: expected CASCADE'; end if;

    delete from public.investment_transactions where asset_id = portu;
    delete from public.assets where id = portu;
    select count(*) into n from public.asset_prices where asset_id = portu;
    if n <> 0 then raise exception 'asset_prices.asset_id: expected CASCADE'; end if;

    delete from public.investment_plans where id = plan;

    raise notice 'Part 1 OK: all new FKs behave as designed (RESTRICT / SET NULL (column) / CASCADE).';

    -- Part 2: a reference to another user's row is rejected.
    if other is null then
      raise notice 'Part 2 skipped: needs a second user in auth.users.';
    else
      insert into public.contacts (user_id, name) values (u, 'fk-check 2') returning id into ct;
      rejected := false;
      begin
        insert into public.debts (user_id, contact_id, direction, amount_cents, date)
          values (other, ct, 'i_owe', 100, current_date);
      exception when foreign_key_violation then rejected := true;
      end;
      if not rejected then raise exception 'debts.contact_id accepted another user''s contact'; end if;
      raise notice 'Part 2 OK: references to another user''s rows are rejected.';
    end if;

    raise exception using errcode = 'P0001', message = 'fk_check_rollback';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'fk_check_rollback' then raise; end if;
  end;

  raise notice 'Done — every test row was rolled back.';
end $$;
