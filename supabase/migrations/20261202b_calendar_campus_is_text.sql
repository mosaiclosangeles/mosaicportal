-- calendar_campus holds a campus id OR the word 'all', so it is text, not uuid.
--
-- Three answers, not two (Codex on PR #19): nothing stored means "nobody has
-- chosen", which has meant their own campus since 8 Sep; 'all' is an admin (or
-- the person) explicitly choosing All campuses; anything else is a campus id.
-- As a uuid column the first two could not be told apart — All campuses stored
-- null, the login fallback read null as "no choice" and put their own campus
-- straight back, and the option could never take effect.
--
-- Nothing has been written to this column yet, so the cast is over an empty
-- set; it is written to survive one anyway.
--
-- No DROP anywhere: a DROP hangs the Supabase connector (mosaic-houses CLAUDE.md).
alter table public.profiles
  alter column calendar_campus type text using calendar_campus::text;

comment on column public.profiles.calendar_campus is
  'Campus the Calendar opens filtered to: a campuses.id, or ''all'' for All campuses. null = no choice recorded, which opens on their own campus. A filter, never scope: it cannot widen what the person may read.';
