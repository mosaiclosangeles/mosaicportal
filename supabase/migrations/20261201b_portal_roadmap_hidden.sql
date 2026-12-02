-- What has been taken off the Executive Roadmap (Hannita, 1 Dec: "have a hide
-- from the roadmap option", said right after "we don't need sunday gathering").
--
-- WHY A TABLE AND NOT A RULE IN THE CODE. The first ask was one name — the
-- weekly Sunday Gathering, which filled the Mosaic LA row with the same bar
-- every week and said nothing a roadmap is for. Hardcoding that name would
-- have answered this week and not the next one, and would have needed a deploy
-- every time somebody wanted something off. So the roadmap reads a list, and
-- the card has a button that writes to it.
--
-- IT IS BY NAME, NOT BY EVENT. "Sunday Gathering" is 13 separate Outlook
-- entries in a quarter; hiding them one at a time is not the ask. title_key is
-- the normalised title (normTitle in index.html — lowercased, punctuation and
-- apostrophes out), so hiding one hides the run.
--
-- IT IS SHARED, AND THAT IS DELIBERATE. The roadmap is one picture of the year
-- that Erwin, Aaron, Alisah and Carlos all read; per-person hiding would mean
-- four different roadmaps and an argument about which one is right. So the
-- list is the strategic calendar group's, like the notes beside it, and who
-- hid a thing is recorded.
--
-- NOTHING IS DELETED FROM OUTLOOK. This only ever decides what the roadmap
-- DRAWS; the entry is untouched on calendar@mosaic.org and still shows in
-- Month, in List, and on everybody's Outlook. The roadmap prints how many are
-- hidden and offers to show them, so a hidden row can never read as "there is
-- nothing there".
-- No DROP anywhere: a DROP hangs the Supabase connector (mosaic-houses CLAUDE.md).
create table if not exists public.portal_roadmap_hidden (
  title_key  text primary key,
  title      text,
  -- NULLABLE on purpose: the seed below runs as the migration, with no
  -- auth.uid(). A not-null column plus a trigger that writes auth.uid()
  -- aborted the whole migration and left the table empty.
  hidden_by  uuid,
  created_at timestamptz not null default now()
);
alter table public.portal_roadmap_hidden enable row level security;
revoke all on public.portal_roadmap_hidden from anon;
grant select, insert, delete on public.portal_roadmap_hidden to authenticated;

-- portal_calendar_member() is defined in 20261130b_portal_event_notes.sql: the
-- strategic calendar group, the same people who see Erwin's calendar.
create policy portal_roadmap_hidden_read on public.portal_roadmap_hidden
  for select to authenticated using (public.portal_calendar_member());
create policy portal_roadmap_hidden_add on public.portal_roadmap_hidden
  for insert to authenticated with check (public.portal_calendar_member());
-- Unhiding is the other half of the button, so it is a delete and not a flag:
-- a list of what is hidden should hold only what is hidden.
create policy portal_roadmap_hidden_del on public.portal_roadmap_hidden
  for delete to authenticated using (public.portal_calendar_member());

create or replace function public.portal_roadmap_hidden_stamp()
returns trigger language plpgsql security definer set search_path = public, auth as $$
begin
  new.hidden_by := coalesce(auth.uid(), new.hidden_by);
  new.created_at := now();
  new.title_key := btrim(lower(new.title_key));
  return new;
end $$;
-- create or replace, never drop: this file's own rule, and the sibling notes
-- migration does the same.
create or replace trigger portal_roadmap_hidden_stamp before insert on public.portal_roadmap_hidden
  for each row execute function public.portal_roadmap_hidden_stamp();

-- The one Hannita asked for by name, so the roadmap is right on the next load
-- rather than after somebody clicks. hidden_by is left null: nobody hid it,
-- the migration did.
insert into public.portal_roadmap_hidden (title_key, title)
values ('sunday gathering','Sunday Gathering')
on conflict (title_key) do nothing;
