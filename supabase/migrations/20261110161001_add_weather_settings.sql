-- Overview's WeatherCard needs a saved location (or two) per user, switchable
-- without a redeploy. Stored as jsonb rather than a separate table: F1 only
-- needs two fixed, user-editable locations, not a general many-to-many.
alter table public.user_settings
  add column weather_locations jsonb not null default '[
    {"id":"bratislava","name":"Bratislava","lat":48.1486,"lon":17.1077},
    {"id":"kosice","name":"Košice","lat":48.7164,"lon":21.2611}
  ]'::jsonb,
  add column active_weather_location text not null default 'bratislava';
