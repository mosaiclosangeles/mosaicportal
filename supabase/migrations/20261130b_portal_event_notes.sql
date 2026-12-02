-- Notes on a calendar event, kept as a log (Hannita, 30 Nov: "have a note
-- section where I can add notes and then we keep a log of the notes").
--
-- Who: the strategic calendar group, portal_calendar_access — the same people
-- who see Erwin's calendar. Notes sit beside his travel and plans, so they
-- carry the same reach, decided by the same table.
-- A log: insert and read only. Nothing updates or deletes a note, so the
-- record of who said what, when, stays true.
-- No DROP anywhere: a DROP hangs the Supabase connector (mosaic-houses CLAUDE.md).
-- The author is set by the database from the signed-in person, never sent by
-- the page, so a note cannot be written in somebody else's name.
create table if not exists public.portal_event_notes (
  id          uuid primary key default gen_random_uuid(),
  event_key   text not null,          -- Outlook's iCalUId, else the board item id, else the card id
  event_title text,
  event_date  date,
  body        text not null check (length(btrim(body)) between 1 and 4000),
  author_id   uuid not null default auth.uid(),
  author_name text,
  created_at  timestamptz not null default now()
);
create index if not exists portal_event_notes_key on public.portal_event_notes (event_key, created_at);
alter table public.portal_event_notes enable row level security;
revoke all on public.portal_event_notes from anon;
grant select, insert on public.portal_event_notes to authenticated;

create or replace function public.portal_calendar_member()
returns boolean language sql stable security definer set search_path = public, auth as $$
  select exists (select 1 from public.portal_calendar_access a
                   join auth.users u on lower(u.email) = a.email
                  where u.id = auth.uid() and a.see_erwin);
$$;
revoke all on function public.portal_calendar_member() from public, anon;
grant execute on function public.portal_calendar_member() to authenticated;

create policy portal_event_notes_read on public.portal_event_notes
  for select to authenticated using (public.portal_calendar_member());
create policy portal_event_notes_add on public.portal_event_notes
  for insert to authenticated with check (public.portal_calendar_member() and author_id = auth.uid());

create or replace function public.portal_event_notes_stamp()
returns trigger language plpgsql security definer set search_path = public, auth as $$
begin
  new.author_id := auth.uid();
  new.created_at := now();
  select coalesce(nullif(p.display_name,''), nullif(p.full_name,''), u.email)
    into new.author_name
    from auth.users u left join public.profiles p on p.id = u.id
   where u.id = auth.uid();
  return new;
end $$;
create or replace trigger portal_event_notes_stamp before insert on public.portal_event_notes
  for each row execute function public.portal_event_notes_stamp();
