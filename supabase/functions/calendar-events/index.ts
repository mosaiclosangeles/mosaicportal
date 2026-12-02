import { createClient } from "jsr:@supabase/supabase-js@2";

// The portal's door to Outlook. Reads the shared Mosaic Calendar
// (calendar@mosaic.org) for every signed-in person, Erwin's own calendar for
// the people portal_calendar_rights() says may see it, and — for the people it
// says may edit — approves a pending event or adds one on the shared calendar.
//
// The browser can't talk to Microsoft Graph directly — that needs an app
// credential that must never reach a page — so the portal calls this, and this
// holds the credential. Same Graph app the mosaic-calendar-mcp connector uses.
// Approving and adding need the app's Calendars.ReadWrite permission; with only
// Calendars.Read they come back refused, and the portal says so in words.
//
// Secrets: AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET.
// Optional: CALENDAR_MAILBOX (defaults to calendar@mosaic.org),
//           ERWIN_MAILBOX (defaults to erwin@mosaic.org).
//
// THE MAILBOXES ARE CONSTANTS. No request field names a mailbox, so there is no
// way to point this at somebody else's calendar: the parameter does not exist.
// The app's Graph permission is tenant-wide; this file is the boundary.
//
// The source of record is mosaicportal/supabase/functions/calendar-events.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const MAILBOX = Deno.env.get("CALENDAR_MAILBOX") || "calendar@mosaic.org";
const ERWIN = Deno.env.get("ERWIN_MAILBOX") || "erwin@mosaic.org";
const GRAPH = "https://graph.microsoft.com/v1.0";
const TZ = "Pacific Standard Time";

// Time away from the desk, as this calendar actually writes it: "Cheryl - PTO",
// "Andy PTO", "MSC x Nashville (…)". Anything matching lands in the portal's
// Staff row; everything else is an ordinary calendar entry.
const PTO = /\b(pto|vacation|ooo|out of office|day off|leave|sabbatical|holiday|offices? closed)\b/i;
const TRAVEL = /\b(travel|traveling|travelling|trip|flight|flying|offsite|off-site|conference|retreat|tour)\b/i;
function classify(subject: string): "away" | "cal" {
  const s = subject || "";
  return PTO.test(s) || TRAVEL.test(s) ? "away" : "cal";
}

// PENDING IS A "?" IN THE TITLE. Alisah loads ministries' proposed dates onto
// the calendar as "NYC?", "Team Night? ", "Parents Workshop?" — Hannita, 30 Nov:
// "anything that is in the calendar with a question mark, that is a pending
// event". Approving takes the "?" out; the categories follow along.
const isPending = (s: string) => /\?/.test(s || "");
const approvedTitle = (s: string) => (s || "").replace(/\s*\?+\s*/g, " ").replace(/\s{2,}/g, " ").trim();
const PENDING_CAT = "Pending";
const APPROVED_CAT = "Approved";

let cachedToken: { value: string; exp: number } | null = null;
async function graphToken(): Promise<string> {
  if (cachedToken && cachedToken.exp > Date.now() + 60_000) return cachedToken.value;
  const tenant = Deno.env.get("AZURE_TENANT_ID");
  const clientId = Deno.env.get("AZURE_CLIENT_ID");
  const secret = Deno.env.get("AZURE_CLIENT_SECRET");
  if (!tenant || !clientId || !secret) throw new Error("not-configured");
  const res = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId, client_secret: secret,
      scope: "https://graph.microsoft.com/.default", grant_type: "client_credentials",
    }),
  });
  if (!res.ok) throw new Error(`Microsoft refused the sign-in (${res.status}): ${await res.text()}`);
  const j = await res.json();
  cachedToken = { value: j.access_token, exp: Date.now() + (j.expires_in || 3000) * 1000 };
  return j.access_token;
}
// What the app is allowed to do, read off its own token — so a refusal can say
// WHY ("the app can read the calendar but not change it") rather than guess.
function tokenRoles(tok: string): string[] {
  try {
    const p = tok.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(p + "===".slice((p.length + 3) % 4))).roles || [];
  } catch { return []; }
}
const canWrite = (tok: string) => tokenRoles(tok).some((r) => /^Calendars\.ReadWrite/.test(r));

// On every cold start, write to the function log what Microsoft lets the app
// do: its permission names, and whether each mailbox opens (a status code,
// never an event). "Did the permission land?" is then answered from the logs
// instead of by somebody clicking Approve on the live calendar to find out.
(async () => {
  try {
    const tok = await graphToken();
    const probe = async (mb: string) => (await fetch(
      `${GRAPH}/users/${encodeURIComponent(mb)}/calendar?$select=id`,
      { headers: { Authorization: `Bearer ${tok}` } })).status;
    console.log("graph-check", JSON.stringify({
      roles: tokenRoles(tok), shared: await probe(MAILBOX), erwin: await probe(ERWIN) }));
  } catch (e) { console.log("graph-check failed", String((e as Error)?.message || e).slice(0, 200)); }
})();

// ONE PAGE IS NOT THE WINDOW. calendarView returns a page and an
// @odata.nextLink. This function used to read the first page only ($top=250)
// over a ~14-month window, so everything after the 250th event — most of 2027 —
// silently never reached the portal. Follow the pages, with a cap so a runaway
// calendar cannot hang the page, and say when the cap was hit.
async function readView(tok: string, mailbox: string, start: string, end: string) {
  const params = new URLSearchParams({
    startDateTime: `${start}T00:00:00`, endDateTime: `${end}T23:59:59`,
    $select: "subject,start,end,isAllDay,location,isCancelled,webLink,categories,bodyPreview,sensitivity,showAs,type,seriesMasterId,iCalUId,isOrganizer",
    $orderby: "start/dateTime", $top: "250",
  });
  let url: string | null = `${GRAPH}/users/${encodeURIComponent(mailbox)}/calendarView?${params}`;
  const out: any[] = [];
  let pages = 0;
  while (url && pages < 20) {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${tok}`, Prefer: `outlook.timezone="${TZ}"` } });
    if (!res.ok) return { ok: false, status: res.status, error: await res.text(), events: out, complete: false };
    const j = await res.json();
    out.push(...(j.value || []));
    url = j["@odata.nextLink"] || null;
    pages++;
  }
  return { ok: true, events: out, complete: !url };
}

function shape(e: any, cal: "mosaic" | "erwin") {
  const priv = cal === "erwin" && (e.sensitivity === "private" || e.sensitivity === "confidential");
  const subject = priv ? "Private" : (e.subject || "(no title)");
  const s = String(e.start?.dateTime || ""), en = String(e.end?.dateTime || "");
  // An all-day event ends at midnight of the NEXT day in Graph; the portal's
  // calendar is inclusive, so step the end back a day.
  let endDate = en.slice(0, 10);
  if (e.isAllDay && endDate) {
    const d = new Date(endDate + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - 1);
    endDate = d.toISOString().slice(0, 10);
    if (endDate < s.slice(0, 10)) endDate = s.slice(0, 10);
  }
  return {
    id: (cal === "erwin" ? "erwin:" : "cal:") + (e.id || crypto.randomUUID()),
    graphId: e.id,   // Erwin's too: approving can rename his copy (rights checked server-side)
    // Outlook's own id for "the same event": an invitation from the shared
    // calendar carries the same iCalUId on Erwin's, which is how the portal
    // draws it once instead of twice (Hannita, 30 Nov: "Team Night — why is
    // it 2 times?"). Occurrences of a series share it, so the date goes with it.
    uid: priv ? null : (e.iCalUId || null),
    organizer: !!e.isOrganizer,
    cal,
    title: subject,
    date: s.slice(0, 10),
    end: endDate,
    allDay: !!e.isAllDay,
    startTime: e.isAllDay ? null : s.slice(11, 16),
    endTime: e.isAllDay ? null : en.slice(11, 16),
    where: priv ? null : (e.location?.displayName || null),
    notes: priv ? null : (e.bodyPreview || null),
    categories: priv ? [] : (e.categories || []),
    pending: !priv && isPending(e.subject || ""),
    // EVERY recurrence shape, not just a plain occurrence. A MODIFIED
    // occurrence comes back as "exception" and a series itself as
    // "seriesMaster"; both are refused by `move` below, so reporting them as
    // not-repeating let the roadmap offer a drag that could only ever fail —
    // an optimistic move followed by a rollback. Codex, 1 Dec.
    recurring: e.type === "occurrence" || e.type === "exception" || e.type === "seriesMaster",
    private: priv,
    kind: classify(subject),
    link: priv ? null : (e.webLink || null),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;

    // Staff-only: this is Mosaic's internal calendar, not public information.
    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader) return json(401, { error: "Not authenticated" });
    const caller = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
    const { data: { user }, error: uerr } = await caller.auth.getUser();
    if (uerr || !user) return json(401, { error: "Not authenticated" });

    // The same answer the portal uses to decide what to show — asked here with
    // the caller's own session, so the page hiding a button is never the lock.
    const { data: rightsRaw } = await caller.rpc("portal_calendar_rights");
    const rights = { see_erwin: !!rightsRaw?.see_erwin, can_edit: !!rightsRaw?.can_edit };

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "list");

    let token: string;
    try {
      token = await graphToken();
    } catch (e) {
      if ((e as Error).message === "not-configured") return json(200, { ok: true, configured: false, events: [], rights });
      throw e;
    }

    if (action === "list") {
      const start = String(body.start || "").slice(0, 10);
      const end = String(body.end || "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
        return json(400, { error: "start and end must be YYYY-MM-DD" });
      }
      const wantErwin = rights.see_erwin && Array.isArray(body.include) && body.include.includes("erwin");
      // only:"erwin" is the portal's second request: the shared calendar has
      // already arrived on its own, so it is not read twice.
      const onlyErwin = wantErwin && body.only === "erwin";
      const [shared, erwin] = await Promise.all([
        onlyErwin ? Promise.resolve({ ok: true, events: [] as any[], complete: true, status: 200, error: "" }) : readView(token, MAILBOX, start, end),
        wantErwin ? readView(token, ERWIN, start, end) : Promise.resolve(null),
      ]);
      if (!shared.ok) return json(502, { error: `Calendar read failed (${shared.status}): ${shared.error}` });
      const events = shared.events.filter((e: any) => !e.isCancelled).map((e: any) => shape(e, "mosaic"));
      let erwinStatus: unknown = null;
      if (erwin) {
        if (erwin.ok) {
          events.push(...erwin.events.filter((e: any) => !e.isCancelled).map((e: any) => shape(e, "erwin")));
          erwinStatus = { ok: true, complete: erwin.complete, count: erwin.events.length };
        } else {
          // 404 here is almost always the Exchange application access policy:
          // the mailbox exists, the app just is not allowed into it yet.
          erwinStatus = { ok: false, status: erwin.status,
            reason: erwin.status === 404 || erwin.status === 403
              ? "Microsoft would not let the app read Erwin's calendar — his mailbox needs adding to the app's access policy in Exchange."
              : `Microsoft answered ${erwin.status}.` };
          console.log("erwin read refused", erwin.status, String(erwin.error).slice(0, 300));
        }
      }
      // Counts only — never a title — so "why can't I see it?" is answerable
      // from the log: was Erwin's calendar asked for, allowed, and non-empty.
      console.log("list", JSON.stringify({
        see_erwin: rights.see_erwin, asked_erwin: Array.isArray(body.include) && body.include.includes("erwin"),
        shared: shared.events.length,
        erwin: erwin ? (erwin.ok ? erwin.events.length : "refused " + erwin.status) : "not read",
        erwin_private: erwin && erwin.ok ? erwin.events.filter((e: any) => e.sensitivity === "private" || e.sensitivity === "confidential").length : 0,
        window: start + ".." + end }));
      return json(200, {
        ok: true, configured: true, complete: shared.complete,
        count: events.length, events: events.filter((e: any) => e.date),
        rights, erwin: erwinStatus, can_write: canWrite(token),
      });
    }

    // Everything below changes Outlook, so it is for the people who may edit.
    if (!rights.can_edit) return json(403, { error: "You can view the calendar but not change it. Ask Hannita to add you." });
    if (!canWrite(token)) {
      return json(403, { error: "The portal's Microsoft app can read the Mosaic Calendar but not change it yet. An Azure admin needs to grant it Calendars.ReadWrite (application) and consent.", roles: tokenRoles(token) });
    }
    const H = { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Prefer: `outlook.timezone="${TZ}"` };

    const evAt = (mb: string, id: string) => `${GRAPH}/users/${encodeURIComponent(mb)}/events/${encodeURIComponent(id)}`;

    // Approve one copy: take the "?" out, swap Pending for Approved, read back.
    async function approveOne(mb: string, id: string) {
      const cur = await fetch(evAt(mb, id) + "?$select=subject,categories,isOrganizer", { headers: H });
      if (!cur.ok) return { ok: false, error: `Couldn't read that event (${cur.status}): ${(await cur.text()).slice(0, 200)}` };
      const ev = await cur.json();
      if (!isPending(ev.subject)) return { ok: true, already: true, subject: ev.subject, categories: ev.categories || [] };
      const cats = (ev.categories || []).filter((c: string) => c !== PENDING_CAT);
      if (!cats.includes(APPROVED_CAT)) cats.push(APPROVED_CAT);
      const patch = await fetch(evAt(mb, id), { method: "PATCH", headers: H,
        body: JSON.stringify({ subject: approvedTitle(ev.subject), categories: cats }) });
      if (!patch.ok) return { ok: false, error: `Outlook refused the change (${patch.status}): ${(await patch.text()).slice(0, 200)}` };
      const after = await (await fetch(evAt(mb, id) + "?$select=subject,categories", { headers: H })).json();
      const ok = !isPending(after.subject) && (after.categories || []).includes(APPROVED_CAT);
      return { ok, subject: after.subject, categories: after.categories || [],
        error: ok ? undefined : "Outlook accepted the change but reads back unchanged." };
    }

    // APPROVE BOTH COPIES (Hannita, 30 Nov: "if I approve it, it would adjust
    // it on both of them"). id is the shared calendar's copy, erwinId Erwin's;
    // either may be missing — a date only on his calendar is approved there.
    // The shared copy decides success; Erwin's is reported beside it, because
    // an invitation he did not organise may refuse a rename and update itself
    // when Outlook sends the change instead.
    if (action === "approve") {
      const id = String(body.id || ""), erwinId = String(body.erwinId || "");
      if (!id && !erwinId) return json(400, { error: "id is required" });
      if (erwinId && !rights.see_erwin) return json(403, { error: "You can't change Erwin's calendar." });
      const shared = id ? await approveOne(MAILBOX, id) : null;
      if (shared && !shared.ok) return json(502, shared);
      if (shared && shared.already && !erwinId) return json(409, { error: "That event is no longer pending — somebody may have approved it already.", subject: shared.subject });
      const erwin = erwinId ? await approveOne(ERWIN, erwinId) : null;
      console.log("approved", JSON.stringify({ shared: shared ? shared.ok : null, erwin: erwin ? erwin.ok : null }));
      const lead = shared || erwin!;
      if (!shared && erwin && !erwin.ok) return json(502, erwin);
      return json(200, { ok: true, subject: lead.subject, categories: lead.categories,
        erwin: erwin ? { ok: erwin.ok, subject: erwin.subject, error: erwin.error } : null });
    }

    // ADD AN EVENT TO ANOTHER CALENDAR (Hannita, 30 Nov: "add to Irwin's
    // calendar"; Paola, 1 Dec: say where it lives, with a + to add another).
    // Either way between the shared calendar and Erwin's. A copy, not an
    // invitation: nothing is emailed to anyone. transactionId makes a second
    // press the same event rather than a second copy. Erwin's private entries
    // are never copied out of his calendar.
    // copy_to_erwin is the first version's name, kept for the live page.
    if (action === "copy" || action === "copy_to_erwin") {
      if (!rights.see_erwin) return json(403, { error: "You can't change Erwin's calendar." });
      const from = action === "copy_to_erwin" ? "mosaic" : String(body.from || "");
      const to = action === "copy_to_erwin" ? "erwin" : String(body.to || "");
      const box = (c: string) => (c === "erwin" ? ERWIN : c === "mosaic" ? MAILBOX : null);
      const fromBox = box(from), toBox = box(to);
      if (!fromBox || !toBox || fromBox === toBox) return json(400, { error: "Pick another calendar to add it to." });
      const id = String(body.id || "");
      if (!id) return json(400, { error: "id is required" });
      const src = await fetch(evAt(fromBox, id) + "?$select=subject,start,end,isAllDay,location,body,categories,iCalUId,showAs,sensitivity", { headers: H });
      if (!src.ok) return json(502, { error: `Couldn't read that event (${src.status}): ${(await src.text()).slice(0, 200)}` });
      const ev = await src.json();
      if (from === "erwin" && (ev.sensitivity === "private" || ev.sensitivity === "confidential"))
        return json(403, { error: "That entry is private on Erwin's calendar, so it isn't copied anywhere." });
      const tx = "portal-" + to + "-" + Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",
        new TextEncoder().encode(String(ev.iCalUId || id) + "|" + String(ev.start?.dateTime || ""))))).slice(0, 12)
        .map((b) => b.toString(16).padStart(2, "0")).join("");
      const payload: any = { subject: ev.subject, start: ev.start, end: ev.end, isAllDay: !!ev.isAllDay,
        showAs: ev.showAs || "busy", transactionId: tx,
        categories: Array.from(new Set([...(ev.categories || []), from === "mosaic" ? "Mosaic Calendar" : "From Erwin's calendar"])) };
      if (ev.location?.displayName) payload.location = { displayName: ev.location.displayName };
      if (ev.body?.content) payload.body = { contentType: ev.body.contentType || "html", content: ev.body.content };
      const res = await fetch(`${GRAPH}/users/${encodeURIComponent(toBox)}/events`, {
        method: "POST", headers: H, body: JSON.stringify(payload) });
      if (!res.ok) return json(502, { error: `Outlook refused it (${res.status}): ${(await res.text()).slice(0, 200)}` });
      const made = await res.json();
      console.log("copied", JSON.stringify({ from, to, pending: isPending(made.subject) }));
      return json(200, { ok: true, event: shape(made, to as "mosaic" | "erwin") });
    }

    if (action === "create") {
      const title = String(body.title || "").trim().slice(0, 200);
      const date = String(body.date || "").slice(0, 10);
      const endDate = String(body.end || body.date || "").slice(0, 10);
      if (!title) return json(400, { error: "A title is required." });
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < date) {
        return json(400, { error: "Dates must be YYYY-MM-DD, and the end can't be before the start." });
      }
      const pending = !!body.pending;
      const st = String(body.startTime || ""), et = String(body.endTime || "");
      const allDay = !/^\d{2}:\d{2}$/.test(st);
      let start, end;
      if (allDay) {
        const d = new Date(endDate + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1);
        start = { dateTime: `${date}T00:00:00`, timeZone: TZ };
        end = { dateTime: `${d.toISOString().slice(0, 10)}T00:00:00`, timeZone: TZ };
      } else {
        const e2 = /^\d{2}:\d{2}$/.test(et) ? et : st;
        start = { dateTime: `${date}T${st}:00`, timeZone: TZ };
        end = { dateTime: `${endDate}T${e2}:00`, timeZone: TZ };
        if (end.dateTime <= start.dateTime) return json(400, { error: "The end time has to be after the start." });
      }
      const subject = pending ? (isPending(title) ? title : title + "?") : approvedTitle(title);
      const payload: any = {
        subject, start, end, isAllDay: allDay, showAs: allDay ? "free" : "busy",
        categories: [pending ? PENDING_CAT : APPROVED_CAT],
      };
      const loc = String(body.location || "").trim().slice(0, 200);
      if (loc) payload.location = { displayName: loc };
      const notes = String(body.notes || "").trim().slice(0, 4000);
      if (notes) payload.body = { contentType: "text", content: notes };
      const res = await fetch(`${GRAPH}/users/${encodeURIComponent(MAILBOX)}/events`, {
        method: "POST", headers: H, body: JSON.stringify(payload) });
      if (!res.ok) return json(502, { error: `Outlook refused the new event (${res.status}): ${await res.text()}` });
      const made = await res.json();
      console.log("created", user.email, JSON.stringify(made.subject));
      return json(200, { ok: true, event: shape(made, "mosaic") });
    }

    // MOVE OR RESIZE AN ENTRY BY DRAGGING IT (Hannita, 1 Dec: "i want to be
    // able to click and drag"). Dates only — the title, the "?", the
    // categories, the room and the notes are all left exactly as they are, so
    // dragging a proposed date keeps it proposed and dragging an approved one
    // does not quietly re-approve anything.
    //
    // A TIMED EVENT KEEPS ITS TIME. The whole entry shifts by whole days, so a
    // 2pm rehearsal dragged forward a week is still at 2pm. Reading the new
    // date and writing midnight would silently throw the time away, and nobody
    // would see it until they turned up.
    if (action === "move") {
      const id = String(body.id || "");
      const cal = String(body.cal || "mosaic");
      const date = String(body.date || "").slice(0, 10);
      const endDate = String(body.end || body.date || "").slice(0, 10);
      if (!id) return json(400, { error: "id is required" });
      if (cal !== "mosaic" && cal !== "erwin") return json(400, { error: "Unknown calendar" });
      if (cal === "erwin" && !rights.see_erwin) return json(403, { error: "You can't change Erwin's calendar." });
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < date) {
        return json(400, { error: "Dates must be YYYY-MM-DD, and the end can't be before the start." });
      }
      const box = cal === "erwin" ? ERWIN : MAILBOX;
      const src = await fetch(evAt(box, id) + "?$select=subject,start,end,isAllDay,type,sensitivity", { headers: H });
      if (!src.ok) return json(502, { error: `Couldn't read that event (${src.status}): ${(await src.text()).slice(0, 200)}` });
      const ev = await src.json();
      if (cal === "erwin" && (ev.sensitivity === "private" || ev.sensitivity === "confidential"))
        return json(403, { error: "That entry is private on Erwin's calendar, so it isn't moved from here." });
      // A repeating event is a series, not a date. Dragging the master would
      // move every occurrence of it and dragging one occurrence would split
      // the series — neither is what somebody dragging a bar means, and
      // neither is undoable. Say so instead of guessing which they wanted.
      if (ev.type === "occurrence" || ev.type === "seriesMaster" || ev.type === "exception")
        return json(409, { error: "That one repeats, so it has to be moved in Outlook — dragging it here would move every date in the series." });
      const allDay = !!ev.isAllDay;
      let start, end;
      if (allDay) {
        // Outlook's all-day end is the midnight AFTER the last day.
        const d = new Date(endDate + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1);
        start = { dateTime: `${date}T00:00:00`, timeZone: TZ };
        end = { dateTime: `${d.toISOString().slice(0, 10)}T00:00:00`, timeZone: TZ };
      } else {
        const st = String(ev.start?.dateTime || "").slice(11, 19) || "00:00:00";
        const et = String(ev.end?.dateTime || "").slice(11, 19) || st;
        start = { dateTime: `${date}T${st}`, timeZone: TZ };
        end = { dateTime: `${endDate}T${et}`, timeZone: TZ };
        if (end.dateTime <= start.dateTime) return json(400, { error: "The end would land before the start." });
      }
      const res = await fetch(evAt(box, id), { method: "PATCH", headers: H,
        body: JSON.stringify({ start, end, isAllDay: allDay }) });
      if (!res.ok) return json(502, { error: `Outlook refused the move (${res.status}): ${(await res.text()).slice(0, 200)}` });
      // Read back what Outlook actually stored rather than echoing what was
      // asked for, so the page redraws the real dates and never shows a move
      // that half landed.
      const after = await res.json();
      console.log("moved", user.email, JSON.stringify({ cal, from: ev.start?.dateTime, to: after.start?.dateTime }));
      return json(200, { ok: true, event: shape(after, cal as "mosaic" | "erwin") });
    }

    // EDIT THE TITLE OR THE DESCRIPTION (Hannita, 2 Dec: "I want to be able to
    // double click something and edit or click the pencil next to the title or
    // section and edit that description or title").
    //
    // DATES ARE NOT TOUCHED HERE, and nor is anything else: a drag moves an
    // event, this renames it. Keeping them apart means an edit cannot quietly
    // shift a date and a drag cannot quietly rename.
    //
    // THE "?" IS THE RECORD OF A PROPOSED DATE, so an edit must carry it
    // across. Somebody retyping a title is not approving it — if the event was
    // pending it stays pending, whatever they typed, and the only thing that
    // takes the "?" off is Approve.
    if (action === "update") {
      const id = String(body.id || "");
      const cal = String(body.cal || "mosaic");
      if (!id) return json(400, { error: "id is required" });
      if (cal !== "mosaic" && cal !== "erwin") return json(400, { error: "Unknown calendar" });
      if (cal === "erwin" && !rights.see_erwin) return json(403, { error: "You can't change Erwin's calendar." });
      const hasTitle = typeof body.title === "string";
      const hasBody = typeof body.notes === "string";
      if (!hasTitle && !hasBody) return json(400, { error: "Nothing to change." });
      const box = cal === "erwin" ? ERWIN : MAILBOX;
      const src = await fetch(evAt(box, id) + "?$select=subject,sensitivity,type", { headers: H });
      if (!src.ok) return json(502, { error: `Couldn't read that event (${src.status}): ${(await src.text()).slice(0, 200)}` });
      const ev = await src.json();
      if (cal === "erwin" && (ev.sensitivity === "private" || ev.sensitivity === "confidential"))
        return json(403, { error: "That entry is private on Erwin's calendar, so it isn't edited from here." });
      const patch: Record<string, unknown> = {};
      if (hasTitle) {
        let t = String(body.title).trim().replace(/\s+/g, " ").slice(0, 255);
        if (!t) return json(400, { error: "A title can't be empty." });
        // carry the proposed mark across, and never add one that was not there
        const wasPending = /\?/.test(String(ev.subject || ""));
        const typedPending = /\?/.test(t);
        if (wasPending && !typedPending) t += "?";
        // 🐛 EVERY question mark, not only a trailing one. isPending() reads
        // ANY "?" in a title as a proposed date, so renaming an approved
        // event to "FAQ: Who? What" would have turned it back into a proposal
        // while the edit was explicitly meant to leave that alone. Codex,
        // 2 Dec. The "?" is this calendar's mark for "not settled", so a
        // title that is not proposed cannot carry one anywhere in it.
        if (!wasPending && typedPending) t = t.replace(/\?/g, "").replace(/\s{2,}/g, " ").trim() || String(ev.subject || "");
        patch.subject = t;
      }
      if (hasBody) patch.body = { contentType: "text", content: String(body.notes).slice(0, 10000) };
      const res = await fetch(evAt(box, id), { method: "PATCH", headers: H, body: JSON.stringify(patch) });
      if (!res.ok) return json(502, { error: `Outlook refused the edit (${res.status}): ${(await res.text()).slice(0, 200)}` });
      // Read back what Outlook actually stored, never echo what was asked for.
      const after = await res.json();
      console.log("edited", user.email, JSON.stringify({ cal, fields: Object.keys(patch) }));
      return json(200, { ok: true, event: shape(after, cal as "mosaic" | "erwin") });
    }

    return json(400, { error: "Unknown action" });
  } catch (e) {
    return json(500, { error: String((e as Error)?.message || e) });
  }
});
