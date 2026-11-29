-- F5 "Kalendár", blok B0: základ integrácií — pripojené zdroje (Google,
-- Apple iCloud, Notion, .ics odber), ich kalendáre a lokálna cache externých
-- udalostí. Synchronizácia je jednosmerná (zdroj → appka); externé udalosti
-- sa v appke needitujú.
--
-- Tajomstvá (refresh token, heslo pre aplikácie, .ics URL) sú v
-- credentials_encrypted len ako ciphertext 'v1:<iv>:<tag>:<ciphertext>'
-- (AES-256-GCM, lib/crypto/secrets.ts); kľúč ENCRYPTION_KEY je iba v
-- serverovom env. AAD = '<user_id>:<id>', preto sa id generuje v appke pred
-- insertom (bez defaultu). Stĺpec je cez RLS čitateľný aj z prehliadača,
-- ale len ako ciphertext — dotazy na calendar_sources žijú v server-only
-- module s explicitným zoznamom stĺpcov.
--
-- `raw jsonb` zo zadania je zámerne vynechané: nič ho nečíta a ukladal by
-- osobné dáta účastníkov (e-maily pozvaných).

create table public.calendar_sources (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('google', 'apple', 'notion', 'ics')),
  -- E-mail / Apple ID / názov workspace — nie tajomstvo.
  account_label text,
  credentials_encrypted text not null check (credentials_encrypted like 'v1:%'),
  enabled boolean not null default true,
  status text not null default 'connected' check (status in ('connected', 'error', 'reauth_required')),
  -- Len sanitizovaná slovenská hláška (toSyncError), nikdy surová chyba poskytovateľa.
  last_error text,
  last_synced_at timestamptz,
  -- Lease proti súbežnému syncu (dve karty, auto-sync + tlačidlo).
  sync_started_at timestamptz,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Cieľ zložených FK nižšie: podriadený riadok nesmie ukazovať na zdroj iného používateľa.
  unique (id, user_id)
);

-- v1: jeden účet na poskytovateľa; .ics odberov môže byť viac.
create unique index calendar_sources_user_provider_uq
  on public.calendar_sources (user_id, provider)
  where provider <> 'ics';

create table public.calendar_source_calendars (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source_id uuid not null,
  -- Google calendarId / CalDAV URL / Notion data source id.
  external_id text not null,
  name text not null,
  provider_color text,
  -- Vlastná farba; null = provider_color.
  color text,
  -- Nové kalendáre sú defaultne vypnuté (primárny zapne appka pri pripojení).
  enabled boolean not null default false,
  -- Notion: {"titleProperty", "dateProperty"}.
  mapping jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_id, external_id),
  unique (id, user_id),
  foreign key (source_id, user_id) references public.calendar_sources (id, user_id) on delete cascade
);

create table public.external_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source_calendar_id uuid not null,
  -- Pre rozvinuté výskyty '<uid>::<recurrence-id>'.
  external_id text not null,
  -- Deduplikácia naprieč zdrojmi (lib/calendar/calc/merge.ts).
  ical_uid text,
  title text not null,
  location text,
  -- Odkaz „Otvoriť v Google/Notion".
  url text,
  all_day boolean not null,
  start_at timestamptz,
  end_at timestamptz,
  start_date date,
  end_date date,
  synced_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_calendar_id, external_id),
  foreign key (source_calendar_id, user_id)
    references public.calendar_source_calendars (id, user_id) on delete cascade,
  -- Rovnaké pravidlo ako events (instant pre časované, exkluzívny end_date pre
  -- celodenné), len end_at >= start_at: zdroje majú aj nulové udalosti (pripomienky).
  check (
    (all_day and start_date is not null and end_date is not null and end_date > start_date
      and start_at is null and end_at is null)
    or (not all_day and start_at is not null and end_at is not null and end_at >= start_at
      and start_date is null and end_date is null)
  )
);

create index external_events_user_start_at_idx on public.external_events (user_id, start_at);
create index external_events_user_start_date_idx on public.external_events (user_id, start_date);

-- RLS: 4 policy na tabuľku, rovnaký vzor ako events.
alter table public.calendar_sources enable row level security;
alter table public.calendar_source_calendars enable row level security;
alter table public.external_events enable row level security;

create policy "calendar_sources_select_own" on public.calendar_sources for select using (user_id = auth.uid());
create policy "calendar_sources_insert_own" on public.calendar_sources for insert with check (user_id = auth.uid());
create policy "calendar_sources_update_own" on public.calendar_sources for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "calendar_sources_delete_own" on public.calendar_sources for delete using (user_id = auth.uid());

create policy "calendar_source_calendars_select_own" on public.calendar_source_calendars for select
  using (user_id = auth.uid());
create policy "calendar_source_calendars_insert_own" on public.calendar_source_calendars for insert
  with check (user_id = auth.uid());
create policy "calendar_source_calendars_update_own" on public.calendar_source_calendars for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "calendar_source_calendars_delete_own" on public.calendar_source_calendars for delete
  using (user_id = auth.uid());

create policy "external_events_select_own" on public.external_events for select using (user_id = auth.uid());
create policy "external_events_insert_own" on public.external_events for insert with check (user_id = auth.uid());
create policy "external_events_update_own" on public.external_events for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "external_events_delete_own" on public.external_events for delete using (user_id = auth.uid());

create trigger calendar_sources_set_updated_at
  before update on public.calendar_sources
  for each row execute function public.set_updated_at();
create trigger calendar_source_calendars_set_updated_at
  before update on public.calendar_source_calendars
  for each row execute function public.set_updated_at();
create trigger external_events_set_updated_at
  before update on public.external_events
  for each row execute function public.set_updated_at();
