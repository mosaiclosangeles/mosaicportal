-- Who may see Erwin's own calendar in the portal, and who may approve or add
-- events on the shared Mosaic Calendar from it. Hannita, 30 Nov 2026: the
-- strategic calendar for 2027 is for Erwin, Aaron, Alisah, Carlos, and Hannita
-- and Paola while they build it — nobody else sees Erwin's calendar.
--
-- Keyed by email because that is what the Microsoft side and the people asking
-- both use. RLS on, no policies, no grants: nothing reads the table directly.
-- The portal and the calendar-events function both ask portal_calendar_rights(),
-- so the rule lives in exactly one place. The portal only uses the answer to
-- decide what to SHOW; the function uses the same answer to decide what to DO.
create table if not exists public.portal_calendar_access (
  email      text primary key check (email = lower(email)),
  see_erwin  boolean not null default false,
  can_edit   boolean not null default false,   -- approve / add on calendar@mosaic.org
  note       text,
  created_at timestamptz not null default now()
);
alter table public.portal_calendar_access enable row level security;
revoke all on public.portal_calendar_access from anon, authenticated;

create or replace function public.portal_calendar_rights()
returns jsonb
language sql
stable
security definer
set search_path = public, auth
as $$
  select coalesce(
    (select jsonb_build_object('see_erwin', a.see_erwin, 'can_edit', a.can_edit)
       from public.portal_calendar_access a
       join auth.users u on lower(u.email) = a.email
      where u.id = auth.uid()),
    jsonb_build_object('see_erwin', false, 'can_edit', false));
$$;
revoke all on function public.portal_calendar_rights() from public, anon;
grant execute on function public.portal_calendar_rights() to authenticated;

insert into public.portal_calendar_access (email, see_erwin, can_edit, note) values
  ('erwin@mosaic.org',       true, true, 'his own calendar'),
  ('alisah@mosaic.org',      true, true, 'strategic calendar 2027 (Hannita, 30 Nov)'),
  ('carlos@mosaic.org',      true, true, 'strategic calendar 2027 (Hannita, 30 Nov)'),
  ('hannita@mosaic.org',     true, true, 'building it (Hannita, 30 Nov)'),
  ('paola.mejia@mosaic.org', true, true, 'building it (Hannita, 30 Nov)')
on conflict (email) do nothing;
-- Aaron McManus was added on 30 Nov, directly in the database: he signs in
-- with a personal address, which is kept out of this repo on purpose.
