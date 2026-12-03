-- Which Calendar view a person opens on, and which campus it starts filtered
-- to (Hannita, 1 Dec: "if I say they do have access to roadmap, I want to be
-- able to select a default view for their calendar. Like is their defaulted
-- view going to be the roadmap section, the month, or the list? And then also
-- what campus?").
--
-- THEIR OWN COLUMNS, for the reason default_section and home_campus_id already
-- have their own: app_access is an ADMIN's record of what somebody may REACH,
-- and role/campus_id are what Metrics scopes access by. A preference written
-- into any of those would let a person change their own permissions by
-- choosing how their calendar opens.
--
-- NEITHER GRANTS ANYTHING, and both are checked at load:
--   * calendar_view is honoured only if that view is actually available —
--     'roadmap' falls back to Month for anyone without the roadmap permission,
--     exactly as the view switcher already does.
--   * calendar_campus is a FILTER, not scope. It cannot widen what somebody
--     sees; the campus pickers are already built from the campuses that
--     person may read. null means All campuses, which is also what an unknown
--     or removed campus falls back to.
--
-- An ADMIN sets these on somebody's behalf in Admin → Users, which is why they
-- are here rather than only in Settings. They are still preferences, so the
-- person may change their own: profiles_self_update already lets someone write
-- their own row, and its paired trigger puts role, campus, access and archived
-- state back for anyone but an admin. These two are deliberately NOT in that
-- list, like default_section and home_campus_id before them.
--
-- No DROP anywhere: a DROP hangs the Supabase connector (mosaic-houses CLAUDE.md).
alter table public.profiles add column if not exists calendar_view text;
alter table public.profiles add column if not exists calendar_campus uuid;

comment on column public.profiles.calendar_view is
  'Calendar view this person opens on: roadmap | month | list. A preference, never a permission — roadmap falls back to Month for anyone who may not see it.';
comment on column public.profiles.calendar_campus is
  'Campus the Calendar opens filtered to (campuses.id). null = All campuses. A filter, never scope: it cannot widen what the person may read.';
