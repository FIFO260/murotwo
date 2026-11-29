-- F5 "Kalendár", blok A: vlastné udalosti + nastavenia vrstiev kalendára.
-- Integrácie (calendar_sources, calendar_source_calendars, external_events)
-- prichádzajú samostatnou migráciou v bloku B0, aby bol kalendár použiteľný
-- aj bez nich.
--
-- Časované udalosti = instant (timestamptz), celodenné = lokálne dátumy s
-- EXKLUZÍVNYM koncom (end_date = deň po poslednom dni, ako iCalendar/Google),
-- takže sa nikdy neposúvajú cez časovú zónu ani letný čas. Opakovanie: rrule
-- bez DTSTART — kotvou je začiatok udalosti; výskyty sa rozvíjajú v kóde
-- (lib/calendar/calc/recurrence.ts), wall-clock čas v Europe/Bratislava.

create table public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(title) between 1 and 200),
  note text,
  location text,
  all_day boolean not null default false,
  start_at timestamptz,
  end_at timestamptz,
  start_date date,
  end_date date,
  rrule text,
  -- Lokálne dátumy začiatku zmazaných výskytov ("Zmazať tento výskyt").
  exdates date[] not null default '{}',
  -- Kľúč z palety (lib/calendar/colors.ts), nie hex — null = accent témy.
  color text,
  -- Voľný štítok (napr. 'Rozvrh'); vo vrstvách kalendára funguje ako podkalendár.
  tag text check (tag is null or length(tag) between 1 and 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (all_day and start_date is not null and end_date is not null and end_date > start_date
      and start_at is null and end_at is null)
    or (not all_day and start_at is not null and end_at is not null and end_at > start_at
      and start_date is null and end_date is null)
  )
);

alter table public.events enable row level security;

create policy "events_select_own"
  on public.events for select
  using (user_id = auth.uid());

create policy "events_insert_own"
  on public.events for insert
  with check (user_id = auth.uid());

create policy "events_update_own"
  on public.events for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "events_delete_own"
  on public.events for delete
  using (user_id = auth.uid());

create trigger events_set_updated_at
  before update on public.events
  for each row execute function public.set_updated_at();

-- Neopakované udalosti sa dotazujú podľa rozsahu; opakované sa načítajú
-- všetky (jeden používateľ, desiatky riadkov) a rozvinú v kóde.
create index events_user_start_at_idx on public.events (user_id, start_at) where rrule is null;
create index events_user_start_date_idx on public.events (user_id, start_date) where rrule is null;
create index events_user_recurring_idx on public.events (user_id) where rrule is not null;

-- Vrstvy kalendára: vrstva úloh, skryté štítky vlastných udalostí ("" = bez
-- štítku), heuristická deduplikácia naprieč zdrojmi (defaultne vypnutá).
alter table public.user_settings
  add column calendar_prefs jsonb not null
    default '{"tasksLayer": true, "hiddenTags": [], "heuristicDedupe": false}'::jsonb;

-- Otvorená otázka z F2: user_settings nemal updated_at trigger (stĺpec bol
-- od vzniku zamrznutý). Dopĺňa sa tu, rovnaká funkcia ako všetky F2+ tabuľky.
create trigger user_settings_set_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();
