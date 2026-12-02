# Driving the portal in a browser

The portal has no build step and no unit tests; what it needs is something
that clicks the rail and looks at what renders. Three files do that:

| File | Is |
|---|---|
| `portal-stub.js` | stands in for the Supabase client — auth, the tables the portal reads, `functions.invoke`, storage — and answers the planning-board REST calls with `[]` |
| `spa.py` | serves the app for **any** path on :8100, the way Cloudflare Pages does, so `/facilities` and `/calendar` boot the way they do in production rather than 404ing |
| `drive-portal.mjs` | Playwright: clicks the rail, reads the iframe src, checks the sub-menu, and reads `EVENTS` for the facility bookings |
| `roadmap.mjs` | the Executive Roadmap: who may see it, which row each entry lands in, staff business hidden and counted, a month that fits, and the "opens on" preference |

```sh
python3 - <<'PY'
import re
s = open('../index.html').read()
open('portal.html','w').write(
    re.sub(r'<script src="https://cdn[^"]*supabase[^"]*"></script>',
           '<script src="portal-stub.js"></script>', s))
PY
python3 spa.py &          # :8100
node drive-portal.mjs
```

`handshake.mjs` is the cross-repo one: it serves the portal on :8100 and the
facilities harness on :8099 — two real origins — makes the frame's cookie
unreadable, and asserts the sign-in still arrives by `postMessage`, that no
password box ever appears, and that a lookalike domain, a plain-`http` origin
and an unrelated origin are all refused. It needs the facilities harness
built first:

```sh
cd ../../mosaicfacilities/tests && python3 -c "
import re
s=open('../index.html').read()
open('harness-frame.html','w').write(
  s.replace('<script src=\"https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2\"></script>',
            '<script src=\"stub.js\"></script><script src=\"nocookie.js\"></script>'))
" && python3 -m http.server 8099 --bind 127.0.0.1 &
node handshake.mjs
```

It exists because Facilities shipped twice in a row without being clicked
once: first the whole portal built to a preview URL nobody looked at, then the
rail button rendered the Settings page. Both would have been caught by the
first two assertions in here.

## The staff directory's SQL

`drive-portal.mjs` covers the directory's screens (Admin → Users, a person's
drawer, Profile → "You in the directory") against the stub's made-up people.
The database side — what a non-admin may change, the one-person-one-row rule,
`who_is()` — is checked by `../supabase/tests/staff_directory_test.sql`, run
against a throwaway local Postgres; `staff_directory_stubs.sql` says how.
`staff_directory_seed_test.sql` and `staff_directory_golive_test.sql` cover
the seed and the go-live step the same way, and `../scripts/test_loaders.py`
the two loader scripts.
