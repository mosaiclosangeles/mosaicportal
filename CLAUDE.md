# Mosaic Portal

One front door for the Mosaic staff tools: Home and Calendars are native, and
Metrics, Comms, Planning and Goals are embedded live from their own sites.

- **Live at** `portal.mosaic.org` (Cloudflare Pages, deploys on push)
- **The whole app is `index.html`** — one file, no build step
- **Sign-in** uses the Mosaic Metrics Supabase project, shared across
  `*.mosaic.org` by a cookie, so the embedded apps do not ask again

## The embedded apps are not copies

The portal loads each app live from its own address, so a change shipped to
Metrics, Comms, Planning, Facilities or Goals appears here with no deploy.
Three things are the portal's own and do not follow automatically: **Home and
Calendars**, which read the planning, comms and facilities data directly, and
the **Goals and Facilities sub-menus**, which are hand-written lists in
`GOALS_NAV` and `FAC_NAV` — a page added inside either app has to be added
there too, or it will not appear in the portal.

**The Metrics sub-menu is a hand-written copy of Metrics' own tabs**, in
`METRICS_NAV`, and `metricsNavItems()` filters it by `METRICS_ROLE_TABS` — a
deliberate duplicate of `ROLE_TABS` in mosaic-metrics. Two things follow: a tab
added inside Metrics has to be added here too or it will not appear in the
portal, and a tab a role cannot see must not be offered here either. Metrics
bounces a role to Overview rather than erroring, which is worse than an error —
the tab reads as clicked and quietly is not the page that was asked for. The
same is true of the view the frame is sent: `pageEmbed('numbers')` falls back
to Overview rather than asking for a view the rail does not offer.

**Adding a section takes four edits, not one.** Facilities shipped broken
because only three were made: the rail entry, the sub-menu and the embed URL
were there, and the router was not, so clicking Facilities fell through the
`S.section===` chain to its final `else` — which is Settings. Whenever a
section is added, all four have to move together:

| Edit | Miss it and |
|---|---|
| `SECTIONS` | there is no rail button |
| the `S.section===` chain in `render()` | the button shows the Settings page |
| `SECTION_PATH` + `PATH_SECTION` | the URL never changes, and a deep link 404s into Home |
| the `closest(...)` list at the top of the click handler | `data-` buttons in that section are dead, because nothing reaches the handler |

That last one is the least obvious: the delegated click handler starts with one
long `closest()` selector, and an attribute missing from it never gets as far
as its `if`. The Facilities sub-menu was inert for exactly that reason.

**The portal hands its sign-in to the apps it frames.** An embedded app posts
`mosaic-auth-request` to its parent and the portal replies with the session;
the app calls `setSession()` and gets in. This exists because the cookie on
`.mosaic.org` is not readable in every window — a private one is where it
failed — and because Chrome is narrowing what a framed page may read from
storage. Both ends check the other's origin against `*.mosaic.org` and post
to that exact origin, never `"*"`.

**An embedded app must run with `autoRefreshToken:false`.** Refresh tokens
rotate on use. Two clients refreshing one cookie means whichever goes second
spends a token the first already spent, gets a 400 and drops its session —
which is precisely how Facilities came to show a password box inside a portal
the person had just signed into. The portal is the only client that refreshes.

**The calendar has three sources, and they are not the item types.**
`SOURCES` (Mosaic Calendar / Staff / Facilities) is a filter chip over one or
more item types — Staff covers both `other` and `away`, and `comms` maps to no
source at all, so it never draws. Filter through `shown(e)`, never through
`S.filters.has(e.type)`, or the rows Loyda asked to be folded together come
apart again. `tests/drive-portal.mjs` asserts the three by name.

**A comm belongs to an event by its own reference, and only otherwise by
subject.** `comm_events.board_item_id` now exists — the comms app sets it when
a message is started from a planning card — and `commLink()` prefers it: set,
it is the whole answer, with no window and no word matching, and the comm
belongs to that item and no other. That is the upstream fix the paragraph below
was waiting for; it arrived on 10 Sep and this note was stale for a day, which
is its own lesson about keeping the record with the code.

**A message can now be linked to several events** (5 Nov): `board_item_ids`
(text[]) holds every one and `board_item_id` only the first, so the portal reads
the array and a comm shows under each event in it — reading `board_item_id`
would hide it from all but the first. An empty array is "nobody has said", as
null was, and falls through to the inference below.

The inference still runs, and still matters, because nothing was backfilled:
every message written before the column existed carries null, and guessing
which of those 242 rows belonged to which event would have attached the wrong
email to an event and read as fact.

**How that inference works, for the rows with no reference.** `commRelated()`
asks whether every distinctive word in the *comm's* name appears in the event's
(`subjectWords()` strips the channel and timing words — email, text, promo,
weekday names — and stems plurals), and `commWindow()` limits it to the item's
own Kick-Off→Debrief runway from the mirror, or ±21 days without one. It reads
one way on purpose: a comm is named more narrowly than the event it serves, so
"Bible Studies" reaches "Regional Bible Studies" but "ERM Text" reaches neither
Team Huddle nor Men's Camp. Same-day was the first rule and it hung two ERM
sends off a staff birthday; exact title was the second and matched almost
nothing. As `board_item_id` gets filled in, this matters less and less — but it
must keep working, because it is the only thing that speaks for every message
already written.

**The calendar has two views, and an entry opens a card over them.** Month is
where it opens; List is the same month read down the page. Both draw from
`evOn()`, so a day cannot show one thing in the grid and another in the list.
Clicking an entry calls `openCard()` — a centred dialog over whatever you were
reading, closed by its ×, the scrim or Escape. It is deliberately **not** a
section: `pageEvent()` renders into the overlay, there is no URL for it and no
history entry, because the page behind it has not changed. The old full-page
`event` section (and its Back button) is gone; so is the week grid, which
Loyda's review called "really off", and which was a second grid to keep in
step with the first.

**Home's cards are numbers you can open.** A card with a list carries
`data-cardlist`; clicking it calls `openList()`, which draws the items behind
the number in the SAME dialog `openCard()` uses, so picking a row swaps the
contents for the full record rather than stacking a second thing over the
first — and the record carries a way back to the list it came from. What each
card counts is read at click time by `cardListOf()`, never stored, so the list
and the number printed above it cannot disagree; the test asserts they match.
That is also why `CLOSEOUT` is the items and not a tally. Click, not hover: a
hover panel is unreachable on a phone, which is where these get read.

**A card is a `<button>`, and a button centres its own contents.** So the
shorter a card's text, the further down the card its title sat — four cards in
a row starting at four different heights. `text-align:left` fixed the
horizontal half of that years ago and left the vertical half in place, which is
why it read as a mystery rather than a rule. `.card` is a flex column from
`flex-start` now, and `.card .k` reserves two lines (`min-height:2.9em`, two
lines at the body's 1.45) so a title that wraps does not push its number below
the others'. `tests/drive-portal.mjs` asserts all four share one title top and
one number top.

**"Waiting on you" is yours; a campus's missing numbers are the campus's.**
It once counted every flagged item on the board for everyone, so the number read
the same for all of us. `waitingOnMe()` counts what the signed-in person OWNS and
what is still outstanding on it: a Sunday inside six weeks with no speaker, an
item flagged for review, and a Sunday whose attendance was never entered.
`closeOutList()` is the other half — a campus pastor sees their campus's pending
numbers even where somebody else owns the item, because Alisah does not own the
Bible studies and Andres does, so it is waiting on *him* while the numbers are
still missing at *her* campus. The same Sunday therefore reads one way to its
owner and the other to the campus, and never both to one person. Those rows carry
`noClose`: closing one out would mark the board Complete with the attendance it
is waiting for still missing.

**An admin is looking at Mosaic, not at their own plate.** `seesAll()` —
`role==='admin'` and not previewing another role — makes Home count the whole
board, because the person who builds these apps owns nothing on one and owner
scoping answered her Home with three empty cards. The titles change with the
scope: "On Mosaic's plate this week" and "Waiting on someone", never "Waiting on
you" over thirty items that are Andres's. Previewing a role turns it off, which
is the whole point of previewing.

**Who may close something out: an admin, or the item's owner.** `canCloseOut()`
is the one rule, asked by both the card and the inline button in the list, and a
card that cannot offer it says who owns the item instead of leaving a gap. It is
the UI honouring the rule, **not a boundary** — `board_set_status()` is granted
to `anon` because the planning board itself has no sign-in, so anyone who can
reach the board can still change a status there. Say that rather than implying
the button is a lock.

**Who you are on the board comes from `board_owners.email`**, the mapping the
Monday digest is keyed on, so Home and the digest cannot disagree about whose
work this is. First-name matching is not merely loose, it is wrong — "Aaron" and
"Aaron Weits" are one person and "ACM" is another — and survives only as the
fallback for somebody not mapped yet. Anyone it gets wrong is fixed by mapping
them, not by guessing harder.

**An absence may only be claimed from a read that succeeded.** `METRICS_LOADED`
gates every attendance check; an empty `METRICS_DATES` from a failed fetch would
accuse every owner on the board of missing a week they filed on time. The same
reason the test stub now answers the `campuses` table: it returned `[]`, so
`campusIdOf()` answered null for everything and every campus-keyed assertion
passed by not running.

**Facilities work is on "Waiting on you" too.** Hannita, 2 Oct: the repairs
somebody is overseeing and the rentals coming up belong on Home with everything
else. `loadFacWork()` reads open requests from `v_fac_requests` and their
`fac_repairs` rows with the person's own session, and `facWorkRows()` turns them
into three kinds: a **repair** you reported (`requested_by`/`requested_for` is
your id — not a board name, so it reaches somebody who owns nothing on the
board) with its next step in the bot's words; a room request **waiting on a
decision**; and an outside **rental** inside six weeks with checklist steps
open. The last two, and a repair quote nobody has answered, go to whoever
`can('facilities','approve')`. A failed read leaves `FAC_WORK` null and adds
nothing. These rows carry `go`/`item` rather than `evId`: a repair often has no
date and no portal card, so the row opens the request itself in Facilities via
`?request=<id>` — which "Open in Facilities" on an event card now sends too.

**Location and time are not checked, and that is deliberate.** The board's drawer
holds title, dates, time, speaker and description — there is no location field at
all, and the mirror's `location` column is filled for 3 items of 261. Time exists
but the board labels it optional and 87 of 87 upcoming items leave it blank.
Either check would flag the whole board and teach everyone to ignore the card.

**Worth a look is the Monday digest's own ranking, not a second opinion.**
`priorities_for()` in the board's database is what the Slack digest is built
from — it decides the sections, the order and the reason on every row — so the
portal calls the same function rather than working out its own version. Home
and the Monday post disagreeing about what needs attention is exactly how the
competing digest template happened on 13 Aug. The prose stays in the Slack
digest; what crosses over is the ranking, the section and the board's own
`why`. It is keyed on a Slack id, so the signed-in person is resolved through
`board_owners.email`; anybody not mapped there falls back to the flagged list,
which is what everyone had before.

**A merged card's board id lives on the board's part, not on the lead.** A card
leads with whichever part ranks first — for Men's Camp that is the shared
calendar's copy — so reading `pmId()` off the lead sent Planning an empty id
and opened it on its front page. `boardPart()` finds the `pm:` part; use it
anywhere the board's own id is needed.

**A home campus is a preference; `campus_id` is a permission.** Metrics scopes
what a person may SEE by `profiles.campus_id`, which is an admin's to set, so
the campus somebody picks for themselves had to be its own column
(`home_campus_id`) — otherwise setting your own default would re-scope your own
access. It only ever fills a form in. RLS could not restrict which columns a
self-update touches, so `profiles_self_update` is paired with a trigger that
puts role, campus, access and archived-state back for anyone but an admin; the
trigger skips writes with no `auth.uid()`, so the service role and the edge
functions still work.

**A location that is a link is "Online", and a link is followable.** Outlook
keeps the meeting URL in the location field, so an Arena call arrived with a
70-character Zoom address standing where the room should be — in the card's
subtitle, in the list, and a third time under Where, none of them clickable.
`placeOf()` answers where it is (a hybrid location keeps its room and gains
"· Online"), `meetLink()` answers how to get in, and `linkify()` — escape
first, then anchor — makes any address left in the text followable. The URL is
never dropped from the data, only from the place: a card that quietly lost the
only way into the meeting would be worse than an ugly one. Hannita, 10 Sep.

**A web address does not always carry its scheme.** The staff Zoom is booked in
Outlook as `www.mosaic.org/teammeeting`, and `URL_RX` only matched `https?://`,
so it was neither linkified nor read as Online — it sat in the card as plain
grey text three times over. The pattern now also takes `www.` and **nothing
looser on purpose**: a bare `something.org` branch would catch the domain half
of every email address. Two consequences worth knowing. `hrefOf()` exists
because a scheme-less `href` is a RELATIVE link — `href="www.mosaic.org/x"`
resolves to `portal.mosaic.org/www.mosaic.org/x` — so anywhere a link is built
by hand (the Join button does) it has to go through it, not just `linkify()`.
And `meetLink()` falls back to a lone URL whose host is not a known vendor,
because Mosaic's own redirect will never be on an allowlist and `placeOf()` has
already hidden the address behind "Online" — except a link to one of our own
apps, which `ourApp()` reads off `SECTIONS`: a facilities request URL is a
record of the booking, not a door into a meeting.

**An embedded app can ask the portal to move, and the ask has two halves.**
`mosaic-can-navigate` is answered with `mosaic-navigate-ok` at load time, and
`mosaic-navigate` moves the section and replies `mosaic-navigated`. Both
matter: a frame cannot tell whether the portal listens, and finding out by
trying is worse than it sounds — the answer arrives after the click, and a
`window.open` from a frame with no user gesture behind it is silently blocked,
so the facilities card renders a button or a plain link depending on the reply.
`NAV_ALLOWED` lists the sections that may be arrived at this way and the fields
each may carry; **Planning belongs in it** — it is the section the facilities
event card actually asks for, and leaving it out sends that click to a new tab,
which is the thing Hannita asked to be rid of. A bare move (no page, no params)
books no form: defaulting it to `page=new` landed people on the board's
new-item form when all they clicked was the name of the app they were reading.

**The portal answers for the apps a frame cannot read.** A planning card shows
what is booked and what was counted for its event, in its Connected panel. The
board cannot read either: both live in the Mosaic Metrics project behind RLS
keyed to `auth.uid()`, and the board runs on a publishable key with no session.
So it asks — `mosaic-connected-request` — and `connectedFor()` answers with the
signed-in person's own session. That is the point rather than a workaround: the
card shows exactly what THIS person may see, decided by the same policies
Facilities and Metrics already enforce. Only the fields the panel draws go back;
a booking carries internal notes and a requester's phone number, and a planning
card is not where either belongs.

**Closing out writes through the database, not through a second copy of the
board's save.** The board saves by reading the row, replaying a small op and
PATCHing behind a `version=eq.N` guard. Reimplementing that protocol in the
portal would be two writers with two copies of a concurrency rule to keep in
step — so the "Close it out" button calls `board_set_status()`, a Postgres
function that does the same change in ONE statement: atomic by definition,
nothing to race against. It writes exactly what the board's `edit` op writes
(`edits[id].status`) and MERGES into that item's existing edits, so a title,
owner or date already saved against it survives. The button never says it
worked before the database returns — a tick over a failed write is how somebody
loses an afternoon and finds out on Monday — and only then is the local copy
marked, because the mirror this page reads is a nightly sync behind.

**Attendance is one campus, and only a Sunday gathering may claim it.** Two
separate ways a card claimed a number nobody had counted for it. `METRICS` used
to sum `in_person_total` across every campus on a date, so 6 Sep read 2,373 —
Los Angeles 1,051 plus Ecuador 811, Mexico 439 and London 72 — and once Home
started saying "This week's attendance in Mexico" that vagueness became a
confident wrong answer. `METRICS_BY_CAMPUS` keeps them apart;
`metricsForCampus()` maps the board's short names onto Metrics' campus ids and
answers with NOTHING for one it does not know, because a blank panel is honest
and a stranger's attendance is not. Separately, the card decided "this is a
Sunday" from the weekday alone — so Kids Training, Choir, Baptisms and Child
Dedications, which are nested under the gathering and inherit its date, each
got handed the whole day. The mirror carries `is_sunday` and `parent_id`, so
`isGathering` reads the board's own answer rather than re-deriving a worse one.
Hannita caught both on the real card, 11 Sep.

**`wantAttendance` is the board's word, and it is honoured, not re-decided.**
Attendance has no reference to match on, so it matches on date and campus — and
an item nested under a Sunday *inherits* that Sunday's date, so Choir, Baptisms
and Child Dedications all carry the gathering's day and campus. Matching those
would hand each of them the Sunday's attendance as its own: three cards claiming
one number, none of which counted them. The board knows about its own nesting,
so `canOwnAttendance()` there decides and this does not go looking when the
answer would be wrong. Hannita caught it on the real board, 10 Sep.

**Facility bookings are one of those sources.** `loadFacilities()` reads
`v_fac_requests` out of the same Supabase project with the signed-in person's
own session, so RLS decides what they see. It draws `block_start`/`block_end`
rather than `start_at`/`end_at`: a booking is the room being unavailable, and
that includes setup and teardown — reading `start_at` would show a 2pm setup
as a 5pm wedding and leave the room apparently free at three.

## The strategic calendar (Hannita, 30 Nov 2026)

Erwin asked for a 2027 strategic calendar for himself, Aaron, Alisah and
Carlos. It is the portal's own calendar with more on it, not a new one
(Hannita: "we're not creating something new").

- **Pending is a "?" in an Outlook title.** Alisah loads ministries' proposed
  dates onto calendar@mosaic.org as "NYC?", "Team Night?". `pending` comes from
  `calendar-events`; the All / Approved / Pending filter reads it in `shown()`.
- **Approve and New write to Outlook**, through `calendar-events`
  (`action:"approve"` takes the "?" out and swaps the Pending category for
  Approved, then reads it back; `action:"create"` adds the "?" when proposed).
  They need the Graph app's `Calendars.ReadWrite`; without it the function
  says so and nothing changes.
- **Erwin's own calendar (erwin@mosaic.org) is for the people in
  `portal_calendar_access`**, asked through `portal_calendar_rights()` by both
  the page (what to show) and the function (what to read or write). Private
  entries come back as "Private" with nothing else. Never gate it on
  `profiles.role`: a Portal admin is not automatically in this group.
- **Strategic colours: status is the fill, where is the stripe** (Paola,
  1 Dec, replacing the 30 Nov scheme). **Status**: mustard = pending, a
  decision still to make (plus a dashed outline and its "?"); green =
  approved, live (`STAT`, `--st-pend`, `--st-ok`). **Where** is a 4px left
  stripe, a chip in List and a tag on the card (`WHERE`, `whereKey()`): LA
  charcoal, NYC royal blue, Chicago bright blue (Paola swapped those two),
  London aubergine, Mexico red, Ecuador light blue, Online light grey,
  Erwin's calendar teal (a stand-in, nobody has picked it), Staff dark green,
  Facilities orange. Phone month dots are the status colour only. The colour
  key is clickable and shares its switches with the Filter panel's Campus row.
- **Time is its own control, not a view** (Paola, 1 Dec: "a time filter like
  in metrics"): Month | List, then a time select (`timeOptions()`) that
  defaults to Q1 2027 until it ends (`defaultRange()`). A range spanning
  months draws one foldable month per heading (`S.mOpen`). The approval cards
  show only the status chosen, both when it is All.
- **The function's source of record is `supabase/functions/calendar-events`**
  in this repo. It reads every page of `calendarView`; it used to stop at the
  first 250 events, which cut off most of 2027.
- **On a phone the month is dots** (`monthDots()`, by width through
  `isPhone()`): a dot per entry, an open ring for a proposed one, and the day
  you tap listed underneath with the same rows as List (`clRow()`). Seven
  columns of names at 390px read "Ma…", "Le…". The header sticks under the top
  bar, a sideways swipe moves a month, and every control is at least 34px.
- **Dark mode is the phone's own setting** (Settings → Appearance defaults to
  System). The tints and text shades have dark values under `html.dark`, so a
  new pill or tag should use the tokens, never a hard-coded light colour.
- **Second round (Hannita and Paola, 30 Nov afternoon):**
  - **The top is a period button and a Filter button.** The period ("November
    2026", "Q1 2027", "Next 90 days") opens the time frames, like Metrics;
    Filter opens a panel of rows (Status, Calendars, Campus, Colours), like
    Loyda's planning board, with what is chosen shown as chips. List is a
    range, not a month — the next 90 days by default.
  - **One event, one card, across calendars**: `mergeCards()` joins Outlook's
    shared `iCalUId` (with the date) before the title rule. Approve renames
    every copy (`erwinId`). The card says where an event **Lives on**, with a +
    to add it to the other calendar, either way (`livesOnBox()`, `copyTo()`,
    `action:"copy"`; Paola, 1 Dec) — a copy with a `transactionId`, never an
    invite, and never one of Erwin's private entries.
  - **Notes** are `portal_event_notes`: read/insert for the strategic group
    only, author stamped by a trigger, no update or delete — a log.
  - **Milestones and phases use the board's names and words** (`BOARD_MILESTONES`,
    `BOARD_PHASES`, copied verbatim). The board renamed them on 23 Nov; rename
    them there and they must be renamed here.
  - **Board campus "Global" is church-wide** (`CHURCHWIDE`), not a campus.
  - **The last calendar load is kept on the device** (`cal-cache-v1:<user>`,
    seven days, cleared on sign-out) and drawn at once, marked "Updating…".
  - **"Keep me signed in on this device"** on sign-in (`portal-remember`):
    unticked, the session lives in sessionStorage only.
- `tests/strategic-calendar.mjs` covers all of it with made-up events.

## The Executive Roadmap (Erwin's brief via Hannita, 1 Dec 2026)

The year on one horizontal timeline, category rows down the side — "less of a
calendar, more of a roadmap". It is a second VIEW of calendar@mosaic.org, never
a second table: item 08 of the brief is one source of truth, so approving a
date on the Calendar changes it here because there is only one of it.

- **It is a VIEW of the Calendar, not a section** (Hannita, 1 Dec: "the roadmap
  should not be a separate thing... should be here, as a section like Road Map
  | Month | List"). `roadmap` stays in `SECTIONS` with `inMenu` ONLY so the
  per-person permission and its Admin → Users checkbox keep working; the rail
  does not draw it, `S.view==='roadmap'` draws it, and `/roadmap` redirects to
  the Calendar on that view. The month it shows is the Calendar's own period —
  there is one idea of "which dates", not two, so it has no month tabs.
- **Nobody's role grants it.** `roadmap` carries `restricted:true` and no role
  preset lists it, so the view is offered only where an admin ticks it for that
  person (`app_access.roadmap===true`). `PERM_SECTIONS` generates that checkbox
  from `SECTIONS`, so nothing had to be added by hand.
- **A LABEL MAY ONLY USE EMPTY SPACE** (Hannita, 1 Dec: "this is so messy",
  "nothing should have overlapping text"). A short entry is a chip of its real
  dates and its name is a SEPARATE grid cell spanning exactly the free columns
  before the next entry in its lane — so two labels cannot overlap, and where
  there is no gap there is no label and the name is on the hover, the
  `aria-label` and the card. Spilling labels over each other at January's real
  density produced "aMCKtDaying".
- **The row name is FILLED, and the fill and its ink are chosen together.**
  `rowFill()` takes the better of black and white and, where even that cannot
  reach 4.5:1, darkens the fill until it does; the left edge keeps the true
  category colour so the row and the key still match. Seven of the eleven
  failed 4.5:1 as a flat fill with white on them.
- **The whole period is ONE grid, running LEFT TO RIGHT** (Hannita, 1 Dec: "i
  need to be able to move left to right horizontally not vertically"). It drew
  one grid per month, stacked down the page — which answered Codex's "a quarter
  must not silently drop February and March" by making the period read
  DOWNWARDS, the one direction a roadmap must not read in. `rmRangeGrid()`
  spans every day in the range with a month band across the top, so a quarter
  is scrolled sideways. Codex's rule still holds and the test still asserts
  all three months are drawn. It also restores ONE set of day columns, so a
  bar's position is its date everywhere on the page.
- **The Filter panel applies here too.** `rmCards()` filters by the same
  `shown()` the Month and List views use, merging first so a card is judged on
  all of its parts — otherwise turning every calendar off left every bar on
  screen while the chips said they were filtered.
- **Every day cell carries its own date** (`data-d`), and the drag reads that
  rather than counting columns. A column's position in the page is not its day
  of the month once there is more than one grid — and it means a drag CAN cross
  into another month, by dragging down into that month's grid, whenever the
  period covers both.
- 🐛 **Which month the pointer is in is the GRID's question, not the header
  row's.** Each month grid carries one row of day headers at its top, so
  picking the header row nearest in Y picked the NEXT month's headers for
  everything below the midpoint between them — about row 6 of 11. February
  packs 28 columns into January's width, so the same pixel travel is a
  different number of days: a purely horizontal drag of LA Marathon (the last
  row) from Jan 10 to Jan 22 wrote Jan 21, and a purely VERTICAL drift across
  that midpoint shifted the date by ~28 days while the rule is that vertical
  movement changes nothing. `rmGridAt()` resolves the grid by its own box
  first. The same mistake made the side of February read as the end of the
  quarter; only the first grid's left edge and the last grid's right edge are
  the period's edges.
- 🐛 **The drag hint has to live outside the thing that scrolls.** It sat at
  `top:-24px` inside `.rm-wrap`, which is `overflow:auto` — start-side overflow
  is clipped, so the only message anybody reads while dragging was never on
  screen, and the test could not tell because it asserted `textContent`. It is
  a `position:fixed` pill now, `pointer-events:none`, and the test asserts its
  box is in the viewport.
- **One decision about the address, in `wantPath()`.** The Roadmap is a view
  with an address of its own, so `render()` rewrote `/roadmap` to `/calendar`
  and `pageCalendar()` rewrote it straight back — two `replaceState` calls per
  render undoing each other. A trackpad pinch is one render per wheel event and
  Safari caps `replaceState` at about 100 per 30 seconds, so the address would
  silently stop tracking the view.
- **A move in flight locks its card.** `render()` replaces the bar the moment
  the writes go out, and the replacement was draggable again, so two drags
  could overlap and whichever response landed last decided the date. `RM_SAVING`
  holds the EVENT ids, because the button does not survive the redraw.
- **`/roadmap` is the Roadmap view's own address.** Rewriting it to `/calendar`
  meant a reload came back on Month, so the link and the "Opens on" preference
  both survived exactly until somebody refreshed.
- **It scrolls and it zooms.** The grid is its own scrolling area with the days
  sticky at the top and the category names sticky at the left. `S.rmZoom`
  scales the day columns; a trackpad pinch arrives as a ctrl+wheel event, and
  no bar carries `touch-action` until a drag has actually begun, so a phone
  pinch is still the browser's own.
- **A US holiday is Other, with its own tag**, and is never hidden as staff
  noise — a closed office changes what can be planned around it.
- **The categories are Hannita's, now nine** (1 Dec), verbatim and in her
  order: LA Speakers · Mosaic LA · Mosaic NYC · Mosaic Global · Mosaic MSC ·
  Campuses · Arena · ERM Travel · Other. **Focus and Dates were taken out the
  same afternoon** ("remove dates", "remove focus as well"): both were filled
  only by naming an entry that way, neither had a single entry on the real
  calendar, and they sat as two blank rows above everything that mattered.
  **Mosaic LA takes the
  rhythms with it** — her own bracket, "this would include Mosaic + Rhythm" —
  so 21 Days of Prayer sits with the Sundays it serves. **Campuses** is every
  campus that is not LA or NYC, which have rows of their own.
- **Which row an entry lands in is derived, not stored** (`rmRow()`), and was
  checked against the real Jan–Mar 2027 calendar rather than guessed. Order
  matters and is not arbitrary: Focus, then the city, then ERM/Arena/MSC, then
  NYC, then speakers, then the other campuses. 🐛 `\bfocus\b` swallowed "Arena
  Call: Business Focus"; Focus is the month's THEME, written "Focus: Culture",
  so it anchors to the start of the title.
- 🐛 **A named row is never staff noise.** `INTERNAL` — the Calendar's own
  staff-lane test — contains `arena call`, which is right where the question is
  whether something belongs on the staff lane, and wrong here: it hid every
  Arena call from the one row they exist for. `INTERNAL` is unchanged and
  `rmIsStaff()` asks its own question instead, via `RM_NAMED`. Anything landing
  in Arena, ERM, MSC, New York, Speakers or Rhythms is roadmap work whatever
  lane it arrived on; only Mosaic and Others can be noise.
- **Most of the calendar is not roadmap.** Of 31 entries in those six weeks,
  about 18 were birthdays, PTO, office-closed days and the weekly Team Huddle.
  So `RM_STAFF` is off by default and the number hidden is PRINTED — rows that
  quietly disappear read as "this is everything".
- **A month must fit the screen.** Columns are `fr`, not pixels. The first
  version used `48px` with Sundays at `120px`, which ran January off the right
  edge at 1500px — the same complaint Hannita had made about the phone calendar
  an hour earlier.
- **Every day is the same width** (Hannita, 1 Dec: "all the days need to be the
  same size"). Sundays were 1.7fr, which made the grid read as a calendar — the
  thing this view exists not to be — and made a bar's length say something
  other than how many days it runs. A Sunday is still marked, by its black
  header, not by being wider. **Soft grey lines** run down the days, one
  repeating gradient on `.rm-rowbody` sized by `--days`.
- **LA Speakers is drawn from the BOARD, not from a title** (Hannita, 1 Dec:
  "Speakers are not showing"). Nothing on calendar@mosaic.org is named after a
  speaker, so `rmRow`'s `\bspeaker\b` matched almost nothing and the row was
  empty. Who is speaking lives in the planning board's own `speaker` field —
  the same field the Monday digest chases. `rmSpeakerCards()` makes one entry
  per LA gathering that HAS one, named after the person, on that day. Derived,
  never stored: set the speaker on the board and the name appears here. A
  gathering with nobody set adds nothing, because an empty cell is honest and
  the board already flags it.
- **Hide from the roadmap, BY NAME** (Hannita, 1 Dec: "have a hide from the
  roadmap option", right after "we don't need sunday gathering"). The weekly
  Sunday Gathering filled the Mosaic LA row with the same bar every week;
  hardcoding that one name would have answered this week and not the next, so
  the roadmap reads `portal_roadmap_hidden` and the CARD writes to it. By name
  because "Sunday Gathering" is 13 Outlook entries in a quarter. It is the
  strategic group's shared list, not per-person — four different roadmaps is an
  argument about which is right. **Nothing is deleted**: the entry is untouched
  on the calendar and still shows in Month and List, the button says so, and
  the count of what is hidden is printed with a way to show it.
  🐛 The first version filtered them inside `rmCards()`, so the count was taken
  after they were gone and always read zero — the one failure this mechanism
  must not have, since a row that quietly disappears reads as "this is
  everything". `roadmapBody()` filters and counts.
- **Full screen** (Hannita, 1 Dec: "add fullscreen view button instead"). It
  asks the browser for real full screen and falls back to filling the window,
  so the button always does something on an iPad or where the request is
  refused; `fullscreenchange` drops the class when the browser leaves by
  itself, or the page would stay stuck wide.
- 🐛 **An anniversary is staff business too.** `RM_STAFF` had birthdays and PTO
  but not `anniversary`, and a NAMED row is exempt from the lane test — so
  "Erwin & Kim's Anniversary (1984)" sat in ERM Travel, the one kind of
  birthday that still showed (Hannita, 1 Dec: "Roadmap does not need the
  birthday... also road map does not need ptos"). The title decides first now.
- **One event on BOTH calendars is one card** (Hannita, 1 Dec: "whatever is in
  erwin's calendar that is already in mosaic's calendar do not duplicate it").
  `mergeCards()` already joined on `iCalUId` and then on the exact title, which
  catches an INVITE. It does not catch a COPY: `action:"copy"` deliberately
  writes a new event, so the copy has its own uid, and whoever made it by hand
  rarely types the title character for character — "Only Spirit" and "Only
  Spirit Tour" drew two bars in two rows on one day. `rmTitleLink()` joins
  them when, on the same date and ACROSS calendars, one name contains the other
  as whole words. The 8-character floor is the guard: without it "NYC" would
  swallow every New York entry on its day. Same-calendar duplicates are left
  alone — two entries on one calendar are usually two real things.
- **A wide bar carries its own label; a narrow one cannot.** Three days is
  ~90px and no title fits, so a short entry draws as a chip of its real dates
  and prints its name BESIDE itself in body text (`.rm-ev.narrow`), flipping
  left near the right edge. The first version spilled white text onto a white
  page, which reads exactly like a clipped label.
- `tests/roadmap.mjs` covers all of it with made-up events.

- **Dragging a bar moves it in Outlook** (`action:"move"` on `calendar-events`).
  Dates only: the title, the "?", the categories, the room and the notes are
  untouched, so dragging a proposed date keeps it proposed. It never changes a
  ROW — a row is derived from the title, so a vertical drag would have to
  rename the event to stick, and half-working is worse than not offering it.
  A timed event keeps its time: the whole entry shifts by whole days. A
  repeating event is refused server-side, because moving the master moves every
  date and splitting the series is not undoable. The bar shows where it is
  going while the write is in flight and **goes back if the write fails** —
  nothing says "saved" before Outlook confirms.
  **A cancelled drag is not a drop** — `pointercancel` has its own handler and
  writes nothing; the browser takes a pointer away for its own reasons (an OS
  edge gesture, palm rejection, a second finger) and the person let go of
  nothing. **A card that cannot be moved WHOLE is not draggable at all**: a
  card can merge the planning board's entry with Outlook's copy and only the
  Outlook half is writable from here, so moving it would leave the board's on
  the old date and — since cards group by date — draw one event as two bars.
  **A copy Outlook refuses goes back on its own**, because every copy is moved
  on screen before the writes go out, and the message says which one is still
  on the old date.
  The flag that stops a drag also opening the card is cleared on every
  `pointerdown`: a mouse drag often produces no click at all, so a flag left
  set swallows the next real one.
- **Others is what the CITY is doing** (Hannita, 1 Dec: "like NYC marathons or
  LA marathons"). `RM_CITY` is checked FIRST, before the campus and rhythm
  rules, so "NYC Marathon" is the city and not Mosaic's New York work, and a
  marathon weekend is never filed as one of Mosaic's own rhythms. A city event
  is never staff noise. Add one to calendar@mosaic.org and it lands here.
- **Picking a category dims the others; it does not box the one picked**
  (Hannita, 1 Dec: "when I select one, it looks so weird... everything else
  just is like maybe not highlighted or something"). `.rm-rowname.on` drew a
  3px INSET ring in the row's own ink, so on Mosaic MSC's purple it was a
  white rectangle floating inside a purple one — which reads as a rendering
  fault, not a selection. Selection is said by what RECEDES now: the chosen
  row keeps its true colour and every other row NAME loses most of its
  saturation and opacity. It does not dim the BARS — `roadmapBody()` filters
  the cards by the chosen row before the grid is built, so the other rows
  hold none. The first draft of this bullet said the opposite ("nothing is
  hidden"), beside a CSS rule that could never match; filtering is what was
  asked for on the colour key ("that only shows me those ones"), so what
  changed is the description, not the behaviour.
- **The period corner is the way back to everything** (Hannita, 1 Dec: "if I
  click back on the Q1 2027, it will show me all of them"). It carries
  `data-rmrow=""` — the same handler the rows and the colour key use, so
  there is one idea of what is focused — and only looks clickable while
  something is focused. The colour key marks the focused row too (`sel`),
  because a key that stayed uniform while the grid behind it was narrowed to
  one row is how a filtered page reads as a broken one.
- 🐛 **`esc()` escaped only `& < >`, never quotes** — and nearly every caller
  drops the result into a double-quoted attribute. A calendar entry titled
  `A" onmouseenter="…" z="` closed the attribute and added its own handler,
  which ran on hover. Anyone who can set a title on calendar@mosaic.org could
  do it and **an inbound Outlook invitation is enough**; the portal holds the
  Supabase session it hands to every app it frames. It escapes `"` and `'`
  now — safe in text too, so no caller has to know which context it is in.
- 🐛 **A speaker entry may only swallow ONE DAY.** `rmSpeakerCards` folded in
  every card on that date whose title held the person's name, from any row,
  into an entry that is one day long. A Sunday with "Speaker: Erwin McManus"
  therefore ate an 11-day "Erwin McManus Brazil Tour": the bar vanished from
  ERM Travel, the subtitle still claimed everything was on the roadmap, and
  the trip survived as an undraggable one-day chip. A multi-day entry is
  never the same thing as the Sunday it starts on.
- 🐛 **The zoom lost its per-event clamp** when the throttle was rewritten,
  while the comment above it went on claiming the clamp was there. A trackpad
  sends many small deltas, but a mouse wheel sends one notch of `deltaY:100`
  — unclamped, one click went from 100% to **400%**.
- 🐛 **A bar with no gap beside it printed no name anywhere.** The name goes
  beside a narrow bar only where there is free space before the next entry;
  back to back with neither wide enough, the rule emitted neither and the bar
  was blank. A phone has no hover to recover it. With no gap the name now
  goes inside, clipped.
- **The accessible name is the name, not the instructions.** The drag hint
  was folded into `aria-label`, so a screen reader announced "21 Days of
  Prayer, Drag to move · drag an end to change its length" — and on a label
  beside a chip the visible text and the accessible name disagreed, which
  breaks voice control. They are two attributes now (`aria-label` and
  `data-hint`); the hover card reads both and prints the hint smaller and
  grey beneath the name (Hannita, 1 Dec).
- 🐛 **"US Open" was filed as Mosaic LA's own work.** `RM_CITY` is checked
  first and decides what is the CITY's rather than Mosaic's, and it had no
  tennis term, so the entry fell through to the campus rules. The row an entry
  lands in is a claim about whose event it is, so this is worse than not
  drawing it. The tournaments are matched BY NAME: `open` alone would swallow
  "Open House" and "Doors Open". The big cultural dates live on
  calendar@mosaic.org like anything else — Super Bowl LXI (14 Feb 2027, SoFi,
  and Valentine's Day) was already there; LA Marathon, NYC Marathon and the
  US Open were added 1 Dec. A date nobody has officially published says so in
  its own description rather than reading as settled.
- **Orange answers one question: is this settled?** (Hannita, 1 Dec, an hour
  after taking the pending colour out: "mark these in orange for now".) Both
  hold, because they answer different questions — the BAR's colour says what
  something is, one of the eleven; orange says the date is not settled, and it
  appears only as the "?" tag, the dashed outline and the key. It is not a
  twelfth category and never colours a bar.
- **An event naming MSC and ERM is MSC.** `rmRow` asks MSC before ERM, because
  ERM Travel is for ERM's own trips and Hannita filed the Jan 31 Team Night /
  Commissioning under MSC. Order in `rmRow` is a decision, not an accident.
- **NOTHING on the roadmap says pending** (Hannita, 1 Dec, hours after asking
  for the tag: "we don't need anything to say pending because everything is
  pending"). This went category → tag → nothing in one afternoon, and the last
  step is the right one: in a year where all 104 entries are proposed, a mark
  on every bar marks nothing. No tag, no dashed outline, no key entry, no
  count in the subtitle. **The FILTER stays** — the Calendar's own Everything /
  Still pending / Approved control still works here, on the same `S.state`, so
  the two views cannot disagree about one event. A question somebody asks is
  not the same as a label on the page. The orange "?" note above is therefore
  spent: it described the middle step.
- **The left side carries each row's colour** — a solid edge, a dot and a light
  wash of the hue, never the hue as a flat background: white on that green is
  2.1:1, the same unreadable row the review caught on the calendar legend a day
  earlier. Rhythms was moved off Mosaic's exact green, because two rows sharing
  a colour defeats the point of colour-coding them.

**"Opens on" is a preference, never a permission.** `profiles.default_section`
is its own column beside `home_campus_id` and for the same reason: `app_access`
is an admin's record of what somebody may reach, so a preference written into
it would let a person grant themselves a section by choosing where they land.
`defaultSection()` checks the choice against `allowedSections()` every time and
falls back to Home, so a section taken away cannot still be opened by having
been chosen. A deep link always wins: only a bare `/` honours it.

**The Roadmap switch lives inside the Calendar card, and an admin has it by
default** (Hannita, 1 Dec: "now that the roadmap is a part of the calendar,
that in the permission section, the roadmap is something we can enable inside
of the calendar... anybody that's admin needs to have it enabled as a
default"). `roadmap` is still its own `SECTIONS` entry — that is what carries
the per-person permission — but `CAL_EXTRA` keeps it out of `PERM_SECTIONS` so
it draws no card of its own, and `calExtras()` renders it inside the Calendar
card together with the two defaults below. It is listed in the `leadership`
preset, which is what gives an admin the view without anybody ticking a box;
every other role still needs the tick.

**"Opens on" and "Opens filtered to" for the Calendar are two more
preferences, in two more columns.** `profiles.calendar_view` and
`profiles.calendar_campus`, for the reason `default_section` and
`home_campus_id` have their own: a preference stored in `app_access` or
`campus_id` would let somebody widen their own access by choosing how their
calendar opens. `calendarView()` checks a stored `roadmap` against
`allowedSections()` every time, so the choice cannot grant the view, and the
Admin → Users picker greys the option out for anybody without it. An admin
sets both on somebody's behalf, and the person may change their own.
`render()` consults `calendarView()` only while `S.viewPicked` is false, so
picking a view by hand wins from then on — the same way the phone's List
default already worked. `tests/roadmap.mjs` asserts the render path asks, not
just that the function answers: everything else called `calendarView()`
directly, so that one line could have been deleted with the suite still green.

**Editing in place, on an Outlook entry, for an admin** (Hannita, 2 Dec: "Can
we have an edit option here? It should be available only for admin users",
then "I want to be able to double click something and edit or click the pencil
next to the title or section"). A pencil beside the title and the DESCRIPTION
heading, and a double-click on either — one `data-cedit`, one `data-cedit2`,
so a single click on a title still just reads. `calendar-events`'s `update`
action changes the subject or the body and NOTHING else: dates are a drag's
business, and the "?" of a proposed date is carried across, so retyping a
title can never approve it. The card is redrawn from what Outlook RETURNED,
never from what was typed; a refusal leaves the editor open with the text
still in it.

**A board item gets a pencil too, through the board's own database — not
through a second copy of its save.** Hannita, 2 Dec: "can you please make sure
that the board cards get the pencil, please, for admins?" The reason there was
no pencil still stands and is the reason it works this way: the board saves by
reading the row, replaying an op and PATCHing behind a version guard, and a
second writer with its own copy of that protocol is what "Closing out writes
through the database" refuses. So `board_edit_field()` sits beside
`board_set_status()` — one statement, atomic by definition — and MERGES into
that item's existing edits, so a status or owner already saved against it
survives. `cardEditPart()` returns the board part with a `board` id and
`cardEditSave()` routes it to that function. Until the function is deployed to
the board's project the card says exactly that, rather than failing silently
when pressed. (This replaces the earlier rule that a board-only card offers
nothing; what it must never do is reimplement the PATCH.)

🐛 **The pencil edits the part it is SHOWING.** On a merged card the title on
screen is the clicked part's, and `cardEditPart()` preferred Outlook's part
whatever was displayed — so the pencil beside the board's title saved to
Outlook: the field on screen did not change and a different source quietly
did. Where the displayed part cannot be written there is no pencil at all.

**Outlook reaches the page without a reload, by PULLING** (Hannita, 2 Dec:
"lets have outlook to road map mapped and synced please immediatly"). The
Roadmap was always one source with the Calendar — both draw the same read of
calendar@mosaic.org — but only in one direction: a change made in OUTLOOK sat
unseen until somebody reloaded. Graph cannot push to an open tab, so coming
back to the tab refetches (it already did), a Calendar somebody is sitting on
refetches every two minutes, and the heading says "Synced 2:41 PM" so a live
page can be told from a stale one. Two minutes, not ten seconds: one refresh
is a paged read of fourteen months and Erwin's alone was eleven seconds at the
server; a hidden tab does not poll at all. Three things `calRefresh()` will
not do, each of which is the way this normally goes wrong — it will not redraw
over somebody mid-change (`calHeld()`: an open editor, a drag whose write is
in flight, a note half typed), it will not move the page (`calRender()` keeps
`.rm-wrap`'s scroll, which a rebuilt grid otherwise resets to 1 January), and
it will not redraw at all when nothing changed (`calSig()`).

🐛 **`calSig()` must carry every field the page draws, and must be SORTED.**
It began as id, date, dateEnd, title, pending, detail and desc — so the most
common Outlook edit there is, a meeting moved from 9am to 10am, was fetched,
compared equal and never drawn: the data right and the screen wrong, for as
long as the tab stayed open. A page that is confidently out of date is worse
than one that is visibly stale, which is the whole reason the refresh exists.
It was also unsorted, and EVENTS is rebuilt and re-sorted by every read, so
two entries on one date could come back in either order and the signature
differed from itself — every refresh redrawing, which is what it exists to
stop. It describes the SET.

🐛 **A drag under the finger holds a refresh off, and a move resolves its
parts again when the writes answer.** `calHeld()` knew about a drag whose
WRITE was in flight (`RM_SAVING`) and not about one still being dragged
(`RMDRAG.on`) — and on a page whose main interaction is dragging bars, a poll
firing mid-gesture replaces every EVENTS object, orphans the drag's own
references, and the move reaches Outlook while the bar is drawn back on the
old date under a toast saying it saved. The guard is the fix; `live(x)` in
`rmDragEnd`, which looks the part up by id when Outlook answers, is the belt
to it.

🐛 **Erwin's follow-up read has to ask whether anything changed too.** It
redrew unconditionally, so for everybody in `portal_calendar_access` — the
group this view was built for — every refresh rebuilt the grid whether
anything had changed or not. It fires even for an abandoned read, because the
token check RESOLVES the promise rather than rejecting it.

🐛 **"Synced 2:41 PM" is a readout of the last READ, so it updates in place.**
It is printed by `render()`, and a refresh that changed nothing deliberately
does not render — so on a quiet Calendar left open it kept the time of the
last CHANGE. Forty-seven minutes of successful polling and the page said it
had last synced forty-seven minutes ago: the label saying the opposite of what
it exists to say. `calStamp()` writes the one text node.

**A long bar keeps its name while any of it is on screen** (Hannita, 2 Dec:
"as I'm scrolling to the left... I want it to be visible as long as that block
is still visible"). Jesus 2027 runs a whole quarter, so its name sat at
3 January and was gone by the second week, leaving hundreds of pixels of green
saying nothing. `.rm-ev>span` is `position:sticky`, offset by the frozen
column's own `--frz` so it parks beside the black category cell rather than
under it. It works only because nothing between the bar and `.rm-wrap` clips:
an `overflow:hidden` anywhere in that chain becomes the scroll container and
the name stops sticking, silently. `inline-block`, not `block` — a block-level
sticky box is as wide as its bar and has nothing to slide within.

**The Calendar's two preferences are the person's own, in Profile** (Hannita,
2 Dec: "in my personal settings, I don't see the option to select a specific
default calendar for myself"). `calendar_view` and `calendar_campus` existed
as columns and as an admin control and nowhere a person could reach — which
the note below already flagged. They sit in Profile beside Home campus and
"Opens on", and neither can grant anything: the view is offered from
`allowedSections()` and checked again by `calendarView()` at boot, and the
campus is a filter over what they may already read.

🐛 **Settings had two controls that changed nothing, one offering a view that
no longer exists.** "Numbers widget shows" and "Default calendar view" were
prototype selects wired to no state, and the second still offered WEEK, taken
out on 30 Nov — so the one place somebody went looking for this preference
showed them a stale answer and then ignored it. A dead control beside live
ones is worse than no control; Settings points at Profile now.

🐛 **A refresh must refetch the period ON SCREEN.** The refetch-on-return at
boot called `loadCalendar()` with no window, which reads the DEFAULT window
and sets `CAL_WINDOW` to it — so somebody who had widened to 2026 and switched
tabs came back to an empty 2026 under a subtitle counting its events, the
exact failure the period picker's own fix exists to prevent. Every refresh
goes through `calRefresh()`, which passes `CAL_WINDOW`.

🐛 **A stale read must be dropped BEFORE every other outcome, and the token
cannot be optional.** `loadErwin`'s abandoned-read check sat below the throws
and was skippable by passing no token, so for a period nobody was on: a
timeout still painted "Erwin's calendar took too long to arrive" over a page
whose Erwin bars were present and correct, and the quiet network retry still
reset `ERWIN_STATE` and `ERWIN_RANGE` to the abandoned period — which the Try
again button, the one caller that passed no token, then replayed. `undefined`
exempting a caller is not a guard; the token is required, and Try again passes
the current `CAL_LOAD`.

🐛 **The period picker reaches further back than the READ does.** The list
offers last year so somebody can compare (Hannita, 1 Dec), and
`loadCalendar()` reads from 120 days ago — so on 2 December, picking 2026 drew
eleven empty months under a subtitle saying 456 things were on it, all of them
off the right-hand edge in December (Hannita, 2 Dec: "i still do not see
2026"). An empty grid under a count is the worst version of this: it reads as
the roadmap being broken rather than as dates nobody has fetched. The default
window is unchanged, because widening it for everybody means every page load
waits on two years of Erwin's calendar — instead `CAL_WINDOW` remembers what
was actually read and `ensureCalWindow()` fetches a period outside it, once,
marked "Updating…" like any other refresh.

**The percentage is a readout, not a button.** Sitting between Fit and + it
was a plain span among buttons, so it took the baseline of a line of text
rather than the height of a control and floated up in the corner (Hannita,
2 Dec: "now the percentage looks off"). It stands beside the segment.

**A name starts INSIDE its bar whenever a few characters can be read, and the
hover carries the rest** (Hannita, 2 Dec: "the Only Spirit text to the right
of the green box, it could have fit inside... the first Sunday one is perfect
because I can see the start of that inside of that box"; and "I would love to
see the initial part of that, and then I can just hover"). This AMENDS the
1 Dec rule that a label may only use empty space — that was about labels
overlapping EACH OTHER, and a name clipped inside its own bar overlaps
nothing.

Why it looked arbitrary, which is what she actually asked: the old rule was
"does the WHOLE name fit? then inside; otherwise beside" — with one exception,
that a bar with no gap beside it kept its name inside and clipped. So whether
a name sat inside or outside depended on whether something happened to sit
next to it in the lane, not on the size of the bar. Two identical bars read
two different ways, which is exactly how it looked. `READ_MIN` asks the
smaller question — is there room to read the start of it — and printing
beside is now only for a chip too small to show even a few characters.

🐛 **The pencil edits the source the card is SHOWING.** A card can merge the
planning board's item with Outlook's copy, and the title and description on
screen are the clicked part's — but `cardEditPart()` preferred the Outlook
part whatever was shown. So on a merged card the pencil beside the board's
title saved to Outlook: the field on screen did not change and a different
source quietly did. It takes the part being displayed, and where that part
cannot be written there is no pencil (Codex, 2 Dec).

🐛 **The holiday badge is not optional.** Moving the name inside the bar left
the badge as the only thing in the beside-label, which is drawn only where
there is a free column after the bar — so a holiday followed immediately by
another entry, or one ending on the last day of the period, lost "US HOLIDAY"
altogether. With no gap it goes back inside the bar, in front of the name.

🐛 **A hover wash hugs the text, not the cell.** A label's grid cell spans
every free column before the next entry in its lane, which is often the rest
of the row, so a background on hover painted a pale strip across the whole
roadmap (Hannita, 2 Dec: "why does the purple go all the way").

🐛 **A widened window's dates are DATES.** `ensureCalWindow()` passes calendar
dates; `D()` made local midnight and `iso()` converted that to UTC, so in any
zone ahead of UTC the request went out a day early and the last day was never
asked for. Only the default window, built from Date objects, goes through
`iso()` now.

🐛 **An answer for an abandoned period must not land.** Changing the period
twice starts a second read while the first is still out, and both replaced
`EVENTS` and `CAL_WINDOW` unconditionally — so the slower, older answer could
arrive last and take the events for the period on screen away with it. Each
read carries a token (`CAL_LOAD`) and only the newest may write; Erwin's
follows the same rule.

🐛 **The zoom floor has to be low enough for what Fit computes.** A year needs
about 3px a day on a normal screen — a zoom of 0.1, under the old 0.12 floor —
so Fit was clamped UP and left a scrollbar on the one period that most needs
fitting.

🐛 **Every question mark, not only a trailing one.** `isPending()` reads ANY
"?" as a proposed date, so renaming an approved event to "FAQ: Who? What"
would have turned it back into a proposal while the edit was explicitly meant
to leave that alone.

**The longest run in a row takes the top lane** (Hannita, 2 Dec: "sort the
items from biggest to smallest from top to bottom... Jesus 2027 should be at
top bc it is the biggest range"). The lanes are packed first-fit, so the order
they are FED in is the order they stack — unsorted, a one-day entry that came
first took the top line while the thing running the whole quarter sat beneath
it. `mine` is sorted by span before packing, ties to whichever starts first so
the order is stable. Packing still fills gaps, so a short entry may share a
lane with a long one; what is guaranteed is which bar owns the top line.

🐛 **Safari sends a trackpad pinch as `gesture*`, not as ctrl+wheel.** The
zoom buttons worked and the fingers did nothing (Hannita, 2 Dec: "it is
working great with the button but not with my trackpad") — the buttons go
through the click handler, the pinch went through a `wheel` listener Safari
never fires for one. It sends `gesturestart` / `gesturechange` / `gestureend`
with a cumulative `scale`. Chrome and Firefox never fire these, so the
ctrl+wheel path is untouched and costs nothing.

🐛 **"Fit the period" has to fit it, and zoom out has to be able to reach
that.** The middle button's tooltip said Fit and it set the zoom to 1 — 100%
is not a fit, and at 100% Q1 2027 is 2,890px wide. The floor was 0.6, where
that quarter is still 1,810px, so on a normal screen you could press − until
it stopped moving and the quarter still ran off the right-hand edge. `Fit` is
its own word on the button now with the percentage beside it as a readout,
`rmFitZoom()` works in WHOLE PIXELS (the column is `Math.round(30*z)`, so a
zoom computed from a ratio rounds 90 days up and lands wider than the
scroller), and the floor is low enough for a year to reach it.

**Admin → Users saves itself** (Hannita, 2 Dec: "can we auto save?"). The same
routine the button runs, on a 600ms debounce after any control in the card
changes. Three things it must not do: say it saved before the database says
so (the note reads "Saving…" and only then "Saved" or the error); overlap two
writes (a save in flight queues ONE more run at the end, so the last state on
screen is the state that lands); or redraw the card from under somebody's
hands — the manual button still re-renders the admin list behind it, an
auto-save does not. The button stays, as a manual flush.

🐛 **A card must merge the way the view behind it merged.** The loose title
rule is the roadmap's alone and must not reach Month or List — but the card
opened FROM the roadmap was rebuilt with the strict rule, so the two bars the
roadmap had just joined came apart the moment one was clicked. "Team Night?"
on the shared calendar and "Mosaic Team Night" on Erwin's drew one bar and
then a card reading "Lives on: Mosaic Calendar", with a button offering to add
it to Erwin's calendar — where it already was, and taking that offer would
have written a THIRD copy of an event we had just spent an afternoon
consolidating (Hannita, 2 Dec: "why is it not showing that it is already in
erwin's calendar?"). `cardMerge()` is the one helper the card, the hover card
and `cardOf()` all ask, so the three cannot answer it differently — and the
Calendar's own card still gets the strict rule, which is the whole point.

🐛 **A trip must carry its parts' pending state.** `isPendingE()` reads
`(e.parts||[e]).some(x=>x.pending)` and a trip card sets `parts:null`, so a
trip of proposed dates read as APPROVED: switching the filter to Still pending
drew no bar, counted 0, and took the trip's nights down with it, because
`rmCards()` had already folded them in. Every entry on the 2027 calendar is
proposed, so that is the whole ERM Travel row disappearing under a subtitle
saying there is nothing there — the failure this file warns about three times.

🐛 **A trip may not gather staff noise.** Everything on Erwin's calendar lands
in ERM Travel, so a birthday or somebody's day off falling inside a trip's
dates was absorbed and listed on the card as itinerary — "South Carolina ·
Canopy Hotel · Duffy's b'day · Sarah PTO". The grouping asks `rmIsStaff()` now.
And 🐛 `RM_STAFF` matched `b'day` and `b-day` but not `b’day` with a CURLY
apostrophe, which is what Outlook's autocorrect writes — `RM_PERSONAL`, two
lines below it, had the right answer all along.

🐛 **A FAILED Erwin read has to be able to speak.** `loadErwin` signals
failure through `ERWIN_STATE`/`ERWIN_ERR` and never through `EVENTS` — it
throws before the filter — so gating its redraw on `calSig()` alone meant a
timeout painted nothing at all: no bars, no message, and no Try again button,
for a read that is un-awaited with a 45-second timeout. An empty grid reading
as a broken page is the failure this file warns about three times. The gate
reads the Erwin state too.

🐛 **`before` is keyed by ID, because the catch pushes the RESOLVED part.**
`live(x)` hands back a different object whenever a read landed while the
writes were out — which is the only case it exists for — so a Map keyed on the
original answered undefined and the partial-failure toast THREW. A drag where
one copy moved and the other did not then said nothing, and the final render
never ran: one event quietly becoming two, which is the thing that branch
exists to prevent.

🐛 **The speakers repaint may only repaint an EVENT card.** `S.cardOpen` is set
by `openList()` as well as by `openCard()` — they share one dialog — and
`openList()` leaves `S.eventId` null, so `pageEvent()` returned "Not found"
and wiped an open Home list out from under whoever had just clicked it, inside
the two and a half seconds the services read takes. `S.eventId` is the test,
not `cardOpen`; `speakersRepaint()` is its own function so a test can call what
actually runs, and `cardBack()` is one helper so the repaint cannot drop the
button `openCard()` prepends.

🐛 **The holiday badge goes to whichever side can hold a READABLE one, and if
neither can, that is a decision said out loud.** Requiring the full 78px
beside and 78+46 inside left a band nobody noticed — MLK Day with two free
columns and a 56px bar satisfied neither, so "US HOLIDAY" was drawn NOWHERE.
`TAG_MIN` is where it still reads as itself, clipped to "US HOLID…". Where it
cannot be read anywhere the hover card and the accessible name still say US
holiday.

**The Admin → Users note may not promise a control that is not there.** It
once said the person "can change either in their own Settings" when
`calendar_view` and `calendar_campus` were written only by that card, so
somebody going to look would not have found them. The pickers are in Profile
now (above), so the note says both: an admin sets them on someone's behalf and
the person can change their own. Whichever is true, the note has to say that
one.

**`calendar_campus` has THREE answers, not two,** which is why it is `text` and
not `uuid`: nothing stored means "nobody has chosen", which has meant their own
campus since 8 Sep; `'all'` is an explicit All campuses; anything else is a
campus id. As a uuid column the first two could not be told apart — All
campuses stored null, the login fallback read null as "no choice" and put their
own campus straight back, so the option could never take effect.

🐛 **Three views do not fit on a phone's one row, and shrinking the segment
hid a button.** The Calendar's controls are one row at 640px and under —
range, Filter, Month | List — and adding Roadmap for every admin pushed List
past the right gutter at 375px and 320px. Two things were wrong underneath.
The earlier 640px block makes `.calhead` a four-column grid with named areas,
while the later one makes `.calctl` a flex row that is NOT one of those areas,
so it was auto-placed into a single cell and already ran past the gutter with
two buttons — invisibly, because nothing fell off the edge. And letting the
segment shrink only clipped its last button, which reads as a rendering fault
rather than as a control that moved. So the phone block restates the grid as
ONE full-width column and the segment keeps its size and WRAPS: with two views
it is still the single row that block was written for. The overflow test could
not see the first half of this because it measured the buttons, not the page's
own width, against a layout viewport that had quietly grown.

## The Overview, the focus, Meeting Rhythms and printing (2 Dec 2026)

Carlos built a 2027 roadmap of his own as a static page (`mosaic.org/2027roadmap`
— note the address redirects to a Netlify subdomain that CHANGES on each
deploy, so the link is the only stable thing about it). Hannita, 2 Dec: "this
is the design that my boss wanted... I'm curious if we can have this version
available as well? And then having the option to download and print this as
well. And I think there's things on here that we don't have in the other one."
Four things came from it, and all four read the SAME cards the Roadmap draws —
none of them is a second source.

- **Overview is a fourth view** (Roadmap · Overview · Month · List): the
  period's months side by side, the categories down the page. No day columns,
  no drag, no zoom — that is the point. The day grid answers "when"; this one
  fits a screen and a sheet of paper. `overviewBody()` calls `rmCards()` and
  `rmRow()` like everything else, and it rides on the Roadmap's own permission
  because it is the same rows read the other way up.
- **The month's FOCUS is a header, not a row.** We had a Focus row on 1 Dec and
  took it out the same afternoon, because nothing on calendar@mosaic.org filled
  it and it sat blank above everything that mattered. Beside the month name it
  works, and it needs no new table: an entry named **"Focus: Culture"** on the
  shared calendar is the whole mechanism (`RM_FOCUS`, `focusFor()`). A focus is
  **dropped from the bars** in `rmCards()` — otherwise it draws a one-day chip
  in Mosaic LA as well as heading its month.
- **Meeting Rhythms is a tenth row** (`RM_MEET`, Carlos's dark grey): the
  Executive Meeting, Campus Leads, Creative Leads, NYC Team Leads and the
  huddle, which were landing in Mosaic LA or being dropped as staff noise. It
  is in `RM_NAMED`, and `RM_MEET` is checked BEFORE the MSC, ERM, Arena and
  campus rules on purpose — "NYC Team Leads" has New York in it and "Executive
  Meeting · ERM · ACM" has Erwin in it, and neither is New York's work or a
  trip. **"Team Night" is deliberately not in it**: that is a gathering, and
  Hannita filed the January one under MSC.
  **A RHYTHM IS ONE ENTRY A MONTH, NOT ONE A WEEK.** The Executive Meeting is
  twelve Outlook entries a quarter and the huddle is thirteen; one bar per
  occurrence buries every other row, which is the Sunday Gathering problem by
  another name. The Overview collapses them per month and prints the cadence
  underneath ("Weekly", "Every other week"), worked out from the median gap.
- **Print / PDF sits beside the views**, not in the Roadmap's own toolbar,
  because the Overview is the view somebody actually prints. It is
  `window.print()` — the browser's own dialog, which is also where "Save as
  PDF" lives, so one button is both things she asked for. The print rules are
  landscape, every control hidden, the scrollers told to be as tall as their
  contents, and **`print-color-adjust:exact` on every coloured thing**: a
  roadmap printed in greyscale says nothing, because the colour IS the
  category. 🐛 That bullet was not true as written — the property was on five
  named elements, and the colour key's swatches and the Overview's section bar
  descend from none of them, so a printout kept its coloured bars and lost the
  legend that decodes them. It is on `body`, which is what "every" means.

### What the self-review of that commit found (3 Dec)

Codex was out of review credits, so the pass was ours — see CLAUDE.md in
mosaic-mcp-connectors for the method. Nine findings, every one reproduced on
the real page, and the pattern in them is worth more than the list: **the
Overview is a second VIEW of the same cards, so every rule written for the
Roadmap had to be asked about it too.** Six of the nine were a gate reading
`S.view==='roadmap'` by name where it meant "a roadmap view".

- 🐛 **A NAMED ROW IS EXEMPT FROM THE LANE TEST — `meetings` HAD TO BE EXEMPT
  FROM THE TITLE TEST TOO.** `RM_STAFF` matches `huddle` and `staff meeting`
  by TITLE, and that half of `rmIsStaff` fires before the `RM_NAMED` lane
  exemption — so the Team Huddle (thirteen entries a quarter) and the Staff
  Meeting, the two rhythms `RM_MEET` was written to rescue, were dropped as
  noise on both views while the section above described them as drawn. The
  exemption is that ONE row, not `RM_NAMED` at large: widening it would
  un-hide "Erwin PTO", which `rmRow` files under `erm`, and that is the staff
  noise a trip may not gather. The test was green through it because it asked
  about "Campus Leads Meeting" — the one `RM_MEET` title that does not also
  match `RM_STAFF`. Right property, wrong input.
- 🐛 **A card opened from the Overview must merge the way the Overview
  merged** — the 2 Dec rule, one view along. `rmViewOn()` is the one question
  `cardMerge()` and `tripBox()` both ask now. Without it the Overview drew one
  chip for "Team Night?" and "Mosaic Team Night" and then a card saying it
  lives on one calendar, with a `+` offering to add it to the other, where it
  already was — a third copy of the thing the merge exists to consolidate.
- 🐛 **A trip opened from the Overview lost everything it swallowed.** Same
  gate, and `tripBox`'s own comment states the rule it was breaking: a detail
  that is neither on the bar nor on the card has been deleted as far as
  anybody reading can tell.
- 🐛 **A run reads its day against the COLUMN it is drawn in.** `cellOf`
  repeats a run in every month it touches and `day()` read the card's own
  start date, so Jesus 2027 printed "03 →" in February and March, and Winter
  Camp (26 Feb – 4 Mar) printed "26 →" in MARCH — a start three weeks after it
  ended. An arrow now points back when the run began earlier and forward when
  it runs past the month's end.
- 🐛 **A filtered Overview says so, and can be undone.** It obeys `S.rmRow`
  and `S.rmHideRows` — clicking a row on the Roadmap sets the first — and drew
  no colour key, no All rows, no chip, and a footer counting only what
  survived. Every control lived in `.rm-bar`, which the Overview does not
  render. `rmKeyHtml()` is the one key both views draw, and the Filter panel's
  Roadmap rows row is open to both. "A row that quietly disappears reads as
  'this is everything'" is this file's own rule and the Overview was breaking
  it on both filters at once.
- 🐛 **A cadence is a fact about the RHYTHM, so it is read over the whole
  period.** Computed inside one month it was wrong in both directions: a
  MONTHLY rhythm has one entry a month, so it printed nothing and three Campus
  Leads read as three unexplained one-offs; and two meetings on the 2nd and
  28th of one February are a 26-day gap, so two meetings in a month were
  labelled "Monthly". **And the collapse now says how many it collapsed** —
  one chip stands for the month, so the count is what stops the label telling
  a story the dates do not support. (`ovCount` was computed and never printed.)
- 🐛 **The sticky month band only sticks if its box scrolls.** `overflow-x:auto`
  makes `overflow-y` compute to `auto`, so `.ov-wrap` IS the scrollport — and
  with no height it never scrolled, so the band scrolled off with the page
  exactly as a static header would. The same clipping-chain trap this file
  records for `.rm-ev>span`. The print rules already override `max-height`.
- 🐛 **The focus DROP and the focus USE must ask the same question.**
  `focusFor()` requires `e.cal`; `rmCards()`'s drop did not, so a planning-board
  item named "Focus: …" was taken off both views and then headed no month.
- `RM_WHAT` had no `meetings` entry, so the one new and least
  self-explanatory row was the only one of the ten with no hover text.

What was deliberately NOT copied from Carlos's page: it is a static file with
every event typed into a JavaScript array, and it stops at April. Ours stays
live against Outlook, which is the thing worth keeping.

**Still open:** his page has LA speakers confirmed through April, written as
shorthand — ERM, Carlos, Andy, David, "DC or Andy", Eric Johnson. ERM and
Carlos are safe to expand; Andy, David and DC are not, and guessing a speaker
onto a Sunday is the kind of wrong nobody re-checks. They go on the planning
board's `speaker` field once somebody says who they are, and then the LA
Speakers row, the Monday digest and the "no speaker yet" flags all follow from
the one change.

## Somebody already decided this — ask before undoing it

Several people work on these apps, through several separate Claude sessions
that cannot see each other's conversations. **Before changing existing wording,
layout, behaviour or configuration — not just before adding something — find
out whether someone chose it on purpose. If they did, say so and ask, rather
than changing it and mentioning it afterwards.**

Say it like this, with the name and the date:

> Paola set this up on 6 Aug (commit `a06b0d2`) — changing it would undo that.
> Do you want me to?

Who you are most likely to be touching:

| Who | Usually owns |
|---|---|
| **Hannita** (hannita@mosaic.org) | the portal, admin and permissions, integrations |
| **Loyda** (loyda@mosaic.org) | design and wording, the Rhythm, Goals |
| **Paola** (paola.mejia@mosaic.org) | comms automations, permissions groundwork |
| **Austin** (austin@mosaic.org) | repos and infrastructure setup |
| **Another Claude session** | commits authored by `Claude` — same rules apply |

How to find out, in about a minute:

- `git log -S"<the exact text you are about to change>" -- <file>` — who last
  touched that string, and when
- `git blame -L <line>,<line> <file>`
- the commit message and PR description
- anything already established earlier in the current conversation

This is best-effort: a decision made verbally or in a channel this session
cannot read will not show up. Say so plainly rather than implying a more
thorough check than actually happened.

- 🐛 **The month name stuck BEHIND the frozen column.** `.rm-mcell>span` was
  `left:0` — the left edge of the SCROLLER, whose first 190px is the frozen
  column painted on top at z-index 7. So scrolling into mid-January slid
  "JANUARY 2027" leftwards until it disappeared under the black corner, which
  is the one place it cannot be read (Hannita, 1 Dec, having asked for this
  twice). The offset is the frozen column's own width, held in `--frz` on
  `.rm-wrap` so the column and the label cannot drift apart. The old test
  measured from the scroller's edge, so a label hidden under the corner
  counted as on screen — "visible" means past the frozen column.
- **A trip is ONE bar, with its nights on the card** (Hannita, 1 Dec:
  "everything is just in one line, like South Carolina... and then in that is
  like all the calendar details"). ERM Travel was a scatter of hotels,
  dinners and flights, none of which is what anybody is looking for.
  `rmTripCards()` gathers them; `tripBox()` lists them on the card, each
  opening its own entry, so the grouping is never one-way.
  **The rule is CONTAINMENT, not adjacency**, and then three more tests,
  each of which was needed: a part must be ONE DAY (another multi-day run is
  its own thing), on the SAME CALENDAR as the anchor, and NOT a card that
  merged across calendars — two calendars carrying one entry means somebody
  put it on both on purpose, which is a shared event and never a night inside
  somebody's trip. Without that last test a long ERM entry swallowed a real
  NYC gathering that merely fell inside it. Clustering by "these dates touch"
  was rejected outright: it would have merged South Carolina into Arizona the
  moment they sat a day apart. **ERM Travel only** — a rule for every row
  would have turned 21 Days of Prayer into an umbrella over every Sunday in
  it. A trip is **not draggable**: it is several separate Outlook events, so a
  drag would move the anchor and strand the rest.
- 🐛 **What a trip gathered is REMEMBERED, not recomputed.** `tripFor()` first
  called `rmCards()` again — which clears `RM_FOLDED` and `RM_TRIPPED` at the
  top of every call. The card is drawn inside `render()`, so opening one
  re-entered `rmCards()` while `roadmapBody()` was still reading those sets.
  A module-level set that a function both clears and reads cannot be
  re-entered; `RM_TRIP_OF` is filled where the bars are built and only read
  from the card.

- **A copy's name does not always start the same way** (Hannita, 1 Dec: "I
  still see tonight in both Irwin Calendar row and the Mosaic LA row...
  consolidate that in the roadmap to only show in the Mosaic LA row"; and
  "it should just be 1 El Salvador trip, because they're all saying the same
  thing"). `rmTitleLink` anchored the shorter name to the FRONT of the longer
  one, so "Team Night" never joined "Mosaic Team Night" — the word they share
  is at the end. It now matches anywhere, with a HIGHER FLOOR off the front:
  3 characters at the start (unchanged, so nothing that merged stops), 8
  inside, because loosening the anchor without that is how "nyc" would reach
  "Mosaic NYC Launch".
  A third case has no shared name at all: "El Salvador — Erwin and Kim" and
  "El Salvador with Compassion" share only an OPENING. Three things together
  make that safe — the same start AND end, BOTH multi-day, and eight
  characters of shared opening ending on a word boundary. The multi-day test
  is the one that matters: without it "Arena Call Business Focus" and "Arena
  Call Ministry Focus" share ten characters on one day and are two different
  calls. The test asserts all three guards, not just the merges.
- **Duplicate entries on ONE calendar are a DATA fix, not a code one.**
  `mergeCards` deliberately leaves same-calendar duplicates alone, so three
  Team Night entries and two El Salvador entries could never be merged by a
  rule. Consolidated on the calendar 1 Dec: the extra Team Night and the
  extra El Salvador row were deleted and their detail folded into the entry
  that stayed, including that the El Salvador trip is with Compassion.
- **A trip's parts may be multi-day, as long as they are SHORTER.** The rule
  first said ONE DAY, which was too blunt: "Studio Church Greensville, SC"
  runs 16–17 Jan inside the South Carolina trip of 15–18, and a two-day
  speaking engagement in the middle of a four-day trip is what a trip is made
  of (Hannita, 1 Dec). What still holds is STRICTLY shorter, so two
  overlapping runs of equal length can never swallow each other.
- 🐛 **`b-day` is a way of writing birthday.** `b'?day` matched "bday" and
  "b'day" and not the hyphen, so "David Arcos' b-day" was not staff noise and
  a staff birthday sat in ERM Travel. A named row is exempt from the lane
  test, so the title is the only thing that can catch it.
- **FIVE personal dates stay, and only five** (Hannita, 1 Dec): Erwin's,
  Kim's, Mariah's and Aaron's birthdays, and the Erwin & Kim anniversary.
  This AMENDS her earlier "Roadmap does not need the birthday" from the same
  day — the rest still go, and Erwin's calendar carries dozens of them
  (Duffy, Chad, Tom Corley, Paulo Lima, Sean Kelly, Sarah Naska, Jamar).
  `RM_PERSONAL` needs BOTH a name and a birthday word, so "Mariah's wedding
  anniversary - 2016" is not caught: she asked for Mariah's BIRTHDAY. They
  land in **Other**, never ERM Travel — "Erwin & Kim's Anniversary" has his
  name in it and would otherwise read as a trip.
- **The period list reaches backwards too** (Hannita, 1 Dec: "in case they
  want to compare something in 2026, they can go back"). It only counted
  forward from the current quarter. The DEFAULT is untouched: `defaultRange()`
  still opens on Q1 2027.

## When something breaks, it is reported in #ai-troubleshooting

Paola, 16 Dec 2026: every Mosaic agent and scheduled job reports its own problems in one place,
**#ai-troubleshooting** (`C0CTAD9SKD0`, private: Paola, Hannita and the Slack apps), so the two of
them can fix it, and nobody else is alerted. This holds for anything in this repo that runs on its
own or answers people (an edge function, a cron job, a Worker, a Slack bot), including one built
from now on. The full rule is in mosaic-mcp-connectors' CLAUDE.md ("Every agent reports a problem
the same way"). In short:

- **Report through Tiff (Troubleshooting).** Its connector is
  `https://iknjgrltglwupxjtegfh.supabase.co/functions/v1/ai-troubleshooting/mcp`, called with
  `AI_TROUBLESHOOTING_TOKEN` as the Bearer token. That token is a secret on the service, never in a
  file or a message.
  - `report_break` when the agent's own work fails, doesn't run, or stops partway: what broke, what
    it found, who it affects. The alert goes up with a fix link; the same problem again that day
    is a line in its thread, not a second alert.
  - `report_cant_do` when somebody asks it for something it can't do: answer the person with what
    that tool returns, word for word.
  - A Supabase edge function in the Mosaic Metrics project may instead write its error to a log
    table Tiff (Troubleshooting) already reads (`ai_troubleshooting_app_errors()`); add a new table
    there in the same pull request, or nothing will ever read it.
  - A new agent that posts as its own Slack app builds its alerts from mosaic-mcp-connectors'
    `packages/agent-alerts`, never a fresh copy of the logic.
- **Name the agent** in what it reports ("Kids Roster: …"). Never a name, phone, email or child's
  detail: the fix link travels in a URL.
- **Only what affected, or might affect, someone.** A quiet run is logged, not posted.
- **Not by DM to a person.** A team's own channel only where its owner chose that; say so.
- Say in the pull request how the agent reports, and add a line to Tiff (Troubleshooting)'s canvas
  (`F0CTMCT27UJ`) change log.
