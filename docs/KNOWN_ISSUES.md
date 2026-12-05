# Known issues

The project's backlog: bugs, rough edges and agreed features, logged here instead of fixed mid-task so the work in
progress doesn't stall. Each entry says where it came from, whether it's fixed (✅ with the commit), and enough detail
to act on it without re-deriving the investigation. The current round of decided fixes is planned in
`~/.claude/plans/delightful-crunching-candy.md`. Still open: #12–15 (deferred by the user), #35 PWA, #36 splash.

## Open — needs a fix

Found by the 2026-09-25 pre-deploy sweep (184 screenshots, a fresh-account walk at lg/sm, scripted flows: roadmap
activation, add word, review + grade, timer, exercise submit, G-chords, theme persistence). Fix one per commit.

1. ✅ **Fixed** — **Review with nothing due shows Session Done** (medium). Now a "Nothing due." state with the next due date. `/review` with an empty queue jumps straight to "Stack
   cleared. 0 cards in 0:01 · 0% first try" with a 0-card stats row. Should be a "nothing due" state (next due
   date, browse words / take a self-test). Repro: fresh account → `/review`.
2. ✅ **Fixed** — **Today hero before the roadmap is started** (medium). A fresh account's hero says "0 stops left on today's route.
   Keep rolling." while the route tile says to start the roadmap. The hero should say the same (and point at it).
3. ✅ **Fixed** — **Stale "Jump to" destinations** (low). Jump to is the six tabs (Stats is now G S); the station jump opens that station. `QUICK_LINKS` (`lib/navDestinations.ts`) still lists Syllabus (G S),
   Sources (G O) and Self-tests (G E); all three routes now just redirect to `/plan`. Remove them (or point them at
   the Plan modals) in the ⌘K palette and the G-chord set.
4. ✅ **Fixed** — **"Plural —" on non-nouns** (low). Words detail tile shows a Plural box with "—" for function words, adverbs,
   phrases (e.g. "am Main"). Show plural for nouns, the Perfekt for verbs, otherwise omit the box.
5. ✅ **Fixed** — **Empty word list copy** (low). With 0 words the list says "No words in this filter yet." on the All filter; it
   should be a first-word prompt.
6. ✅ **Fixed** — **Jobs md card names truncate hard** (low). Narrow cards stack the name under the logo (container query). At 834px the four columns cut company names to ~6 characters
   ("Nordwi…", "Muster …"). Let names wrap to two lines at md.
7. ✅ **Fixed** — **Stats projection wraps at sm** (low). "A1 exam readiness · no tests yet" breaks over three lines in the
   narrow sm tile; shorten or stack the label and value.
8. ✅ **Fixed** — **Mid-string POS tags in meanings** (low). Display sites drop inner tags that repeat the word's own class; other-class tags stay. Gender-drill glosses show "…Gymnasium; (Noun) first of exchange":
   `stripLeadingPosTag` only strips a leading tag, so multi-sense meanings keep inner "(Noun)" tags.

### Deferred at Bento ship (2026-09-25) — after deployment

Knowingly shipped without these; pick them up after the Bento deploy.

9. ✅ **Fixed** (`957d2eb`: Sticker-style 404 page inside the app frame and a crash screen (Reload / Back to Today / details; "A new version is out" for a stale chunk after a deploy).) — **404 + crash screen** — unknown routes and render errors still show the plain fallback. Needs a Sticker-style
   not-found page and an error boundary screen.
10. ✅ **Fixed** (`8866c17`: Pages show their shape while loading (placeholder tiles in the page's grid; placeholder rows in Words, Jobs, Notes) and no longer claim "No words yet" / "0 open" mid-load; the sweep waits for content.) — **Loading states** — pages render nothing while their queries load (Plan is blank for ~1–3 s). Also make
    `client/scripts/shots.mjs` wait for content rather than network idle.
11. ✅ **Fixed** (`636397a`: Sticker-style recorder: round mic button, live clock with a pulsing dot, auto-stop at 5 min, "Saved · 0:23" sticker, playback, Record again.) — **Audio recorder** (`components/AudioRecorder.tsx`) — still the Nocturne-era layout (only its tokens were swapped to
    Bento ones); needs a proper design.
12. **Application checklist** — omitted from the Jobs detail modal (plan: deferred, no correct implementation yet).
13. **Valency tab** — hidden in the word details modal; no data source.
14. **Settings: exam name/location and Goethe session dates** — no data source, so the sub-line shows the active level
    and hours left, and the "Next sessions" chips are left out.
15. **Settings: Obsidian "Plan log" / "Applications" writes** — only Words (two-way) and Notes (one-way to /Notizen)
    are written; the other two chips are left out until there's a writer for them.
16. ✅ **Fixed** (`81435dc`: System / Light / Dark in the profile menu (avatar); System clears the stored override.) — **Settings: "follow system" theme** — the old Appearance tile is gone (the design has none), so once the nav
    toggle is used there's no way back to following the OS.

### Found on the live site after the Bento ship (2026-09-25)

Spotted while capturing the README screenshots from production. The user is testing on multiple screens; their
findings join this list, then all post-deploy bugs are fixed together.

17. ✅ **Fixed** (`feb2017`: `overflow-x: clip` on html/body) — **sm bottom tab bar isn't sticky** (high). On a 390×844 phone the `SmBottomNav`
    (`components/chrome/Chrome.tsx`, `sticky bottom-[…]`) sits at the end of the page (top ≈ 2344px on Today, document
    2422px tall) instead of pinned to the bottom of the viewport, so switching tabs on a phone means scrolling all the
    way down. Likely an ancestor in `Layout.tsx` breaks the sticky containing block (overflow/height); check every
    page, not only Today.
18. ✅ **Fixed** (`792f442`: seed words carry POS-tagged meanings + grammar) — **Demo words have no word class** (medium, demo only). `server/scripts/seed-demo.ts` gives words a plain
    `meaning` and no `grammar`, so `deriveWortart()` (`services/vocab/classify.ts`) falls back: every row shows a
    generic "word" tag, "arbeiten" is labelled Funktionswort, the Nouns/Verbs filters are empty and der·die·das says
    "no nouns yet". Real, enriched words are unaffected. After the fix: re-seed prod's demo and re-capture
    `docs/screenshots/words-*.png`.
19. ✅ **Fixed** (`8e88c60`) — **Stats "Mastery by skill" clips its last row** (low). At lg (1440×900) the Speaking row is cut off at the tile's
    bottom edge.
20. ✅ **Fixed** (`792f442`) — **Demo note titled "Untitled"** (low, demo only). One Everyday seed note ("Termin vereinbaren, not machen…") has
    no title.
21. ✅ **Fixed** (`792f442`: seeded as 10:30 Europe/Berlin; see #32 for what an IST viewer sees) — **Demo interview shows 16:00 instead of 10:30** (low, demo only). The seed ran on the UTC server, so the
    interview time was built in UTC rather than the intended local time.

Covered by the planned items, not separate fixes: pages render nothing while their queries load (Plan is blank for
~1–3 s) → loading states; `client/scripts/shots.mjs` waits only for network idle, so it can capture a page before it
renders → make it wait for content as part of the loading-states item.

### Found by the user on mobile (2026-09-26)

Added by the user from phone testing; fixed in the same post-deploy pass (plan
`~/.claude/plans/structured-splashing-harbor.md`, branch `bugfix/post-bento`).

22. ✅ **Fixed** (`feb2017`) — **App opens on Words, not Today.** A home-screen shortcut saved `/words` as its address;
    there was no web manifest. `manifest.webmanifest` now sets `start_url: "/"` (re-add the home-screen icon once).
23. ✅ **Fixed** (`feb2017`) — **Page behind a modal scrolls.** `lib/overlay.ts` pins the page while any Modal /
    BottomSheet / command palette is open (iOS-safe) and restores the scroll position on close.
24. ✅ **Fixed** (`feb2017`) — **New page opens at the previous page's scroll position.** Layout scrolls to the top on
    every pathname change.
25. ✅ **Fixed** (`d43d9f4`) — **Sources: cover should come from the link; units need a description.** Default covers
    are the YouTube thumbnail or the page's og:image; units have a description (DW teasers for Nicos Weg, editable
    everywhere). See #33 for what's still missing.
26. ✅ **Fixed** (`8e88c60`) — **Elements cut off on phones.** At 360px: the bottom nav ran off the edge, the weekly-goal
    ring text overflowed, the Bewerbungen funnel labels were cut, the Lernzeit goal label was see-through, stickers
    covered the Wortschatz / Shaky words labels, and the Plan station-note box clipped its placeholder.
27. ✅ **Fixed** (`feb2017`) — **Word details modal opens behind the word sheet.** Overlays now stack in open order,
    and Esc closes only the top one.
28. ✅ **Fixed** (`8d0e99e`) — **Inconsistent examples (bilingual / German only / none).** Every word gets a simple
    bilingual example: Wiktionary's when it is short and current, else a Tatoeba sentence pair. Existing words:
    `npm run backfill:examples` (dry run, then `--apply`).
29. ✅ **Fixed** (`792f442`) — **Themenfeld in Add word.** Removed everywhere, column included; the add form was
    tightened too (Enter saves, grows with a batch, no autocorrect, save button stays above the keyboard).
30. ✅ **Fixed** (`792f442`) — **Gender drill % on Words but not Stats.** Stats' Articles tile is now "Gender drill" with
    the overall drill score; the demo's drills carry answers so the per-article bars fill.
31. ✅ **Fixed** (`09edf2f`) — **Note previews lose bullets and styling.** `NotePreview` keeps lists, paragraphs and
    inline styles.

### Found while fixing the above (2026-09-26)

32. ✅ **Fixed** (`d84a302`: The server runs in the learner's zone (`TZ=Asia/Kolkata` in the systemd unit; switch to Europe/Berlin after the move) — the user's choice while there's one real learner. True per-user zones (~90 date calculations in 14 files) stay open if the app gets other users.) — **No per-user timezone** (medium). The server's day boundaries (`dashboard.ts`, `activity.ts`, `reviews.ts`,
    `reviews/history.ts`) use the server's zone, which is UTC in prod, and the client shows times in the browser's
    zone. So "today" rolls over at 05:30 IST, and times entered or seeded for Germany show shifted for a viewer in
    India (the demo interview at 10:30 Berlin shows as 14:00 IST). Needs a `User.timeZone` and zone-aware day math.
33. ✅ **Fixed** (`3cbbcbc`: Playlist lessons get their video's cleaned description in the background (boilerplate found by comparing the playlist's videos); `backfill:source-covers` fills existing playlists. Channel covers were missing because YouTube's og:image sits ~750 KB into the page, past the 300 KB read — YouTube pages now get 1.5 MB.) — **Sources: YouTube gaps** (low). A YouTube *channel* link gets no cover (the channel page has no usable og:image
    for the fetcher), and playlist units get no description (the playlist page has no per-video descriptions). Both
    fall back to the placeholder / "Add a description".

    **Solution (agreed 2026-09-26, built 2026-09-29 — see the fix note above).** Each watch page (`youtube.com/watch?v=<id>`) embeds the full
    description as `"shortDescription"` in its player JSON; confirmed with no API key. Example: the user's "A1 (Free
    Course) | Learn German" playlist, Lesson 9's description has a "you will learn…" part and bullets (verb
    placement, subject, W-questions, yes/no questions) under a promo block.
    - **Fetch:** after a playlist source is created, a background job fetches each video's watch page one at a time
      (~1.5 MB each, so ~100 MB for a 66-video playlist: too slow to wait for) and pulls `shortDescription`.
    - **Keep only the useful part:**
      1. Boilerplate is found by comparing the videos, not by a hand-kept blocklist: a line that appears in most of
         the playlist's descriptions is dropped. That removes the channel's promo block (discount code, ✅ list,
         Patreon link) and repeated sign-offs ("If you have any questions…"), for any channel.
      2. Then remove hashtags, URLs, "Related Videos:" and everything after it, and "Download worksheet /
         transcript here" lines.
      3. What remains (the lesson heading, the overview paragraph and its bullets) becomes
         `StudySourceUnit.description`.
    - **Display:** store it with its line breaks. The unit row renders it with `white-space: pre-line`, so the bullets
      stay a list: two lines collapsed, the full text on tap. It stays editable, and a user-edited description is
      never overwritten.
    - **Backfill:** extend `backfill:source-covers` so existing playlists (the user's "A1 Learn German") get it once.
    - **Channel covers:** use the channel avatar from the channel page's player/metadata JSON, since the og:image
      read fails there.
    - **Risk:** this relies on YouTube's page internals, not a supported API. If the format changes, descriptions
      stay empty and nothing breaks, the same failure mode as the playlist scraper.
      Parsing and the boilerplate filter are pure functions, so they get unit tests.
34. ✅ **Fixed** (`a07f67d`: Open Library first (ranked title search, exact ISBN / book-link lookup), Google Books fallback (optional `GOOGLE_BOOKS_API_KEY`); every type's fetch in `services/learning/sourceFetch.ts`; Add source previews before saving and says when a lookup fails; saved sources get Fetch details.) — **Sources: book lookup never works, and fetching is invisible** (medium). The user added "Complete German" (Paul
    Coggle & Heiner Schenke) on the live site on 2026-09-26. It was saved exactly as typed: no cover, no page count.
    - **Cause:** the book branch of `POST /sources` only queries Google Books without an API key. That anonymous
      quota is shared by everyone, and from the server it returns **429**, so `fetchBook()` returns null and the
      source is saved as typed. The failure isn't shown, and fetching only happens on save, so it looks like there is
      no fetching at all. Books also have no link field (`TYPES` in `LibraryModals.tsx` has `link: "none"`).

    **Solution (agreed 2026-09-26, built 2026-09-29 — see the fix note above):**
    - **Open Library first** (`openlibrary.org/search.json`, no key, no shared quota; tested from the server):
      - "Complete German Coggle" found Coggle & Schenke, 408 pages, `cover_i`, Hodder & Stoughton.
      - "Menschen A1.1 Kursbuch" found Evans/Pude/Specht (Hueber) with a cover.
      - Covers come from `covers.openlibrary.org/b/id/<cover_i>-L.jpg`.
      - Results must be scored by title and author overlap with the input: the first hit can be an older edition
        ("German", 1989, ranked above "Complete German", 2011).
      - Google Books stays as the fallback; an optional `GOOGLE_BOOKS_API_KEY` (free, 1,000 requests a day) makes it
        reliable.
    - **Book link / ISBN:** books get an optional "Link or ISBN" field. An ISBN, or an Open Library, Google Books or
      Amazon URL, gives an exact lookup (`/isbn/<isbn>.json`).
    - **Fetch before save, for every type:**
      - Move the per-type fetch branches out of `POST /sources` into one service (`services/learning/sourceFetch.ts`).
      - Add `POST /api/learning/sources/preview`, which returns `{ type, title, provider, coverImageUrl, totalUnits,
        unitCount, outcome }` without saving. Cache it briefly per user and URL, so create doesn't fetch a playlist
        twice.
    - **Add-source modal:**
      - Pasting or changing a link triggers the preview automatically (debounced), for every type.
      - A "Fetch" button covers title searches (book, podcast) and retries.
      - A preview card shows cover, title, author or channel, and the pages / episodes / lessons count. It fills only
        the fields the user left empty; "Add source" saves.
      - A failed lookup says so ("Couldn't find this book — fill in the details below").
    - **Existing sources:** a "Fetch details" action on the source modal (it extends the cover Refresh) fills in
      missing fields on a saved source, such as the user's "Complete German".
35. **Make AzubiWeg a PWA** (feature, requested 2026-09-26).
    - **Today:** `client/public/manifest.webmanifest` (start_url `/`, standalone, 192/512 icons) and an
      apple-touch-icon, from the 09-26 "opens on Words" fix.
    - **Missing:** a service worker, maskable icons, `theme-color`, iOS meta tags and an update flow. Caddy serves
      the manifest with no content type.

    **Agreed scope:** installable and fast. No offline data, no offline review, no push notifications for now.
    - **Service worker:** `vite-plugin-pwa` 1.3 (peer range includes Vite 8) with Workbox `generateSW`.
      - Precache the built app shell: JS, CSS, Space Grotesk fonts, icons.
      - `/api/*` is never cached; the app stays online-only for data.
      - Navigation falls back to the cached `index.html`. When the network is down, the app shows a Sticker-style
        "You're offline" screen instead of a browser error (ties in with #9's error screens).
      - Use `registerType: "prompt"` with a toast, "New version available · Reload". Never silently swap versions
        mid-review.
    - **Manifest:** let the plugin generate it; drop the hand-written file.
      - Add `id`, `theme_color` and `background_color` per the light theme, and `orientation: any`.
      - Icons: 192/512 `any` plus 512 `maskable` with safe-zone padding (from `@vite-pwa/assets-generator` or the
        existing Playwright icon render).
      - `shortcuts`: Review (`/review`), Add word (`/words?add=1`), Notes (`/notes`). The Words page needs to open the
        Add sheet on `?add=1`.
      - `share_target` (GET, `/share?title&text&url`): a new `/share` route routes shared text to Add word, and a
        shared URL to Add source (with #34's link fetch, that fills in the details).
    - **index.html:**
      - `<meta name="theme-color">` for light and dark (media queries on `prefers-color-scheme`).
      - `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style`, `apple-mobile-web-app-title`.
      - iOS splash screens are optional (the assets generator can make them).
    - **Caddy (`deploy/Caddyfile`):**
      - `header /sw.js Cache-Control "no-cache"`, so updates are picked up.
      - `Content-Type application/manifest+json` for `*.webmanifest`.
      - `Service-Worker-Allowed` isn't needed (the SW sits at the root).
      - Needs a Caddy reload after deploy (deploy.sh doesn't do it).
    - **Verify:** Lighthouse PWA/installability pass. Install on Android Chrome and iOS Safari: it opens on Today in
      standalone mode, shortcuts work, and sharing a link from YouTube lands in Add source. Offline shows the offline
      screen. A deploy shows the reload toast.
    - **Later, if wanted:** offline reading (read-only cached words/notes/plan); offline review with queued grades
      (needs conflict handling against the vault SR schedule); daily "N cards due" push (VAPID keys, per-device
      subscriptions, a scheduler; iOS only when installed, 16.4+).
    **Scope change (user, 2026-09-29):** a complete PWA, not just installable — offline data and offline review, plus
    notifications for the daily ticket, overdue reviews and similar. Planned in stages: (a) installable + fast as
    above, (b) offline reading and review with queued grades, (c) push notifications.
36. **Splash screen on every screen size** (feature, requested 2026-09-26). None today: a cold open shows a blank page
    until React mounts, then empty pages while queries load (#10).

    **Design handoff received 2026-09-30** (`~/Downloads/Personal German Learning Companion (3)/design_handoff_azubiweg_splash/`):
    an animated flashcard-flip splash with a first-launch and a returning mode (~3.75 s sequence, skippable). It
    replaces the "Look" below, and the "How" needs revising around it. Open questions are with the user; nothing
    is built yet.

    **Agreed design:**
    - **When:** every cold open (a full page load or refresh, in the browser or the installed app), for at least
      ~1 second. It stays until both the minimum time has passed and the app is ready, then fades out (~200 ms).
      In-app navigation never shows it.
    - **Look:** the sticker logo and wordmark. The tilted lemon "Az" tile (as in `Chrome.tsx`'s `Logo`: 2.5px ink
      outline, hard shadow, −8°) is centred on the page ground (`--bg` with the dot grid), light or dark per the
      resolved theme, with "AzubiWeg" below. A small wobble while waiting, none under `prefers-reduced-motion`.

    **How:**
    - **Instant, no JS:**
      - The splash is static HTML plus inline CSS in `client/index.html`, so it paints before the bundle loads.
      - It uses the theme `data-theme` the existing pre-mount script already sets, so there's no light/dark flash.
      - "Az" and "AzubiWeg" are inline SVG paths exported once from Space Grotesk, so no font request blocks it and
        there's no fallback-font flash.
      - It's `aria-hidden`, and `#root` gets `aria-busy` while it shows.
    - **Ready + minimum:**
      - Timing starts at `performance.timeOrigin`.
      - A small `lib/splash.ts` fades and removes the splash once both conditions hold: ≥1000 ms have passed, and
        the app is ready.
      - "Ready" means React has mounted and TanStack Query has no fetches in flight for the first time
        (`useIsFetching() === 0` after mount), so the first page shows with its data, not empty.
      - Safety cap: hide after 8 s regardless (the page's own loading state, #10, takes over).
      - Login and logged-out routes count as ready on mount.
    - **Installed-app launch (with #35):**
      - Android builds its own launch screen from the manifest (`background_color` + icon + `name`). Match it to the
        splash ground, so launch screen → splash → app is seamless.
      - iOS needs `apple-touch-startup-image` links, one per device resolution, light and dark. Generate them with
        `@vite-pwa/assets-generator` from the same sticker design, or they show a white screen.
    - **Verify:**
      - Screenshots at sm/md/lg/laptop, light and dark: the splash is centred and uncropped at every size, including
        landscape phones.
      - Throttled "Slow 3G": the splash holds until data is ready.
      - A fast connection: still ~1 s.
      - Reduced motion: no wobble.
      - Installed on Android/iOS: no white flash between the OS launch screen and the splash.
37. ✅ **Shipped** (`8d51107`, see below) — **Self-paced queue instead of the 182-day calendar** (feature, agreed 2026-09-29). There's no way to take more
    work once today's ticket is done: Nocturne's "Keep going → Pull in more tasks" card was cut in Bento, and
    `POST /roadmap/pull-forward` / `api.pullForward` are now unused. The "+N optional — pull ahead" row only shows
    today's own overflow. Also, `blockedTopicIds()` orders all categories of a level together, so only one new topic
    per level is ever open.

    **Agreed:** the syllabus becomes a queue. The daily ticket is built fresh (due reviews → one grammar, one vocab,
    one skill topic → more until the minutes goal) and "Take another" works any time. Minutes are a goal, not a
    limit. Locking is per line (grammar / vocab / skills each in their own order), and a topic with exercises opens
    the next only when passed. Consolidation fillers and milestone-week tests are dropped; the week-themed practice
    and Deutschland Context tasks move into their stations. Nothing is ever overdue; dates become projections from
    real pace. Full plan: `~/.claude/plans/self-paced-queue.md`.

    **✅ Shipped 2026-09-29** (`ad73ddf`, merged as `8d51107`, tag `self-paced-v1`). Prod backup
    `/opt/azubiweg/backups/pre-selfpaced-2026-09-29.dump`; migration applied (real account kept its 6 completed tasks,
    887 untouched generated ones deleted); demo re-seeded. Built on `feature/self-paced`: Stations turned out to be single-kind
    (A1: 1–11 grammar, 12–18 vocab, 19–21 skills, 22 gate), so up to three stations are "you are here" at once (user's
    choice), and the calendar's resources + Deutschland Context became a per-level **Extras** list instead of
    station practice (user's choice). Server: `services/learning/{prerequisites,ticket,queue,self-paced,extras}.ts`,
    `GET /today` builds the ticket, `POST /take`, `GET /week`, `GET /extras`; backlog/spread/pull-forward/calendar/
    replan routes and the day generator are gone. Upgrade runs lazily per user (ROADMAP_VERSION 7) or via
    `npm run migrate:self-paced` (dry run, then `--apply`). Also in the ship: a study day always gets at least one new
    topic even when reviews fill the goal, and own tasks/Extras can be removed from the ticket. `DEFAULT_ROADMAP_DAYS`
    can now be trimmed to what `extras.ts` and the cleanup's skeleton titles need (every account is on v7).
38. ✅ **Fixed** (`5eab70a` A1, `5932489` A2, `f48a2c6` B1; deployed 2026-09-30) — every grammar, vocabulary, reading
    and listening topic has a real lesson and a `check_set` graded on the server (80 % to pass, tolerant matching of
    case, punctuation and ä/ae, ß/ss; wrong items show the answer): A1 87 sets / 484 items, A2 81 / 480, B1 91 / 540.
    Speaking topics are recordings with phrases and a model answer. Content lives per level in
    `services/learning/syllabus-checks-{a1,a2,b1}.ts` (shared helpers in `syllabus-checks-kit.ts`); tests check every
    item's shape and that every reading/listening answer appears in its text. **Still honor-system:** speaking can't
    be scored (a recording + self-checks passes), and the 20–23 writing topics per level pass on 20+ characters plus
    2 of 3 rubric self-checks. — **Most topic "passes" aren't evidence of learning** (high, found 2026-09-29 reviewing #37 from a student's view).
    `gradeSyllabusExercise` passes 322 of the 407 topics on any answer of 12+ characters (free_text with no
    `exerciseAnswer`); 63 writing topics need 20 characters plus 2 of 3 self-checks; only ~15 (multiple choice,
    correction, audio) are really checked. The self-paced queue unlocks the next topic on a pass, so for most topics
    progress is honor-system. Options: author an `exerciseAnswer`/accepted-forms list per topic (big content job),
    turn free_text into short multiple-choice/cloze items, or add graded feedback. Needs a decision.

### Found by the user in daily use (2026-09-29)

Fixed as batch 1 of the 2026-09-29 backlog round (plan: `~/.claude/plans/delightful-crunching-candy.md`).

39. ✅ **Fixed** (`b3c2c9b`) — **Not every bento tile lifts on hover.** Streak, route and Lernzeit didn't (the prototype
    only lifted some Today tiles), and no tile outside Today did. `Tile` now lifts by default (8px, `lift={false}` opts
    out); hand-built tile surfaces (Plan ticket, Notes tile, altitude strip, Notes page cards) use the same `.lift`
    class with their tilt in `--tilt`. Jobs kanban columns stay still (they're drop zones).
40. ✅ **Fixed** (`d32ebd9`) — **Today's route and Lernzeit tiles change size with the day's load.** Today always uses
    the prototype's default busy layout; the light variant and its sessions list are gone.
41. ✅ **Fixed** (`d7dfb23`) — **Stats' gender drill doesn't show all three articles like Words does.** The two tiles
    measured different things (Words: share of your nouns; Stats: drill accuracy, "–" until drilled). Stats now shows
    every article: accuracy once drilled, otherwise your noun share labelled "of nouns"; Words says what it shows.
42. ✅ **Fixed** (`adc4b2d`) — **"Begrüßungen" means only "plural of Begrüßung".** An old (pre-kaikki) card. Words now
    shows a card's form note under the meaning, and `npm run backfill:form-meanings` (dry run, then `--apply`) refiles
    cards whose meaning is nothing but a cross-reference under the base word they name, through the add-word path
    (real meaning + "Begrüßungen = plural of Begrüßung", review history kept). Ambiguous ones ("Zahlen") are left.
43. ✅ **Fixed** (`bc702e5`) — **Jobs can't hold job platforms.** A Platforms strip on the existing `/api/portals`
    backend: chips open the site (and show days since you last did), presets (Make it in Germany, Bundesagentur
    Jobbörse, ausbildung.de, AZUBIYO, Goethe-Institut, LinkedIn, StepStone, Indeed) or custom; New application gets a
    "Found on" picker.
44. ✅ **Fixed** (`516be96`) — **Capacity too low / capped.** Minutes a day are now 60–720 (presets 60 / 90 min / 2 h /
    3 h + Custom); a migration moves the default and anything below an hour to 60.
45. ✅ **Fixed** (`35bfe14`) — **Plan has its own timer.** The Now tile/card is gone; Today's Lernzeit tile and the Task
    modal are the one timer, and the Task modal logs a "Time spent" (from the stopwatch, editable) with Mark done.
46. ✅ **Fixed** (`df576ff`) — **Notes drag & drop doesn't work.** Only a faded dots handle started a drag and the
    dragged row was clipped out of view. The whole row drags now, with a DragOverlay and keyboard support.
47. ✅ **Fixed** (`6599100`, `2f98905`) — **Notes input is tiny and scrolls.** Full width, at least four lines, grows
    with the text, no scrollbar; Save below, Ctrl/⌘+Enter saves.

### Found by the browser cross-check (2026-11-12)

Playwright sweep of every route and sheet at 360/390/844×390/834/1024/1366/1440, light and dark, plus scripted
checks of each open and fixed entry above (all fixed entries still hold).

48. ✅ **Fixed** (`ff788e3`) — **Microsoft Clarity on every page.** Added for testing (`599af20`); it recorded sessions
    with no consent step and its beacon kept local pages from going network-idle (the shot script timed out). Removed.
49. ✅ **Fixed** (`b94cdcd`) — **Review unusable on landscape phones** (high). At 844×390 the md layout squeezed the card
    under the Stack/Session tiles and covered Show answer, with no scroll. Short viewports (≤ 560px tall) now drop
    the tiles, keep a 220px card that scrolls inside, and let the screen scroll.
50. ✅ **Fixed** (`04e4944`) — **Demo shows "pl. die die Bahnhöfe".** The demo seed stored noun forms with articles;
    real (kaikki) data is bare and every screen adds the article. Demo-only.
51. ✅ **Fixed** (`6a5d129`) — **Demo mode was live on the production site** (any visitor got the demo account).
    Production builds no longer request it; the VPS flag must stay off (DEPLOYMENT.md §14).
52. ✅ **Done** (`c741907`) — **Trusted devices** (feature, requested 2026-11-12). Opt-in "Trust this device" on sign-in;
    the sign-in page then shows the account's avatar for one-click entry. 90 days, renewed on use, revocable from
    the avatar's ×, "Forget this device" and "Forget all trusted devices" in the profile sheet.

### Found by the user in daily use (2026-11-15)

53. ✅ **Fixed** (`95ad020`) — **No live sync between devices** (medium). A change on the laptop only reached the phone
    after a reload or tab switch: the client had no push channel, and TanStack Query only refetches on mount and window
    focus. Each tab now holds a Server-Sent Events stream (`GET /api/events`); after any successful write the server
    tells the user's other tabs, which refetch what's on screen (the writing tab is skipped via `X-Client-Id`). Frozen
    `staleTime: Infinity` snapshots (review queue, drill rounds) aren't touched mid-session; a reconnect after a gap
    (phone waking from sleep) refetches once. Caddy has its own uncompressed `/api/events` block (`encode` buffers
    streams), so a Caddyfile change needs `systemctl reload caddy`.

54. ✅ **Done** — **Source lessons on Today's ticket** (feature, requested 2026-11-17). The ticket only held syllabus
    topics; attached sources (Nicos Weg, playlists, books) never came up. Now every study day takes the next unfinished
    lesson of each source with **Daily lesson** on (default; switch per source in its modal), budgeted at the source's
    minutes per lesson (type default: course 25, video 15, audio 20, book 30, pages 10) and counted toward the goal.
    The lesson task and the Library checkbox are one fact (`completion-sync.ts`). Nicos Weg lessons carry DW's own
    tags (grammar / culture / vocab count, `nicosweg.ts`), matched to syllabus topics by concept (`topic-match.ts`:
    89 of 128 A1 grammar points; ties of three or more show nothing rather than guess). The Library shows each
    lesson's date and topics, the finish date, and "Topics covered so far"; the task modal shows "What you'll learn"
    and Open the lesson. Matches are shown only — topic progress still comes from its checked exercises. Sources
    added before this are tagged lazily (`fillMissingCourseTopics`). Non-DW sources have no tags yet (their
    description only); YouTube durations aren't fetched.

55. ✅ **Fixed** — **Some words had no audio** (e.g. *sich*, *vielleicht*; found by the user 2026-11-18). Words
    without a Wikimedia Commons recording rely on Edge TTS, both at enrichment and via `?fallback=tts`. Microsoft
    started answering the WebSocket with 403 to `msedge-tts` 2.0.7 (its hard-coded `Sec-MS-GEC-Version` Edge build
    was too old), so every TTS word failed with "Audio isn't available right now". Upgraded to 2.1.1. **Will
    recur:** when TTS 403s again, bump `msedge-tts` first. Words added while it was broken have `audioPath` null
    and play through the fallback (cached in `data/generated-listening-audio/`).

56. ✅ **Fixed** — **Pronunciation "couldn't be played" / missing on many words** (user, 2026-11-22). Four causes:
    #55's `msedge-tts` bump was never committed, so production still ran the 403ing 2.0.7; the VPS had no
    **ffmpeg**, so every Commons recording failed its OGG→MP3 conversion and fell back to that broken TTS (now in
    DEPLOYMENT.md's apt line, and logged once when missing); on iPhone, `new Audio(blob).play()` after the authed
    fetch ran outside the tap gesture and was refused (now one shared element, unlocked with a silent clip inside the
    tap: `lib/playAudio.ts`); a truncated recording file was served as-is (now <1 KB counts as missing → TTS).
    Toasts give the real reason. Review flashcards now say the word when turned to the answer (preloaded while
    the front shows).

57. ✅ **Fixed** — **Nouns without der/die/das** (user, 2026-11-22: "each noun needs its article stored"). The
    article is the head of `grammar`, set from `KaikkiEntry.gender`; `extractGender` only read a bare `m`/`f`/`n`
    before the first comma, missing ~25% of nouns (`m.weak` Kollege, `f.sg` Schadenfreude, `f:n` SMS). Now reads
    every template shape, then sense gender tags, then the head line: misses fell to ~6.5% on a 5.6k-noun sample,
    nearly all letters/abbreviations (A, NB, PS). Needs `npm run import:kaikki` then `npm run backfill:gender`
    (fills empty `grammar` only, through the vault for vault users; lists words it left alone). First production
    run (2026-11-22) filled 10 and left real nouns *Eltern*, *Radiomoderatorin*, *Redemittel*: plural-only nouns now
    get "die (nur Plural)", and a compound the dictionary lacks takes its head's gender (`compoundGender`: the last
    hyphen part, else the longest dictionary-noun suffix; never for a proper name, so Nürnberg/Frankreich stay bare;
    gives up on a two-gender head like *Schild*). Phrases and place names on that list correctly have no article;
    *Zahlen* (das Zahlen / die Zahlen) is ambiguous and is for the user to edit.

58. ✅ **Fixed** — **Inflected forms stored with a label as their meaning** (user, 2026-11-22: *werde* =
    "first-person singular present" instead of "to become"). Wiktionary writes these senses as
    `["inflection of werden:", "first/third-person singular subjunctive I"]`; the label filter missed `first/` and
    the roman numeral, so the label became werde's meaning and resolution never followed it to *werden*. Labels now
    filtered fully, so "werde" files under *werden* with a form note. Old cards: re-import, then
    `npm run backfill:form-meanings` (dry run) / `-- --apply`, which now also catches bare-label meanings.

59. ✅ **Done** — **Reviews crowded Today's ticket** (user, 2026-11-23). Due flashcards ("Review N cards") and up to
    five topic re-checks sat on both tickets as rows that never tick off (so "goal met" couldn't show), and
    `GET /today` added their minutes to `plannedMinutes`, so heavy review days took fewer new topics. Reviews are now
    optional: off both tickets and out of the goal. Plan's ticket tile has a **Today's ticket | Review N** switch
    (remembered per browser) listing the flashcards and topic re-checks; Today keeps its Review tile.

60. ✅ **Done** — **Phrases counted as words** (user, 2026-11-23: "Wie geht's", "Bitte buchstabieren Sie das."
    among 222 "words"). `isPhraseHeadword` (`vocab/classify.ts`: multi-word or ending in ?/!; reflexive and dictionary
    verbs stay words) marks them `Wendung` on read, with no gender. Wortschatz has a **Phrases** tab and every other
    tab is single words (search from All still finds phrases); the header, the dashboard `words` block (`total`,
    `shaky`, `newThisWeek`, new `phrases`), the Today hero and the Wortschatz tile count words only. Phrases stay in
    the flashcard review and leave the gender drill. No migration.

61. ✅ **Done** — **Book lookup slow, blind to Amazon / Google links, and books tracked in pages** (user,
    2026-11-23). Anonymous Google Books had a daily quota of 0 (every call a wasted 429), the lookups ran one after
    another with 10 s timeouts, only `/dp/<ISBN-10>` links were understood, and a book's page count became hundreds of
    "Lesson N" units. Now: `services/learning/bookLinks.ts` reads a link without fetching the shop page (checksum-valid
    ISBN anywhere in it, Amazon's slug title for Kindle/ASIN links, Google Books `id=` / `/books/edition/<slug>/<id>`,
    amzn.eu / a.co short links followed by redirect only); ISBN, Google id and title search run in parallel and Open
    Library answers are cached for an hour; Google Books is only called with `GOOGLE_BOOKS_API_KEY`; Amazon pages are
    no longer scraped for a cover. A book title searches as you type and lists up to three other matches to pick
    ("Not this one?"). Books count **chapters**: Add source takes a count or a pasted table of contents
    (`parseContents` strips bullets, dot leaders and page numbers), and the source modal's **Edit / Switch to
    chapters** replaces the unit titles (ticks kept by position; a pages-tracked book starts over in chapters). Page
    count is shown for information only.

62. ✅ **Done** — **Learn the plural with the noun** (user, 2026-11-28: store every noun as "der Hund, -e" / "die
    Katze, -n" / "das Kind, -er"). A noun's vault Grammar field is now dictionary notation, Goethe word-list style
    (`services/vocab/noun-notation.ts`): `der Hund, -e`, `das Haus, -¨er` (umlaut on the stem vowel), `der Lehrer, -`,
    `das Museum, Museen` (written out when the plural doesn't extend the singular), `die Eltern (Pl.)`,
    `die Schadenfreude` (no plural known). A compound the dictionary lacks takes its head's gender *and* plural
    (`compoundNoun`: Radiomoderatorin → `die Radiomoderatorin, -nen`). It still starts with der/die/das, so
    `deriveGenus`/`deriveWortart` are unchanged; `parseNounNote` reads both this and the old
    "der; Plural: die Hunde" shape. The review card's back and the word detail show the notation, with the plural
    spelled out beneath (`client/src/lib/nounNotation.ts`, built from gender + declension for not-yet-rewritten
    notes). Old cards: after deploy, `npm run backfill:noun-notation -- --dry-run`, then without the flag. Only notes in
    the exact old generated shape are rewritten (hand-edited text never is); protected cards are only reformatted.

63. ✅ **Fixed** — **Inflected forms as their own cards** (user, 2026-11-29: "Antworten" next to "Antwort"; every
    word should be its dictionary form). New words already resolve to their lemma; older cards (mostly from the vault
    before the app) didn't. `services/vocab/lemma.ts` decides per card: keep, recase (a verb written with a capital),
    or merge into the lemma's card as a form note, like `mergeFormNote` does for a newly typed form. Applied by
    `npm run backfill:tidy-words`; a form whose lemma has no card is only listed.

64. ✅ **Fixed** — **Long meanings and examples** (user, 2026-11-29: *prima*). `compactMeaning` (kaikki.ts, run
    inside `combineMeaning`): at most three synonyms within 60 characters, no bracketed asides, a second sense only
    if the whole fits in 60. Examples: `isSimpleExample` is now at most 10 words and 70 characters, Tatoeba only
    offers simple ones, and a long Wiktionary example with no short replacement is dropped rather than kept.

65. ✅ **Fixed** — **Pronunciation in many voices** (user, 2026-11-29: old, noisy, male and female). Commons
    recordings are no longer downloaded; every word gets the one Edge TTS voice (Katja) the listening lessons use,
    and `GET /api/words/:id/audio` answers an old Commons `audioPath` with that voice too. `backfill:tidy-words`
    rewrites the cards' audio embeds.

66. ✅ **Fixed** — **Unfinished tasks piling up on the ticket** (user, 2026-11-29). Every unfinished task from an
    earlier day was moved onto today, on top of the day's own plan. Now `carriesOver` (ticket.ts): your own tasks
    and anything you started (timer, journal, file) carry over; an untouched planned topic or lesson is dropped back
    to the queue and the ticket is replanned to the goal. Takes effect from the next day's rollover.

67. ✅ **Done** — **Sources finish syllabus topics** (user, 2026-12-01: "sources are only listed … I'd like the system
    to pick up what I studied in each chapter/video, run it through the CEFR syllabus and tick the tasks as I move on
    with the source"). Each lesson in the Library now has **Rename**, a **What I studied** note and **+ Add chapter /
    video** at the end of the list. **Match to syllabus** sends the lesson's title, description and note to Claude
    (`claude-haiku-5-5`, structured JSON output, cached candidate list of the source's level ±1;
    `services/learning/syllabus-ai-match.ts`), which only *suggests* topics; the user confirms or rejects them, or picks
    one by hand (**+ Add topic**, works without Claude). Links are `SourceUnitTopic` rows. A confirmed topic applies
    when the lesson is done (`services/learning/unit-topics.ts`): no exercise → completed (its tasks tick); with an
    exercise → `learning` and a topic task on today's ticket, so passing the exercise is the last step (the 409 rule is
    unchanged). Unticking the lesson or removing the topic undoes only what the link did. Dropped studied topics come
    back first in `queueOrder`. Off without `ANTHROPIC_API_KEY` (button hidden, route 503); 20 matches/hour, 100/day
    per user, in memory.

68. ✅ **Done** — **Source window messy, small text, no way to rename a source** (user, 2026-12-01: "clear title with
    short introduction and what it contains (CEFR wise)"). The source modal is now three tabs: **Overview** (cover,
    author, level, progress bar; **About**, the source's `notes` used as a short introduction; **What it covers**, every
    topic its lessons cover grouped by CEFR level with how many are done; **Next up**), **Lessons/Chapters/Episodes**
    (the list, 15–16px text, edit links only on an opened row) and **Settings** (daily lesson, station, chapters,
    cover). **Edit details** sets title, author/channel, level and introduction. A counter-only source ("14/40
    episodes") can **List the episodes** (`PATCH /sources/:id {listUnits:true}`, `counterToUnits`): one unit per
    episode, the done ones still ticked, so each can hold what you studied.

69. ✅ **Done** — **Matching without a button, an automatic station, a tidier source window** (user, 2026-12-05:
    "Couldn't reach claude … it should be done automatically", the station "is what we are trying to automate", "make
    sources page less messy"). The live error was the Anthropic account having **no credit** (400 "credit balance is
    too low"), shown as "Couldn't reach Claude"; `describeApiError` now names it (and a rejected key), and
    `aiMatchIssue()` (last lasting failure, cleared by the next call that works) reaches the Library as
    `GET /sources`' `aiMatchIssue`: a banner in the Lessons tab with **Try again**.
    **Auto-match** (`services/learning/auto-match.ts`): ticking a lesson (Library or ticket) runs Claude in the
    background when it hasn't been matched since its note changed (`matchedAt` null; a changed note resets it).
    Matches ≥ `AUTO_APPLY_CONFIDENCE` (0.8) are linked straight away (`confirmed`, origin `ai`, shown with ✦,
    removable); the rest stay suggestions (dashed chips with ✓/✕). Every open tab refetches when it finishes (hub
    `publish` with no origin). **Match N finished lessons with Claude** catches up lessons ticked before this.
    **Station** (`StudySource.stationPinned`, `services/learning/source-station.ts`): unless pinned, a source fuels the
    station most of its lessons' topics belong to (ties → earlier station), computed in `sourceViews`, so the API's
    `stationKey` is the effective one (`stationFromTopics` says so). Before there are topics, the stored key stands:
    Claude's pick from the title and chapter list on create (`autoPickStation`). Settings: **Automatic** or **Choose
    by hand** (`PATCH {stationKey}` pins, `{stationAuto:true}` unpins); Add source defaults to Automatic.
    **Tidier window**: Overview folds Next up into the header card and puts the station under What it covers; the
    lessons are one list with dashed dividers and a single muted topic line per row (phone titles no longer cut to
    "2. Lekti…"); an opened lesson shows Topics, then What I studied (saves on blur), then the edit links; Settings
    merges chapters and cover into one box.

**Deployed 2026-11-15** (VPS at `95ad020`, #48–53): checked against the live site afterwards — demo login 404,
`trusted_devices` migration applied, no Clarity in the page, the live bundle matches the local build, and live sync
confirmed by the user on laptop + phone.

## Resolved during the redesign (for reference — no action needed)

- **2026-09-24 (Bento Phase 3.2)** — the review session invalidated `["reviews", "weak-words"]` while Stats cached
  the shakiest-words list under `["reviews", "weakWords"]`; fixed in `useReviewSession.ts` (one key).

- **2026-09-24 (Bento Phases 1–2)** — three earlier open entries closed:
  `BottomTabBar.tsx`'s 36px touch targets (component deleted in Bento Phase 1;
  the new `SmBottomNav` items are 44px high); `blockedTopicIds()` test
  coverage (`server/tests/learning-prerequisites.test.ts`); and the
  `SelfTests.tsx` desktop layout (the page is replaced by the Plan journey in
  Bento Phase 3).

- **2026-09-19, contrast & readability audit pass** — an HIG-grounded
  design review (contrast, focus, type scale) against `docs/screenshots/`
  found 4 Critical accessibility issues, all real and reproducible, plus a
  long tail of duplicate instances of the same underlying bugs. Fixed:
  1. **Muted text below 4.5:1** — `--color-ink-400` (≈3.3:1 against the
     page/card backgrounds) was the default color of `Card.Description`
     and was used directly for real body/caption copy (helper text,
     timestamps, empty-state messages, field labels) across ~90 call
     sites, plus 129 raw inline `rgba(233,233,237,.3/.35/.4)` duplicates of
     the same value across 47 files that bypassed the token entirely (this
     codebase writes literal hex/rgba inline per `CLAUDE.md`'s Nocturne
     convention, so the token-class fix alone didn't cover them). Swapped
     every real-content instance to `--color-ink-600` (≈6.3:1), leaving
     decorative icon fills (held to the 3:1 non-text threshold, not text's
     4.5:1), completed/strikethrough items, locked/upcoming syllabus
     stations, and MCQ's deliberate post-answer dimming of unselected
     options untouched. Found and fixed 2 more instances of the same bug
     hiding under different token names along the way: `Syllabus.tsx`'s
     item-count ternary was dimming the *current*, actionable station
     identically to a locked upcoming one; `StationDetailModal.tsx`'s
     "skipped" label and `StationAccordion.tsx`'s "open"/"closed" label
     had been miscategorized as an intentional dim state — neither has the
     line-through styling that actually marks "completed," so both were
     fixed like any other real-content label.
  2. **Primary button text below 4.5:1** — `--color-brand-400/500/600` all
     alias the identical `#9184d9`, and white text on it computes to
     ≈3.2:1. That hex is *also* correctly used as light text-on-dark
     elsewhere (active tab, `CircleIconButton`, toolbar icons), so it
     couldn't just be darkened in place — added dedicated
     `--color-brand-solid`/`-solid-light` tokens (reusing the existing
     `#5d5294` value, ≈6.8:1 for white text) and pointed `Button.tsx`'s
     primary variant and the CTA gradient at those instead. The actual CTA
     gradient was hardcoded as a raw `linear-gradient(160deg,#9184d9,
     #5d5294)` literal 39 times across 23 files (bypassing the token
     system the same way the ink-400 duplicates did) — bulk-replaced by
     exact string match, verified the `90deg` progress-bar-fill variant
     (a different, not-broken use case) was untouched. Also fixed 2 more
     white-on-`#9184d9` sites found the same way as above:
     `StationDetailModal.tsx`'s completed-checkbox fill (`bg-ok-600`) and
     "on today" badge (`bg-brand-500`).
  3. **No visible keyboard-focus ring on buttons/links** — the
     2026-09-16 pass below added `focus-visible` for `input`/`select`/
     `textarea` only; `button`/`a`/`[role="button"]` still had zero
     feedback despite the app's ⌘K palette and G-chord nav being aimed at
     keyboard users. Extended the same rule to cover them.
  4. **Sub-11px type sizes** — 210 literal `text-[Npx]` Tailwind sizes
     (7/8.5/9/9.5/10/10.5px) across 52 files, including the primary
     bottom-tab-bar labels (`text-[8.5px]`) and the exam-countdown "DAYS"
     label in the collapsed desktop rail (`text-[7px]`, the smallest in
     the app, also compounding issue #1). Raised `--text-micro`
     10px → 11px and consolidated the whole tail onto it rather than
     adding new near-duplicate steps. Visually spot-checked the layouts
     most likely to break from the size bump (job-search kanban board,
     stats charts/heatmap, syllabus stations, tab bar/rail) at mobile and
     desktop widths — no wrapping or overflow found.

  Verified via `npm run build` after every batch plus Playwright against
  the demo account: a real keyboard-tab pass confirmed the new focus ring
  renders (a 150ms `box-shadow` transition means it must be read after it
  settles, not immediately on keypress — false negative on the first
  pass), and the Dashboard/Syllabus/Vocabulary/Jobs/Stats screens were
  screenshotted at both breakpoints and compared against `docs/screenshots/`.

- **2026-09-16, elite UI/UX audit pass** — a 6-category audit (layout/
  alignment, spacing/rhythm, typography, interactive states, borders/
  shadows/radii, responsive/edge-cases) run via 3 parallel codebase audits,
  each independently re-verified against the live files before being acted
  on. Typography, border-radius nesting, and shadow-bleed handling were all
  confirmed already clean — no changes needed there. 9 real, verified
  issues fixed:
  1. **Syllabus Sources toggle unreachable on phones** — the in-page
     Syllabus/Sources segmented toggle (`Syllabus.tsx`) was
     `hidden md:flex lg:hidden` (768-1023px only) while the state it
     controlled was read unconditionally at all widths below `lg` — real
     phones could never reach the "sources" branch of this in-page toggle
     (the standalone `/plan/sources` route was still reachable elsewhere,
     so not a total dead-end, but still dead code and a genuine violation
     of this file's own "no intermediate md-specific nav" convention).
     Widened to `flex lg:hidden`. Verified live: visible and functional at
     375px.
  2. **CaptureFab breakpoint + safe-area gaps** — hid at `md:` while its
     anchor tab bar stayed visible through `lg:hidden` (vanished in the
     tablet band with the tab bar still on screen), and its `bottom-[76px]`
     offset had no `env(safe-area-inset-bottom)` term unlike every other
     fixed bottom element in the app. Fixed both. Verified live across
     375/900/1200px: FAB and tab bar visibility now always match.
  3. **Vocabulary headwords could wrap to 2 lines** — the headword div
     lacked `truncate` while the meaning/plural line directly beneath it
     already had it; a long German compound would grow that row's height
     and misalign its sparkline/chevron vs. neighboring rows. Added
     `truncate` at both mobile and desktop list rows.
  4. **Zero `focus-visible` styling anywhere in the app** — every input/
     select/textarea used `outline-none` with a static border and no
     keyboard-focus feedback at all, including Login. One shared
     `input:focus-visible, select:focus-visible, textarea:focus-visible`
     rule added to `index.css` instead of ~20 per-file fixes. Verified
     live: a visible ring now appears tabbing into Login's email field.
  5. **Bare `<div onClick>` rows were keyboard-unreachable** — Vocabulary's
     list rows and Dashboard's hero/task-detail cards had no `role`/
     `tabIndex`/keyboard handler. Added a shared `clickableRowProps()`
     helper (`lib/a11y.ts`) applied at 4 call sites, with an
     `e.target !== e.currentTarget` guard specifically because 2 of the
     Dashboard rows nest a real `<button>` (the task-done checkbox) that
     already `stopPropagation()`s on click but not on keydown — without
     the guard, Space on that inner button would double-fire the row's own
     handler too. Verified live: Space on the checkbox no longer also opens
     the task detail sheet; dragging a word row onto NotesDock still works
     unchanged (confirmed `draggable="true"` intact alongside the new
     `role="button"`/`tabindex="0"`).
  6. **Rail.tsx / BottomTabBar.tsx had zero hover feedback** — inconsistent
     with the app's own established `hover:bg-white/5` idiom used elsewhere
     (CommandPalette, cards). Several Rail buttons set `background` via
     inline `style` even at rest, which outranks a class-based `:hover`
     background rule by CSS precedence — used `hover:brightness-110`
     (a `filter`, independent of `background`) for those, `hover:bg-white/5`
     for the ones with no conflicting inline value.
  7. **Sources cover-image button clipped its own focus ring** — had no
     `outline-none` (relied on the native ring) but `overflow-hidden` on
     the button itself clipped it. Moved the clip onto a new inner
     `absolute inset-0` wrapper around just the image/placeholder content,
     leaving the button itself un-clipped.
  8. **Stats.tsx desktop 1px padding drift** — two adjacent stat-tile grids
     in the same scroll column used `p-3` vs. `p-[11px]` for the same
     visual pattern; the mobile version of both was consistently
     `p-[11px]`. Aligned to match.
  9. **Vocabulary divider opacity mismatch** — mobile row divider was
     `rgba(233,233,237,.06)`, desktop's otherwise-identical divider was
     `.05`. Aligned desktop to `.06`.

  All verified live via Playwright against the demo account (not just
  `tsc -b`, though that stayed clean throughout) — confirmed the exact
  before/after computed styles for the trickiest ones (Login input's
  `box-shadow` on focus, Rail search button's `filter` on hover, Sources
  cover button's own `overflow` no longer `hidden`) rather than trusting
  the class names alone.

- **2026-09-07, Claude Design turn 9a/7a/10a + Stats expansion pass** — the
  3 items logged below (Redesign, Google Books, Stats) all closed in one
  phased pass (Task Detail modal → Syllabus → Sources → Stats), each phase
  build-verified (`tsc`/`npm test`/`npm run build`) and live-browser-verified
  via Playwright against the demo account before moving to the next.
  1. **Task Detail modal (turn 9a)** — `TaskDetailDrawer.tsx` rewritten:
     a real running stopwatch (`timerSeconds`/`timerRunningSince` on
     `RoadmapTask`, persists across close/reopen and across devices — the
     server is the single source of truth for elapsed time, not the
     client's own clock), quick-add/manual-correct time, a persistent notes
     composer, and a real skill+syllabus-location chip header. Fixed a real
     pre-existing bug along the way: "View in syllabus →" was a dead link
     in both `Plan.tsx` and `Notes.tsx`. Dashboard's "Next in your plan"
     card opens the same real modal via a `push("/plan",
     {state:{openTaskId}})` deep link (not a direct import — that
     regressed the eager bundle by ~30KB gzip, a known gotcha from an
     earlier pass; the deep-link approach avoids it entirely and doubles as
     the fix for "Practice" needing to jump to a task on any day, not just
     today).
  2. **Syllabus page (turn 7a)** — `SyllabusSourcesDesktop.tsx` (the old
     paired Syllabus+Sources desktop screen) deleted outright, replaced by
     `SyllabusDesktop.tsx`: a real fixed-header + independently-scrolling
     timeline (column 1), an inline single-open accordion replacing the
     click-to-open modal (column 2, `StationAccordion.tsx` — "Practice"
     jumps to that item's real scheduled task via the same openTaskId deep
     link), and a real per-station notes panel replacing Sources entirely
     (column 3, `StationNotesPanel.tsx` — drag-and-drop or click-to-target
     the persistent composer, same convention as Vocabulary→NotesDock's
     existing word-drop pattern). Mobile untouched, per the spec being
     desktop-only. Caught and fixed a real bug: a `<button>` nested inside
     another `<button>` in the accordion row.
  3. **Sources page (turn 10a) + Google Books** — full rebuild:
     `StudySourceType` expanded from 4 to 7 values
     (youtube/audio/video/book/course/article/link), each with its own real
     fetch engine (Google Books, Apple's iTunes Search API, and a shared
     OpenGraph scraper extracted from the job-posting preview fetcher,
     alongside the existing YouTube/Nicos Weg scrapers) — no API keys
     needed for any of them. All 160 `SavedLink` rows (across accounts)
     migrated into `StudySource` as real `link`-type rows; the `SavedLink`
     model/routes/seed files are gone. New cover-image system
     (`coverFileId`, a real unique FK) and extensible type-filter chips
     (only shows types actually present). Caught and fixed a real Zod bug:
     the PATCH schema's `.omit().partial()` derivation from the create
     schema still applied `.default()` values for any field left out of a
     partial update — saving just a cover image would have silently reset
     a source's type and title. Google Books hit an external rate limit
     during verification (Google's shared anonymous-tier quota, confirmed
     via direct `curl`, not a code issue) and degraded to manual entry
     exactly as designed; iTunes and the OpenGraph scraper were confirmed
     live with real fetched metadata (real episode counts, real cover art,
     real page titles).
  4. **Stats page expansion** — no design spec for this one (open-ended
     "needs more detail"); built everything findable rather than just the
     zero-effort wins, per the user's own choice: real topic-level weak
     areas + most-improved topics, a restored "projected exam-ready date"
     tile (the base Nocturne mock's own turn `2f` shows this — the shipped
     Stats had quietly dropped it for "avg interval" with no comment), a
     105-day activity heatmap and an all-time hour-of-day chart (both
     already fully computed elsewhere, never rendered anywhere until now),
     a real exam-attempt history/trend (previously trimmed to just the
     single last attempt), word-level rollups (leech/starred counts,
     top themenfeld, CEFR-level distribution, kaikki-enrichment coverage %
     framed as a minor caveat not a headline), and an external-sources
     completion rollup by type. Desktop brought up to parity with mobile's
     Activity KPIs/streak-grid/Goethe-readiness section, previously
     mobile-only. New `GET /api/learning/pace` endpoint (shared by Stats
     and the Syllabus route, replacing a duplicated inline computation);
     the word/source rollups needed zero new backend at all — the data was
     already fully loaded client-side.

Kept here as an audit trail so nothing on this list gets "rediscovered" as
new. All of these were found by actually driving the app in a browser
(Playwright + a real seeded account), not by reading code or trusting
`tsc`/`npm test` alone.

- **2026-09-05, seventh bug-fixing pass** — a third follow-up on the same
  day: a fixed always-present skeleton for Words' middle column (every
  word now shows the same 3-row structure — grammar table + tip, review
  history, example — with a placeholder standing in for whatever a word
  lacks, replacing the previous three-way conditional layout that made
  different words look structurally unrelated), a chrome/mode-visibility/
  delete pass on the Notes detail column, a real fix for a KaikkiEntry
  sourced-data pairing bug that had been grafting mismatched translations
  onto ~49% of Word rows with a bilingual example (confirmed via a
  read-only DB check, then a reviewed dry-run + real corrective backfill
  run against production data), and a Syllabus/Sources pass (independent
  left-column scroll + auto-scroll-to-current, a dropped nested scrollbar,
  a real note composer replacing a mislabeled file-upload "+ notes"
  button, and a real per-lesson completion picker replacing a blind
  whole-source "mark next unit done" tap). Verified live via Playwright
  against a seeded demo account (declension/conjugation/example-rich
  words, a temporary test source with units, cleaned up after).
  1. **Words: inconsistent middle-column layout per word** — three
     mutually-exclusive branches (noun: Declension+ReviewHistory; verb:
     ReviewHistory+Conjugation; neither: bare ReviewHistory) plus an
     independently-conditional example block made a data-sparse word
     (e.g. "ledig") look structurally unrelated to a data-rich one (e.g.
     "entschuldigung"). Replaced with one fixed 3-row template every word
     renders: Row 1 (grammar table-or-placeholder + a new standalone
     `GrammarTipCard`, decoupled from being nested inside Declension/
     Conjugation), Row 2 (ReviewHistoryCard, unconditional — it already
     self-handles the empty state), Row 3 (example-or-placeholder). A
     deliberate, scoped exception to this project's normal "hide missing
     data" convention, per an explicit user request for this view.
     Verified live: an adjective with no declension/conjugation/
     translation now shows the same skeleton as a fully-enriched verb,
     with "No grammar table available for this word type yet." / "No
     grammar tip for this word yet." standing in for the gaps.
  2. **Notes: notebook/unit rows opened as a bare, chromeless textarea in
     the detail column** — no title, no source label, and no close
     button (only closable by clicking the same list row again). Added a
     shared header (source badge, item title/context, a close button) and
     a "Clear notes" action wired to the existing
     `updateSyllabusNotebook`/`updateUnitNotes` mutations with a null
     payload — this is "delete" in the sense that applies to these
     derived, non-standalone rows (clearing text, not removing a row).
     Verified live.
  3. **Notes: an existing note's Edit toggle was easy to miss** — a small
     icon-only pencil/eye button among Delete/Done read as a static
     status indicator, not a clickable affordance, which combined with
     bug #2 plausibly read as "old notes are broken." Labeled the button
     ("Edit"/"Read") and made an untitled note's title placeholder fall
     back to the body's first line (matching what the list row already
     shows for it) instead of a generic "Note title" hint. Verified live.
  4. **Translation-fallback quality — a real KaikkiEntry pairing bug, not
     a `translateText()` bug.** Confirmed via a read-only DB check: for
     words enriched before `exampleTranslation` existed,
     `backfill-example-translation.ts` trusted a matched KaikkiEntry's
     `exampleTranslation` whenever present, without checking that the
     entry's own `example` was actually the same sentence as the Word's
     real `example` — grafting a translation from an unrelated Wiktionary
     citation onto the Word's real example (confirmed concretely for
     "Lehrer": the entry's `example` was an unrelated bibliographic
     fragment, but its `exampleTranslation` got stored as if it
     translated the Word's real, different sentence). A live isolation
     test confirmed `translateText()` itself was correct. Added a
     same-sentence guard to the backfill (falls through to a live
     `translateText()` call when the KaikkiEntry's example doesn't match),
     plus a `--fix-mismatched` corrective mode for rows that already got a
     wrong value before the guard existed. Dry-run against production
     found **62 of 127** words with bilingual examples were mismatched —
     far more widespread than the single reported case — then applied for
     real after review.
  5. **Syllabus/Sources: left column didn't scroll independently, current
     stage not visible without scrolling** — `Layout.tsx`'s
     `isEdgeToEdge`/`needsBoundedHeight` flags didn't cover
     `/plan/syllabus`/`/plan/sources`, so `main` had no bounded height and
     the columns' `overflow-y-auto` was a no-op (same root cause Words/
     Notes had before their own fixes). Added the routes to both flags,
     restructured the left column into a fixed header (heading/level
     pills) + a separately-scrolling station list, and added a
     `scrollIntoView` effect so the current station is visible on load.
     Verified live: current station visible immediately, only the list
     scrolls.
  6. **Syllabus: middle column had a nested scrollbar; "+ notes" opened a
     file picker, not a note editor** — `StationDetailModal`'s checklist
     had its own `max-h-[60vh] overflow-y-auto` box nested inside the
     already-scrolling middle column; separately, every non-current item's
     "+ notes" button was literally `Attachments`' default file-upload
     trigger (correctly labeled "notes", but wired to open the OS file
     picker). Dropped the nested scroll box; added a real per-item notes
     section (a new `syllabusItemId` filter on `GET /api/notes`, mirroring
     the existing `roadmapTaskId`/`wordId` ones) using the same
     `NoteComposer`/`NoteEditor` components `TaskDetailDrawer` already
     uses for tasks, with file attachment kept as its own, separately
     labeled paperclip trigger. Verified live.
  7. **Sources: tapping a source blindly completed whichever unit
     happened to be "next," with no visibility into which lesson that
     was** — same bug on both `/plan/sources` and the Syllabus page's
     3rd column, since both render the same `SourceRow`. The data model
     already had real per-lesson data (`StudySourceUnit`, a working
     `PATCH /sources/:id/units/:unitId`) that the UI simply wasn't using.
     `SourceRow` now expands into the real per-lesson list on tap, letting
     a specific lesson be marked complete individually; a source with no
     unit data (manually added, nothing to pick from) keeps the old
     one-tap "log a session" fallback. Verified live: toggling a specific
     mid-list lesson updated that lesson only, and the activity feed
     logged it by name.

- **2026-09-05, sixth bug-fixing pass** — a second follow-up on the same
  day: Notes page filters/detail-pane/layout, a Words middle-column
  revamp per a design screenshot pointed at directly, and a live
  translation-API fallback for bilingual examples (added a new dependency
  on the user's explicit choice, reusing an existing free/unofficial
  Google Translate call already in the codebase rather than a new one).
  Verified live via screenshots against a fresh demo account plus a
  seeded dev account with real declension/conjugation/example data.
  1. **Notes: odd left padding** — same root cause as Words' identical
     report a pass earlier, plus one extra wrinkle: `Notes.tsx` had its
     *own* `lg:mx-auto lg:max-w-[1040px]` wrapper on top of `Layout.tsx`'s
     centered box, so flipping the Layout flag alone would have left it
     double-boxed. Fixed both — added `/plan/notes` to `Layout.tsx`'s
     `isEdgeToEdge`, and dropped Notes' own centering wrapper. Verified
     live: grid now starts at exactly 84px (the Rail's width).
  2. **Notes list scrollbar** — hidden via the same
     `[scrollbar-width:none] [&::-webkit-scrollbar]:hidden` pattern used
     on Words. Verified live.
  3. **Notes filters were mostly dead and double-represented content** —
     the skill-filter chips were close to useless for real usage (freeform
     notes rarely carry a skill tag), and a `notebook`-source row's
     "Grammar Notebook" badge plus its `"grammar"` skill chip
     double-represented the same content across two filter dimensions.
     Dropped the skill-filter row entirely; replaced the 3-option
     all/mine/surfaced bucket with 5 concrete, mutually-exclusive options
     mapped 1:1 onto each row's real source (All/Notes/Task Journals/
     Grammar Notebook/Source Notes) — every row has exactly one source, so
     counts are never coincidentally empty and nothing double-counts.
     Verified live: buttons show real counts ("Note 3", "Grammar Notebook
     1", etc.) matching the account's actual data.
  4. **Notebook/source-note rows opened inline instead of in the detail
     pane** — `note`-source rows already opened correctly in the real
     right-hand column; `notebook`/`unit` rows instead expanded their
     editor inline inside the same list row. Minimal-diff fix (both editor
     components were already small and self-contained, no rewrite
     needed): a `desktop` prop on the shared row component suppresses the
     inline render at desktop width only (mobile has no separate detail
     column, so it keeps the original inline behavior), and the existing
     `expanded` state (previously only used for that inline toggle) now
     also drives the same detail column `note` rows already used. No new
     state introduced. Verified live via screenshot: clicking a Grammar
     Notebook row opens its editor in the right column, list row
     unaffected.
  5. **Notes grouping** — rows are now grouped by source with section
     headers when "All" is selected (each single-source bucket is already
     homogeneous, so no grouping needed there). Verified live.
  6. **Words filter chips overflowed into the middle column** — a real
     regression from the previous pass's own change: appending a live
     count to each chip label made the row wider than its column, and
     unlike the mobile row (which already had `overflow-hidden`), the
     desktop row had neither `overflow-hidden` nor `flex-wrap`, so it
     bled into the sibling column (CSS grid doesn't clip overflowing
     children by default). Fixed with `flex-wrap`. Verified live: the row
     wraps to two lines within its own column, no bleed.
  7. **Words middle column revamped per a design screenshot the user
     pointed at directly** (`Screenshot From 2026-09-05 08-01-19.png`,
     viewed directly, not worked from memory): Declension now pairs with
     Review History (previously paired with the raw-`Word.grammar`-text
     callout from the prior pass) — Conjugation+Review History for verbs
     was already correct, unchanged. Removed `GrammarCallout.tsx`
     entirely (dead code once its usage was replaced). Added a rule-based
     "P.S."-style tip (`client/src/lib/grammarTips.ts`,
     `generateGrammarTip()`) — a small, well-known set of German-learner
     suffix/prefix rules (noun endings like -ung/-heit/-chen/-ling, verb
     separable/inseparable prefixes), deliberately conservative: a
     noun-ending rule only fires when it agrees with the word's own real
     stored genus, so it can never contradict a real exception — a
     confirming pattern-note, not a fabricated claim. Rendered inside
     `DeclensionCard`/`ConjugationCard`'s existing nested-callout slot
     (previously only used for the real `form` field). The mockup's
     related-verb conjugation bonus (showing "wohnen" alongside the noun
     "Wohnung") and its two-examples-side-by-side layout were scoped out —
     the former needs a disproportionate new word-family→verb→conjugation
     lookup path, the latter is the handoff's own placeholder data (the
     app has one real example per word, not two) — per CLAUDE.md's
     "don't fabricate" convention. Verified live via screenshot: a noun
     ("Ausbildung", die, ends in -ung) shows the tip
     ("Nouns ending in -ung are almost always die.") inside Declension,
     correctly absent for words with no matching rule or unclassified
     genus.
  8. **Bilingual examples — added a live translation fallback (user's
     explicit choice)**: coverage was a real, honest ~50% gap from
     Wiktionary/kaikki.org's own coverage limits, not a bug. Rather than
     accept that gap, added a fallback reusing `kaikki.ts`'s existing
     free/unofficial Google Translate call (already used for word-meaning
     fallback) — refactored its HTTP logic into a shared
     `googleTranslateDe()` helper, with a new `translateText()` (skips the
     single-word "did this actually translate" echo-check that doesn't
     apply to a full sentence) used both in live enrichment
     (`enrichResolved()`, when a German example exists but no sourced
     translation does) and in `backfill-example-translation.ts` (extended
     with a politeness delay + try/catch per word, matching the existing
     batch-add convention, so one transient network hiccup can't abort
     the run). Re-ran the backfill against the dev DB: went from 63/127 to
     **127/127** words with an example now having a translation. Spot-
     checked quality — fluent and accurate for every sample checked
     (one idiom translated literally rather than idiomatically, an
     inherent machine-translation limitation the user accepted alongside
     this choice).
  9. **NotesDock (Words page right column) had nothing to do** —
     drag-and-drop linking and the "+" (new note) button already worked;
     clicking an *existing* note did nothing. Added a click handler
     opening the same embedded note-editor flow the "+" button already
     used, parameterized by the real note's id instead of `"new"`.
     Verified live via screenshot: clicking "Test note" opens its full
     editor (title, body, saved timestamp, linked-word chip) in place of
     the list.
- **2026-09-05, fifth bug-fixing pass** — a smaller follow-up batch (Words
  polish, one real Syllabus gap, two reports that turned out to already be
  fixed), verified live against a fresh demo account plus a targeted check
  against a seeded word with full enrichment data (grammar/example/
  translation), not just typechecked.
  1. **Words desktop layout sat in a centered, padded box instead of
     edge-to-edge** — `Layout.tsx`'s `<main>` only gave the Dashboard route
     the edge-to-edge `lg:pr-4 lg:py-3` treatment; every other route
     (including `/words`) got a centered `mx-auto max-w-6xl px-4 py-6` box
     layered on top of the 3-column grid inside it. Extended the
     edge-to-edge branch to `/words` too (not `/plan/notes` — not reported,
     and its 2-column layout has less need for it). Verified live: the
     grid's left edge now sits at exactly 84px (the Rail's own width) —
     the list column and its active-row highlight are genuinely flush
     against the sidebar.
  2. **Visible scrollbar on the word list** — added the
     `[scrollbar-width:none] [&::-webkit-scrollbar]:hidden` pattern to
     `Vocabulary.tsx`'s list scroll container (scoped to the word list
     only). Verified live: `scrollbar-width` computes to `none` on that
     element, still scrolls via `scrollTop`.
  3. **Word class shown three times for the same word** — confirmed three
     real, overlapping renders: the header chip (`fullArtLabel`), a raw
     `word.wortart` repeat on the meta line, and a leading `(Noun)`/`(Verb)`
     tag baked into `word.meaning` itself (e.g. "Apfel" was literally
     `"(Noun) apple"`). Dropped the meta-line repeat entirely (level/lesson
     only now); added a display-only `stripLeadingPosTag()` helper
     (`wordDisplay.ts`) that strips just the *leading* tag from meaning
     wherever it's shown (`WordDetailContent.tsx`, `Vocabulary.tsx`'s list
     rows) — a later, genuinely distinguishing tag on a multi-sense word
     (e.g. "auch": `"(Adverb) also...; (Interjection) in answering..."`)
     is left alone, since that's real information, not redundant. Doesn't
     touch the stored data or the vault round-trip.
  4. **Word-detail middle column was missing a grammar-rule callout and
     bilingual examples** — `DeclensionCard`/`ConjugationCard` are
     genuinely data-driven and mutually exclusive by design (a word is
     either a noun or a verb, never both), not a bug; `ConjugationCard`
     already *is* the present-tense grid the design spec asked for. Added
     the one real missing piece: a `GrammarCallout` card driven by the
     real (if modest) `Word.grammar` field, which existed in the schema
     but was never rendered anywhere — paired beside `DeclensionCard` in a
     two-up row, with `ReviewHistoryCard` similarly paired beside
     `ConjugationCard`. **Bilingual examples were real missing data, not
     fabricated**: the global `KaikkiEntry` enrichment table already had
     `exampleTranslation` with real English translations, but `Word` only
     ever copied across the German `example` — added `exampleTranslation`
     as a proper app-only column (schema migration
     `20260905035606_add_word_example_translation`, following the exact
     `declension`/`conjugation` precedent — never part of `CardFields`/the
     vault markdown format, threaded through `enrichResolved()`,
     `vaultSync.enrichIntoVault()`, and `routes/words.ts`'s write path),
     rendered under the German example in `WordDetailContent.tsx`, and
     backfilled onto 63 existing words via a new
     `npm run backfill:example-translation` script. Found and filtered a
     real data-quality artifact along the way: 178 `KaikkiEntry` rows had
     Wiktionary's own unfilled-template placeholder
     ("(please add an English translation of this quotation)") as their
     `exampleTranslation` — added `cleanExampleTranslation()`
     (`kaikki.ts`) so that placeholder is treated as no-translation
     everywhere it's read, not displayed as if it were real content.
     Verified live against a seeded word ("Haus") with full data: header
     shows a single "das" tag, DECLENSION and GRAMMAR cards render side by
     side, IN A SENTENCE shows both the German example and its English
     translation beneath it, REVIEW HISTORY still renders on its own.
  5. **Filter chips had no per-chip count** — `Vocabulary.tsx`'s
     all/der/die/das/verbs chips now show a live count computed from the
     already-loaded word list (e.g. "der (1)"), no new query. Verified
     live.
  6. **Notes column had no way to create a new note** — drag-and-drop
     (word → existing note) was already fully working; added a "+" button
     to `NotesDock.tsx`'s header that opens the same embedded
     `NoteEditorContent({id: "new", embedded: true})` flow the rest of the
     app already uses, in place of the note list. Verified live.
  7. **Syllabus had no way to reach Sources at `md` width** — real,
     confirmed gap (the page only ever had an `lg:hidden` mobile/md block
     and a separate `lg:`-only desktop block, no md-specific affordance).
     Added a small "syllabus"/"sources" segmented toggle, visible only at
     md (`hidden md:flex lg:hidden`), that swaps the content column to a
     Sources list reusing `SourceRow` from `Sources.tsx` — the same
     component lg's own 3rd column already renders. Verified live at
     768px.
  8. **Two reports investigated and found already correct — no code
     change made:**
     - *Plan/Roadmap "Week" tab "still shows the old flat pattern"*: the
       accordion rebuild from the 2026-09-04 pass is genuinely live —
       confirmed both in source (`git diff` against that commit was empty)
       and by actually toggling to Week view live, which showed the
       "kept"/"planned" collapsed-row wording, the "Today" tag, and the
       "Open in syllabus →" link exactly as designed. The reported
       behavior (a horizontal day-strip of pills, clicking a day swaps a
       flat single-column checklist below) maps exactly onto **Day
       view's** own `WeekStrip` component instead — most likely the two
       views got crossed while testing, or a stale cache/tab predated the
       09-04 fix.
     - *Sidebar "Sources" link shows Syllabus instead*: `Rail.tsx`'s
       Sources nav item correctly points to `/plan/sources`, which
       correctly routes to the real `Sources` component (confirmed
       already fixed in the 09-04 pass, zero remaining references to
       `SyllabusSourcesDesktop` in `Sources.tsx`). Live click-through
       confirmed the sidebar's Sources icon navigates to `/plan/sources`
       and renders the real Saved Links section. (The icon-only rail
       button has no visible text — only a `title` tooltip — which is
       likely why a first glance made it hard to tell apart from
       Syllabus's own icon before actually clicking it.)
- **2026-09-04, fourth bug-fixing pass** — the full backlog logged this
  session (Dashboard, Words, Plan, Syllabus, Notes, plus a full sm/md/lg
  breakpoint audit), cleared in one sitting. Verified live against a fresh
  demo account (Playwright + `/api/auth/demo-login`), not just typechecked —
  see specific verification notes per item below.
  1. **Shared root cause behind two "whole page scrolls instead of one
     column" reports (Words, Notes)** — `Layout.tsx`'s `<main>` only gave
     the Dashboard route a bounded `lg:h-dvh lg:min-h-[760px]` height; every
     other route got `mx-auto max-w-6xl px-4 py-6` with no height cap, so
     Words'/Notes' own correctly-written `overflow-y-auto` list columns had
     no bounded ancestor to actually overflow against. Extended the height
     bound to also cover `/words` and `/plan/notes`. Verified live: the
     Words list column's `scrollHeight` (1464px) genuinely exceeds its
     `clientHeight` (724px) and accepts `scrollTop` while `window.scrollY`
     stays 0.
  2. **Words desktop columns** — `Vocabulary.tsx`'s fixed
     `grid-cols-[300px_1fr_300px]` became
     `grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)]` — verified live
     as exactly 253px/506px/253px (a true 1:2:1). Gender badges gained a
     per-article tinted background (`chipBg()` in `wordDisplay.ts`, reusing
     the already-defined-but-unused `--color-genus-*-bg` tokens) — verified
     live: der badge `rgba(145,132,217,.2)`, die badge `rgba(199,150,180,.19)`,
     non-genus words keep the neutral `rgba(233,233,237,.08)`.
  2. **Dashboard**: wired the decorative task checkbox to the real
     `api.toggleRoadmapTask` mutation (same one `Plan.tsx`/`TaskDetailDrawer`
     already use); made "Sources in play" rows navigate to `/plan/sources`;
     added the desktop header's missing streak badge; added a clock icon
     next to every "estimated time" display; replaced the bespoke
     boilerplate task-detail `BottomSheet` (hardcoded "if you skip → rolls
     into your backlog" for every task) with real syllabus context
     (`liveNextTask.syllabusItem`) looked up from the already-fetched full
     task list — no new import needed (an earlier attempt to reuse
     `TaskDetailDrawer` directly regressed the eagerly-bundled Dashboard
     chunk by ~30KB gzip regardless of `React.lazy`/manual dynamic import;
     reverted in favor of this lighter fix, verified back to baseline).
     Consolidated the **3-way streak mismatch** (`dashboard.ts`'s header
     badge secretly used a second, review-only hand-rolled streak algorithm
     while `learning.streak`/`progress.kpis.streak` used a different
     activity set entirely, excluding reviews) onto one
     `computeDayStreak(learningTimestamps)` call that now includes review
     activity everywhere it's used — verified live the header reads the
     same number after completing a task. Relabeled the 7-day widget
     "7-day activity" (it's a plain per-day minutes heatmap with no
     streak/gap logic, not a real streak). Fixed the real
     over-counting bug behind "465 minutes logged in a day": a demo
     account was found with **1439 minutes in a single day** (near 24h) —
     `useActivityHeartbeat.ts` pinged purely on tab visibility with zero
     idle detection, so a visible-but-abandoned tab clustered into one
     giant session. Added real input-activity tracking (mousemove/keydown/
     scroll/touchstart) with a 5-minute idle threshold, comfortably under
     `session.ts`'s 10-minute session-gap so an idle tab now reliably
     breaks the session. Historical `DailyActiveMinutes` rows are not
     retroactively corrected (real user data, left as-is). Verified "Writing
     52% vs 4%" was **not** a display/taxonomy bug as first suspected — the
     two screens were computing genuinely different metrics
     (`dashboard.ts`'s self-test *accuracy* vs. `roadmap.ts`'s roadmap-task
     *completion rate*, both mislabeled as the same "skill %"). Added the
     same accuracy-based `skillPerformance` (scoped to Stats' selected
     period) to the `learningProgress` endpoint and switched Stats'
     `SkillProgressGauges` to read it, so "weakest skill" now means the same
     thing on both screens. Confirmed the garbled "plesnte" display name is
     real, intentionally-entered account data (`User.name`, no seed script
     produces it) — not a rendering bug, no fix applied.
  3. **Plan page** — Day view's task-detail modal
     (`TaskDetailDrawer.tsx`) was two bespoke hand-rolled shells (a
     right-anchored slide-over at lg, a colored-blur centered card below
     lg), predating the `BottomSheet` primitive; rebuilt on `BottomSheet`
     (plain dark scrim, no blur, no duplicated focus-trap code). The
     duration dial (`DurationPicker`, already a real custom dial) is now
     shown directly instead of hidden behind a toggle-to-reveal step, with
     its save debounced (drag fires `onChange` continuously) instead of
     only committing on toggle-close. Week view: the "Week X of Y" and
     "late across the plan" tiles now sit side by side (`flex gap-3`,
     falling back to full-width when the late tile is absent); the
     planned/actual/days-left row became 3 separate icon-labeled,
     center-aligned tiles instead of one bare `grid-cols-3` of stacked
     text. Rebuilt `WeekOverview` into the literal handoff's vertical
     agenda calendar: today auto-expands (gradient card, gradient date
     chip, "Today" tag) with its full task list; every other day collapses
     to a one-line date-chip + summary row, tap-to-expand (accordion — only
     one day open at a time) — verified live by expanding a collapsed day
     with no console errors.
  4. **Syllabus** — `StationNode`'s "current" node now uses the spec's
     `linear-gradient(150deg,#a99dfa,#9184d9)` fill instead of flat
     `#9184d9`; node size adjusted from a uniform 28px to 26px (the spec's
     sm size; a literal sm/lg split wasn't attempted — a 2px cosmetic
     delta, and the connecting-line's `left:13` position actually centers
     more precisely under a 26px node than the old 28px one). The
     duplicate "In progress"/"you are here" tag was judged not worth adding
     since the existing "you are here" caption already conveys it.
  5. **Notes page** — the always-0 count badge read `data.notes.length`
     (real `Note` rows only); changed to `rows.length` (everything actually
     rendered, including Grammar Notebook/source-unit entries) — verified
     live showing "4 notes · 2 linked to words" on a seeded account. Bucket
     labels clarified ("my notes only" / "from syllabus & sources") — the
     underlying filter logic was already correct; the "nothing renders"
     report was a UX-labeling gap (being on the "mine" bucket, which by
     design excludes non-`Note` sources), not a data bug. Per-source badge
     colors (`SOURCE_BADGE`) added so a `Note` and a `Grammar Notebook`
     entry with similar content don't read as an accidental duplicate at a
     glance — confirmed the reported duplicate "wäre, hätte, würde,
     könnte" entry is two genuinely separate DB rows (one freeform `Note`,
     one `SyllabusItem`-scoped notebook entry) from two independent
     note-taking features, not a query/render bug to de-dup. Added a
     Read/Edit view-mode toggle (`MinimalTiptap`'s `editable` prop, wired
     through `editor.setEditable()` since Tiptap's option isn't reactive) —
     existing notes open in a calm read-only view by default, a new note
     opens straight into edit mode; not a full Obsidian clone, a scoped
     reading/editing split plus the toolbar hidden in read mode. The
     master-detail layout report ("editor not opening on the right") turned
     out to already be correct in code — item 1's height fix was the actual
     gap (the list's own scroll never engaged for the same reason as
     Words').
  6. **Breakpoint audit** — confirmed the app is genuinely a 2-layout
     system (`lg:` sidebar shell vs. an identical md/sm bottom-tab shell,
     no intermediate md-specific nav). Two real bugs fixed:
     **`/plan/sources` was functionally broken at `lg`** — it delegated to
     the same shared `SyllabusSourcesDesktop` component `/plan/syllabus`
     uses, whose 3rd column only ever reused `SourceRow`, never the
     `ActivityFeed`/`SavedLinksSection` that make Sources a real page — so
     both routes rendered pixel-identical screens and the Activity log +
     Saved Links were unreachable at desktop width. Gave `Sources.tsx` its
     own real 2-column `lg:` layout (list+filters+progress on the left,
     Activity + Saved Links on the right) instead of delegating — verified
     live both sections now render at 1440px. **`/plan/notes` had no
     reachable entry point at md/sm** — the only nav path was the
     `lg:`-gated sidebar, and the sm-only capture FAB only opens a blank
     new note, never the list. Added a "Notes" entry to `Plan.tsx`'s
     existing Syllabus/Tests CTA row, gated `lg:hidden` (revisiting a prior
     "redundant with its own rail tab" decision, since that reasoning only
     held at `lg`) — verified live at 768px, clicking it navigates to
     `/plan/notes`. Everything else the audit flagged (Today's
     desktop-only Chapter Progress/Sources-in-Play/Applications
     tile/7-day-streak widget, Words' inline 3-column split vs. md/sm's
     full-page detail) was confirmed intentional per the original Nocturne
     handoff's own mobile/desktop density difference — not bugs, no fix
     applied. The 3-way streak mismatch this audit re-surfaced is the same
     one fixed under Dashboard above.
- **2026-09-03, third bug-fixing pass** — 5 items, cleared in one sitting:
  1. **Dashboard desktop left column flush against the rail** —
     `Layout.tsx`'s `<main>` gives the dashboard route exactly
     `lg:pl-[84px]`, the rail's bare width with zero added breathing room
     (every other route gets extra clearance from its own
     `mx-auto max-w-6xl px-4`). Fixed by adding `lg:pl-4` to
     `Dashboard.tsx`'s own desktop wrapper, matching the `lg:pr-4` it
     already gets on the right — targeted to the dashboard route only,
     `Layout.tsx`'s shared rail clearance untouched for every other page.
  2. **Notes FAB (`CaptureFab.tsx`) now sm-only** — it had zero
     breakpoint-based visibility (only a `lg:bottom-[18px]` repositioning,
     not a hide), rendering at every width. Added `md:hidden`; verified
     live it's gone at 768px+ and still present/working at 375px.
  3. **Words page desktop columns — Dashboard-style grid, no dividers** —
     `Vocabulary.tsx`'s 3-column desktop layout was `flex` with zero gap,
     separated only by two hairline `border-r` dividers, unlike
     `Dashboard.tsx`'s own `grid-cols-[…]` + `gap-5` desktop layout with no
     borders at all. Converted to the same grid+gap pattern, removed both
     dividers. (The "remove the three dots" part of this ask was already
     done in the prior pass — confirmed live that `WordDetailContent.tsx`'s
     `DotsThree` button only ever renders in the mobile, non-embedded
     branch.)
  4. **Syllabus desktop — same grid/divider fix** —
     `SyllabusSourcesDesktop.tsx` had the exact same shape of gap as the
     Words page (`flex gap-0` + `border-r` hairlines instead of fixed
     column widths + spacing), flagged again via a fresh Claude Design
     comparison screenshot annotated "cramped and flat." Same fix: explicit
     `grid-cols-[340px_1fr_300px] gap-5`, dividers removed.
  5. **Notes — real `lg:` desktop list, master-detail instead of a modal**
     — the biggest item. The original ask wanted the note editor to open
     as a centered modal at md/lg (instead of its current full-page route)
     plus a new desktop Notes list (today `Notes.tsx`'s `lg:` block is just
     the mobile column re-centered in a bordered card, not a real desktop
     layout). Mid-planning, the user simplified this: at `lg`, open the
     editor *next to* the list instead of in a modal — avoids needing
     anything like React Router's background-location pattern (which would
     have touched every global call site that pushes to
     `/plan/notes/edit/*` — `CaptureFab.tsx`, `CommandPalette.tsx`,
     `SelfTestDone.tsx`). Built as master-detail instead, the same proven
     pattern `Vocabulary.tsx`/`WordDetailContent`'s `embedded` mode and
     `SyllabusSourcesDesktop.tsx` already use: `NoteEditor.tsx` split into
     an exported `NoteEditorContent({ id, embedded, onClose, onCreated })`
     (mirroring `WordDetailContent`'s shape, self-contained data fetching)
     plus a thin routed wrapper for sm/md, completely unchanged there; a
     new shared `NoteRow` component (avoids duplicating a fairly complex
     row template between the mobile and new desktop lists); `Notes.tsx`
     gained a real `hidden lg:flex` desktop block (list + detail column,
     `selectedNoteId` local state instead of navigation, following
     `Plan.tsx`'s two-separate-blocks convention) with the real existing
     filters (bucket + the real 9-skill chip row — the reference's literal
     "Grammar/Mistakes/Everyday" categories don't exist in the data model,
     so per an explicit user decision this reuses what's real instead of
     fabricating a category) and the accent-tinted card treatment for
     linked-to-word notes (real `note.wordId`, not new data). None of the
     4 global call sites needed to change — they still `push()` to the
     route, correct when the user isn't already on the Notes page.
     A real, order-of-operations bug was caught live and fixed: creating a
     note inline called `onCreated(id)` to move selection onto the new
     note immediately, but `invalidateQueries` doesn't resolve
     synchronously — the freshly-remounted detail pane's very first render
     found the new note not yet in the refetched list, and its
     `title`/`body` `useState` locked in `""` from that transient render
     (a lazy initializer only runs once per mount, so it never caught up
     once the list *did* refetch a moment later) — reproduced via a debug
     script that queried the API directly and confirmed the save itself
     was correct (title stored fine server-side) while the open editor
     showed it empty. Fixed by `await`-ing the invalidation before firing
     `onCreated`, so the remount's first render already has real data.
     Verified end-to-end live: select/switch/create/delete a note inline
     with no URL change at `lg`, sm/md's routed editor and all 4 global
     call sites unchanged, no console errors at 375/1440px.
- **2026-09-02, second bug-fixing pass** — the 4 items open after the first
  pass, cleared in one sitting:
  1. **Words page desktop 3-dot actions modal removed** —
     `client/src/pages/words/WordDetailContent.tsx`'s `embedded` header
     unconditionally rendered a `DotsThree` button opening a `BottomSheet`
     with flag/delete rows. Per an explicit user decision, flag-as-problem-
     word is dropped from desktop entirely (still on mobile's full action
     sheet, untouched); the dots button is replaced with a single icon-only
     delete button using a native `confirm()`, matching the established
     icon-only pattern already used in `NoteEditor.tsx`'s own delete button
     and `Sources.tsx`'s bare-icon remove row — no custom modal on desktop
     at all now.
  2. **Plan page rebuilt to match the reference layout** —
     `client/src/pages/plan/Plan.tsx`: merged the Day/Week toggle and the
     CTA row into one header row; per an explicit user decision, kept
     Syllabus + Tests (dropped Sources — redundant with Syllabus, same
     page — and Notes — redundant with its own rail tab; dropping Tests
     would have reintroduced a discoverability gap a prior fix deliberately
     closed); removed the standalone date-jump input (day-selection moved
     onto the strip itself instead); made `WeekStrip`'s cells real buttons
     wired to the already-fetched `roadmapDay(date)`/`selectedDate` state
     (previously only reachable via the removed date-input); added an
     overdue-day visual using the `status` field the strip already received
     but never rendered; moved the day-strip out of the 2-column desktop
     grid into its own full-width row above a new tasks/chapter-progress
     grid below it. Two real bugs surfaced by actually clicking through
     this live: `WeekStrip`'s `d.date` is a full UTC-midnight ISO string
     (not the plain `YYYY-MM-DD` `selectedDate`/`roadmapDay()` expect),
     which silently broke both the picked-day title and the day fetch until
     sliced; and "today" must be read from the server's own
     `status === "today"`, not a client-computed date-string match — the
     roadmap's notion of "today" (a seeded/demo account especially) doesn't
     necessarily track the browser's wall-clock date, and comparing against
     it originally mis-highlighted the wrong cell.
  3. **Command palette regrouped into Words / Jump to / Actions / Notes** —
     `client/src/components/CommandPalette.tsx`'s existing word/note search
     and quick-links were flattened into one undifferentiated list; now
     grouped under labeled sections, word rows got a genus/wortart chip
     (`chipLabel`/`chipColor`, reused from `Vocabulary.tsx`), and two new
     Actions rows ("Add as a new word" opens `AddWordsDialog` prefilled;
     "New note tagged ..." reuses `Note.contextTag`, the same mechanism
     `CaptureFab.tsx` already uses) were added. Per an explicit user
     decision, also built the fuller reference: a contextual "Syllabus —
     Chapter N" jump target (the top word match's themenfeld fuzzy-matched
     against the active level's stations via `bestMatchingStation`, reused
     from `Dashboard.tsx`'s identical week-theme pairing) wired into both
     `Syllabus.tsx` and the actual `lg:` rendering path,
     `SyllabusSourcesDesktop.tsx` (a separate component with its own
     station-selection state — missing this one initially meant the deep
     link silently landed on the wrong station at desktop widths); and a
     global "G then a letter" chord nav (`Layout.tsx`, new `QUICK_LINKS`
     registry in `lib/navDestinations.ts` shared by both the palette's
     legend and the listener), guarded to no-op while typing in any
     input/textarea/contenteditable so it can't hijack normal typing
     anywhere in the app. Two real bugs surfaced building this: the
     `hasResults` check didn't account for the Actions section (which
     always has content once there's a query), so an unmatched query
     showed "No matches" and silently hid the very actions meant to handle
     that case; and `AddWordsDialog`'s textarea used a static `autoFocus`
     prop, which fires at real DOM mount regardless of its `open` prop —
     harmless while it only backed the Words page's own always-mounted
     instance, but the palette now mounts it app-wide via `Layout.tsx`,
     which would have silently stolen page focus on every single page
     load; fixed by focusing via a ref inside the existing reset-on-open
     effect instead.
  4. **BottomSheet is a centered dialog at md/lg, slide-up sheet stays
     mobile-only** — `components/ui/BottomSheet.tsx` had no responsive
     branching at all. Rather than the rest of the app's usual "two
     separate `lg:hidden`/`hidden lg:flex` blocks" pattern for breakpoint
     differences, this needed one shared wrapper (a `useIsDesktop()`
     matchMedia hook) instead — BottomSheet's `children` often carry real
     caller state/refs (e.g. `AddWordsDialog`'s focus-on-open textarea),
     and rendering `children` twice would mount two independent copies
     fighting over the same ref. Centered variant: scale/fade instead of
     slide-up, full corner radius instead of top-only, a real `md:max-h-
     [85vh]` scroll boundary, and an explicit close `X` (the drag handle
     doesn't make sense centered, and several consumers like
     `WordFamilySheet` had no close control of their own besides the
     scrim). One real bug caught live: the closed-but-still-centered sheet
     needed an explicit `pointerEvents: "none"` — unlike mobile's off-
     screen slide (which naturally can't overlap anything while closed),
     the desktop variant stays in its centered position at `opacity: 0`,
     which would otherwise sit there invisible but still clickable-through,
     right on top of whatever's underneath. Verified against a short
     actions-style sheet (`ProfileSheet`), the form-heavy `AddWordsDialog`,
     and the list-content `WordFamilySheet`, at 375/820/1440px. Also fixed
     a real, unrelated bug surfaced by finally exercising `WordFamilySheet`
     live for the first time this session: its family-member rows keyed on
     `m.headword` alone, which isn't guaranteed unique — the DErivBase
     lookup can return the same headword twice within one tier — now keyed
     on `` `${m.headword}-${i}` ``.
- **2026-09-02, bug-fixing pass** — the full open backlog from this pass (7
  items) cleared in one sitting, now that all 20 Nocturne phases are shipped:
  1. **Dashboard congestion/clipping/uneven spacing** (reported with
     screenshots — positioning "congested and getting snipped from left
     side," inconsistent spacing between blocks) —
     `client/src/components/Layout.tsx`'s `<main>` and `Dashboard.tsx`'s
     mobile block both applied padding to the same edge (`main`'s
     `px-4 py-4` cancelled via `-mx-4 -my-4`, a fragile assumption baked
     into two files at once) — real risk of drift/clipping if either
     side's padding ever changed independently. Fixed by having
     `Dashboard` own 100% of its own edge padding at both breakpoints and
     giving it zero padding from `main` instead of fighting over the same
     box. Verified with live 375px/1440px screenshots — no clipping, no
     inconsistent gaps introduced.
  2. **Dashboard "Mastery ›" unclickable** (tab-bar occlusion) — same
     `Layout.tsx`/`Dashboard.tsx` pair. Root cause confirmed: the mobile
     block's `min-h-[calc(100dvh-40px)]` never subtracted the fixed tab
     bar's own `~88px + safe-area` reservation, so the `mt-auto`-pinned
     footer could land behind it. Fixed by extending the `min-h` calc to
     also subtract that reservation (Dashboard's "must not scroll" design
     requirement is preserved — no scrolling added, just corrected height
     math). Verified with a real Playwright click: 47px clearance from the
     tab bar, click succeeds and navigates to `/stats`.
  3. **Vocabulary/review dial number-label overlap**
     (`client/src/components/ReviewDial.tsx`) — reported as "still not
     perfect and getting overlapped with number & subtitle." The
     digit-count → font-size tier map was non-monotonic (3-digit counts
     rendered *larger* than 2-digit ones: 48px vs 40px), reproducing the
     overflow a prior fix targeted. Fixed with a correctly monotonic
     4-tier map (1/2/3/4+ digits) and tightened label-line margins for
     safety margin at every tier.
  4. **Note Editor mismatch vs. the Claude Design handoff**
     (`client/src/pages/plan/NoteEditor.tsx`,
     `client/src/components/notes/MinimalTiptap.tsx`) — diagnosed against
     `German Companion App.dc.html`'s `sNoteEdit` block: (a)
     `MinimalTiptap.tsx` still imported `lucide-react` icons, never
     reskinned — swapped to Phosphor; (b) the toolbar was split into two
     rows (MinimalTiptap's own row directly under the body, word count
     separately pinned at the bottom) instead of the handoff's single
     bottom row — split `MinimalTiptap` into a flush, toolbar-less editor
     plus a shared `MinimalTiptapToolbar` (icons + word count together),
     now rendered at the real bottom position below the tag row; the same
     toolbar change was threaded through `NoteComposer.tsx` and the older
     `components/notes/NoteEditor.tsx` (both also use `MinimalTiptap`) to
     avoid silently dropping bold/italic/list there; (c) the body's padded
     `bg-paper` card wrapper was stripped for the handoff's fully flush
     textarea; (d) the handoff's generic "+ Tag" chip is deliberately
     *not* built — `Note` has no freeform-tags field, only
     `skill`/`wordId`/`contextTag` — now documented in the file's own
     comment instead of silently missing.
  5. **Jobs' click-through detail view still pre-Nocturne** —
     `ApplicationDetailContent.tsx`/`ApplicationDetailSheet.tsx` still
     imported `lucide-react` icons (`Check`, `Trash2`, `ChevronLeft`,
     `MoreHorizontal`) and used a "📄" emoji in place of an icon; swapped to
     Phosphor (`Check`, `Trash`, `FileText`, `CaretLeft`, `DotsThree`).
     Turned out the *structural* gap was smaller than first scoped: these
     files already share `shared.tsx`'s `Field`/`inputCls`/`DebouncedInput`
     and the `Button` component with `NewApplicationModal.tsx` (the user's
     named design reference), and the app's semantic `bg-brand-*`/`ink-*`
     tokens already resolve to real Nocturne dark values app-wide since the
     token swap — so no new UI needed inventing, just the icon-library
     cleanup. Kept the centered `Modal` shell (matching the reference),
     not `BottomSheet`.
  6. **Desktop Jobs had no CV-management entry point** —
     `client/src/pages/job-search/CvShelfMobile.tsx` (already real,
     already Nocturne-styled, only rendered in the `lg:hidden` block) was
     not viewport-conditioned itself; renamed to `CvShelf.tsx` and
     rendered in both the mobile and desktop blocks of
     `job-search/index.tsx`. No new logic — straight reuse of the existing
     `AddCvModal` flow.
  7. **Review session had no desktop (`lg:`) layout** — the largest item.
     Per an explicit user decision, scaled the ultrawide 5-pane concept
     from `German Companion Desktop.dc.html` id="1c" down to a real 1440px
     `lg:` layout in `client/src/pages/review/ReviewSession.tsx`: a queue
     pane (`ReviewQueuePane.tsx`, real remaining-queue order + graded-so-far
     breakdown), the existing flip-card/grade-row logic reused as-is at a
     larger size, a dictionary-entry pane that's a straight reuse of
     `WordDetailContent`'s existing `embedded` mode (declension, review
     history, word family — zero new dictionary UI needed), and a notes
     pane (`ReviewNotesPane.tsx`, a `NoteComposer` pre-linked to the current
     word via a new `wordId` prop, plus that word's earlier notes). Also
     fixed a `Layout.tsx` bug surfaced while building this: transient
     routes (`/review`, `/exam-take`, `/plan/notes/edit/*`,
     `/plan/self-tests/run`) were still being capped at `<main>`'s
     `max-w-6xl`, contradicting the documented "transient screens own the
     full viewport" intent and blocking a true full-width desktop layout —
     fixed, which also required removing the now-stale `-mx-4 -my-4`
     escape hatch from `ExamRunner.tsx`, `SelfTestRunner.tsx`, `MCQ.tsx`,
     and `FillInBlank.tsx` (main now gives transient routes zero padding
     instead of `px-4 py-6`, so the old cancellation was over-subtracting).
     A `Layout.tsx` `lg:px-4`/`lg:pl-[84px]` tailwind-merge conflict (same
     class group, later one silently wins) was also caught and fixed during
     this pass — it briefly broke the Dashboard desktop layout's rail
     clearance. All of the above verified end-to-end with real Playwright
     runs: flip → grade → queue advances → dictionary pane updates → note
     created and linked → session-done screen, at both 375px and 1440px,
     no console errors.
- **Phase 9** — `ReviewHistoryCard`'s "Next review" line showed "in NaN days
  · Invalid Date". `Word.srDue` comes over the wire as a full UTC-midnight
  ISO string, not the pre-formatted `YYYY-MM-DD` some other date fields get
  server-side; a local-midnight string-concat trick that works for those
  fields silently produced a malformed date here. Fixed with the same
  UTC-getter pattern `server/src/services/reminders.ts`'s `daysUntil()`
  already uses.
- **Phase 10** — Session Done's "drill" button on the flagged slipping word
  (`push("/review", {state}) `while already on `/review`) did nothing
  visible; React Router doesn't remount a route just because
  `location.state` changes on an unchanged pathname, so the exhausted
  session's state kept serving. Fixed by keying the route's inner component
  on `location.key`.
- **Phase 11** — Plan's progress bar showed roadmap-wide totals ("24 of
  893") instead of today's; `GET /api/learning/roadmap/today`'s
  `overview.tasksDone/tasksTotal` turned out to be plan-wide fields, not
  today's, despite living inside a "today" response. Fixed to derive
  today's count from `today.tasks` directly.
- **Phase 11** — a real, pre-existing gap (not this session's bug, but
  fixed while touching the same route): bureaucracy-skill roadmap tasks
  were filtered out of the visible task list (used to surface on the
  since-removed Checklist page) while still counting toward progress
  stats — invisible-but-counted tasks with no UI to ever complete them.
  Filter removed.
- **Phase 12** — Exam Gate's "Start exam" button was unclickable, occluded
  by the fixed tab bar (see the open Dashboard bug above — same root
  cause, this instance got the actual fix: made the screen scrollable with
  real bottom clearance instead of trusting the `min-h` arithmetic).
- **Phase 12** — `TestDone.tsx`'s "level unlocked" reward card showed "is
  now open" with no level name. `NEXT_LEVEL` already maps to a
  ready-to-display label ("A2"), but the reward card wrapped that result
  in `LEVEL_LABELS[...]` again, looking up `LEVEL_LABELS["A2"]` against a
  map keyed by lowercase `"a1"/"a2"/"b1"` and silently getting `undefined`.
  Fixed by using the value directly.
- **Phase 14** — no persistent CTA anywhere reached `/plan/self-tests`; the
  handoff's own literal entry point (Session Done's "Take a test" button,
  `ReviewSession.tsx` → `SessionDone.tsx`) was already correctly wired, but
  that's only reachable after finishing a review session, and Plan's
  Syllabus/Sources/Notes row never had a fourth entry for it — a real
  discoverability gap, even though it matched the handoff's literal
  3-button row. Fixed by adding a "Tests" entry (`ListChecks` icon) to
  that row in `client/src/pages/plan/Plan.tsx`, a deliberate small
  deviation from literal fidelity for the sake of the feature being
  reachable at all.
- **Phase 11 / stale by 2026-09-01** — the former open item "`/plan/self-tests`
  renders with a light card on the dark page" (`SelfTestsPage.tsx`) turned
  out to be resolved by the Phase 12-19 squash commit: that file no longer
  exists, replaced by `client/src/pages/plan/SelfTests.tsx`/
  `SelfTestRunner.tsx`/`SelfTestDone.tsx`, both fully Nocturne-styled.
  Confirmed by checking the file no longer exists before removing the entry,
  not just assuming it shipped alongside the rest.

- **2026-09-01, user's post-desktop-pass testing pass** — 6 items reported
  after driving the live app (not screenshots): (1) Dashboard's review dial
  showed the due-count number overlapping the ring — confirmed a real,
  breakpoint-independent bug: `ReviewDial.tsx`'s center number used a fixed
  56px font with no width accommodation, so any 2-3 digit due count
  overflowed the ring's ~103px usable diameter on mobile or desktop alike.
  Fixed with a digit-count-based font-size step-down using the existing
  `--text-display`/`--text-display-lg`/`--text-display-xl` tokens. (2)
  Dashboard's 3 columns got real content additions: a 7-day streak strip in
  column 1 (reuses `learningProgress(30d)`'s `streakGrid`, same query Stats
  already fetches), the "Next in your plan" card's description shown
  inline instead of requiring a click at `lg:`, a "+ Add task" control, a
  "keep going" pull-forward flow once today's plan is done, a
  "Chapter progress" tile in column 3 (reuses `Plan.tsx`'s
  `ChapterProgressCard`, now hoisted to `planShared.tsx`), and `Applications`
  pinned to the literal column bottom; the redundant "Capture note" button
  in Dashboard's desktop header (duplicating the global `CaptureFab`) was
  removed. (3) The "keep studying past today" ask turned out to need far
  less new backend than it sounded — the full 182-day plan is already
  materialized at activation (`roadmap-generator.ts`), so "out of tasks"
  only meant today's *view* was empty; added one new route,
  `POST /roadmap/pull-forward`, mirroring the existing backlog
  pull-into-today/spread routes' transaction shape (just reaching into
  future days instead of the backlog) — completing a pulled-forward task
  logs real time exactly like any other task, no new time-tracking model.
  (4) Words' desktop layout gained the 3rd "Notes" column from the original
  handoff (confirmed via the literal handoff screenshot the user attached)
  that a prior phase had deliberately deferred — `NotesDock.tsx`, using the
  already-real `Note.wordId` relation and `updateNote({wordId})`; word rows
  are now draggable and dropped directly onto a note card to link them (one
  adaptation from the literal "drop onto the actively-typed note" — no
  reusable embedded composer existed to put there, so each note card in the
  list is its own drop target instead, same real capability). Added a real
  `Word.starred` column + migration (distinct from the existing `leech`
  "problem word" flag) and promoted Star/Family/Drill to a header row on
  desktop, kept as footer+overflow-sheet on mobile. (5) Plan's "switch to
  any date" turned out to need no backend work at all —
  `GET /roadmap/day/:date` and `GET /roadmap/calendar` already existed;
  added a date-input control to `PlanHeader` for Day view, normalizing
  `roadmapToday`/`roadmapDay(date)`'s two different response shapes to one
  `{date, tasks}` shape so the rest of the page doesn't care which it's
  looking at; today-only actions (add task, keep-going, tomorrow preview)
  hide themselves when viewing another date. (6) Syllabus's station-detail
  panel was confirmed rendering as a sibling *after* the whole station list
  instead of inline at the clicked station — `StationDetailModal` was never
  a positioned overlay, just a plain div wherever its call site placed it;
  fixed by interleaving it into the `stations.map()` loop right after the
  clicked node. The desktop pane was rebuilt into a real 3rd
  roadmap/detail/sources layout (`SyllabusSourcesDesktop.tsx`), level
  switching unlocked for read-only preview of locked levels, and Sources
  ranked by a new `rankSourcesForStation()` word-overlap heuristic
  (`StudySource` has no theme field to match exactly, confirmed against
  schema.prisma — same honest-best-effort approach `bestMatchingStation()`
  already uses elsewhere). All 6 verified working end-to-end in a real
  browser (Playwright against the demo account), not just typechecked.
