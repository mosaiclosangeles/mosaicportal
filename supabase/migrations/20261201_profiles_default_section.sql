-- The page the portal opens on, each person's own (Hannita, 1 Dec: "and also
-- be able to select default view").
--
-- Its own column, beside home_campus_id and for the same reason: app_access is
-- an ADMIN's record of what somebody may reach, and role/campus_id are what
-- Metrics scopes access by. A preference written into any of those would let a
-- person change their own permissions by choosing where they land.
-- This only ever decides which page is drawn first. It grants nothing: boot
-- checks the choice against allowedSections() and falls back to Home, so a
-- section taken away later cannot still be opened by having been chosen.
-- No DROP anywhere: a DROP hangs the Supabase connector (mosaic-houses CLAUDE.md).
alter table public.profiles add column if not exists default_section text;

-- profiles_self_update already lets a person write their own row, and its
-- paired trigger puts role, campus, access and archived state back for anyone
-- but an admin. default_section is deliberately NOT in that list — it is the
-- person's to set, like home_campus_id. Nothing else changes here.
comment on column public.profiles.default_section is
  'Portal section this person opens on (SECTIONS id). A preference, never a permission: the portal falls back to Home when they may not see it.';
