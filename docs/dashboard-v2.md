# Dashboard v2 ("Calm")

The new dashboard lives at `/v2` in `apps/web`, next to the classic one, until
switch day. The design is the Calm prototype in
`design-prototypes/dashboard-ux-2026-12-04/04-calm/`; the build plan, URL map,
backend gaps and phases are in [plans/dashboard-v2.md](plans/dashboard-v2.md).

## Who can open it

Only allow-listed accounts. `apps/web` reads the `DASHBOARD_V2_ALLOWLIST`
Worker secret (Clerk user IDs and/or emails, comma- or whitespace-separated)
and returns `dashboardV2: true|false` from `GET /api/me`
(`src/lib/dashboard-v2-access.ts`). Unset means nobody.

- `/v2/*` renders `DashboardV2Route`, which sends anyone without
  `dashboardV2` to `/dashboard` before the v2 code is downloaded.
- Allow-listed accounts see "Try the new dashboard" in the classic sidebar and
  "Classic" in the v2 rail.
- The flag only picks the UI. Every API the v2 pages call is authorized per
  request exactly as for classic.

```sh
cd apps/web && wrangler secret put DASHBOARD_V2_ALLOWLIST   # e.g. user_2abc,ada@example.com
```

Locally, add the same key to `apps/web/.dev.vars`.

## How the code is laid out

- `src/v2/` holds everything: `V2App.tsx` (routes, relative to `/v2/*`),
  `shell/` (rail, scope switcher, popover, shared context and toasts),
  `pages/`, `data/` (loading hooks) and `lib/` (small helpers).
- **One-way imports.** v2 may import classic API functions, types and stores
  (`@/lib/api`, `@/stores/user-store`). Classic code never imports from
  `src/v2`; the only reference is the `lazy()` import in
  `components/auth/DashboardV2Route.tsx`.
- **One lazy chunk.** The build emits `V2App-*.js` and `V2App-*.css`; the
  classic `index-*` bundle contains no v2 code or CSS. Check after a build:
  `grep -c "What do you want to write about" dist/client/assets/index-*.js`
  should print 0.
- **Scoped styles.** `src/v2/v2.css` hangs every rule off `.v2` (keyframes are
  prefixed `v2-`). Once the chunk's CSS loads it stays in the page after the
  user goes back to classic, so an unscoped rule would restyle classic.
  `src/styles.css` also has `@source not "./v2"`, so Tailwind never turns
  words in v2 files into extra classic utilities (without it the classic CSS
  changed when v2 was added). The
  fonts (Geist, Literata, Bricolage Grotesque) are self-hosted in
  `public/fonts/v2/`.
- **Links.** Every v2 link goes through `v2Path()` in `src/v2/paths.ts`
  (`V2_BASE = '/v2'`). `destinations` in the same file says where a story, idea
  or blog opens until its v2 screen exists (classic pages today); each later
  phase repoints one entry.
- **Scope.** "All blogs" or one blog, remembered per user in `localStorage`
  (`hotmetal:v2:scope:<userId>`). Blogs have no stored colour, so
  `assignBlogColors()` (`src/v2/lib/blog-color.ts`) gives each one a colour
  from its ID, stepping to the next free colour so a writer's blogs never
  share one; blogs are placed oldest first, so a new blog never recolours an
  older one.

## Status

Phase 1 (shell) is built: the rail with the sliding pill, the scope switcher,
and Home with real data. Blog cards show a simple sketch until the look
previews arrive (Phase 5). Blog, Voice and Settings are placeholders that link
to the classic pages.

Phase 3 (Stories and the writing room) is built; see
[Stories and the writing room](#stories-and-the-writing-room-phase-3).

Phase 4 (Publish) is built; see [Publishing](#publishing-phase-4). Changing a
post that is already live still opens the classic editor.

Phase 2 (backend) adds what the new screens need. Each change is additive, so
classic keeps working unchanged. Endpoint details are in
[API_GUIDE.md](API_GUIDE.md#dashboard-v2-endpoints).

## Backend support (Phase 2)

| Gap | What exists now |
| --- | --- |
| G1 Move a story | `PATCH /api/sessions/:id { publicationId }` moves a story to another blog you own, or to none (`null`). Published stories can't move (409): their post lives in the old blog's CMS. |
| G2 Ready for review | `sessions.ready_at` (migration `0025`). Set when a draft is written *for* the writer: after any successful auto-write (`autoWriteSession`, so Autopilot and the Agents API generate endpoint). Cleared on publish, when the writer chats in the story, and by `PATCH { readyAt: null }` (v2 sends this when the story is opened). Clearing it alone leaves `updated_at` as it was, so opening a story doesn't count as editing it. |
| G3 Ideas across blogs | `GET /api/ideas?status=`, one query over every blog the caller can read. |
| G4 Template and tagline | Create stores `templateId` and `tagline`; PATCH accepts `tagline` (≤ 160 characters, empty clears). |
| G5 Blog address | `GET /api/publications/slug-available?slug=` → `available`, or `reason`: `invalid`, `reserved`, `taken`. Create and rename refuse an unavailable slug with 409, and a unique index on `publications.slug` backs it up. |
| G6 Account default voice | `users.default_style_id`, read on `GET /api/me` and set with `PATCH /api/me { defaultStyleId }`. The writer uses the story's voice, then the blog's, then this. |
| G7 Published stories | No API change: `GET /api/sessions?status=completed` (with `cmsPostId`). Posts written outside Hot Metal stay on the blog page. |

Decisions and why:

- **Publishing from the chat is now recorded on the session.** The writer's
  publish tool used to update only the agent's own state, so D1 still showed
  the story as unpublished. That made "published stories can't move" (G1) and
  "published = completed with `cmsPostId`" (G7) wrong for chat publishes. It now
  writes `status: completed` and `cmsPostId`. For older chat publishes the
  agent refuses to follow a move, since it knows the post's blog.
- **Moves wait for Agents API jobs.** A story still being written by a queued or
  running generation job can't move: the job may auto-publish to its blog.
- **Ready is set in the web Worker, not content-scout.** Every path that writes
  a draft without the writer in the room goes through `autoWriteSession`, so
  one line covers Autopilot and the Agents API. content-scout is unchanged, and
  the deploy order is just data-layer, then web.
- **The writer agent re-reads the story before each turn.** The agent caches
  the story's blog and voice when it starts. A move from the dashboard would
  otherwise keep using the old blog's voice until the agent restarted, so
  interactive turns and Autopilot writes refresh both from the database first.
  MCP turns already did this.
- **Addresses are global and some are reserved.** A blog is served at
  `<slug>.hotmetalapp.com`, matched by slug alone, so two blogs can't share one.
  Real subdomains (`www`, `cms`, `images`, ...) win over the wildcard, so those
  names are refused. Production had no duplicate or reserved slugs on
  2026-12-05. The availability answer only says "taken", never whose blog it is.
- **The default voice is a dashboard setting.** The Agents API `/me` and MCP
  profile don't show it. MCP writer turns may use it, since it is the writer's
  own voice rather than another blog's.

## Stories and the writing room (Phase 3)

**Stories** (`/v2/stories`, `pages/StoriesPage.tsx`) lists sessions and new
Autopilot ideas together for the current scope. `lib/stories.ts` decides each
story's stage:

- *published*: `status = completed` or it has a `cmsPostId`;
- *ready*: `readyAt` is set (an Autopilot draft waiting for review);
- *drafting*: any other session that isn't archived;
- *idea*: an idea with status `new`.

"All" groups the list in the order the writer acts on it: Ready, Drafting,
Ideas, Published. The sliding filter (`shell/Segmented.tsx`) keeps its choice
in the URL (`?show=ready`), so Home can link straight to a filter. Ideas offer
"Write this" (promote, then open the room) and "Not for me" (dismiss).

**Starting a story.** The Home composer creates a session on the chosen blog,
or on none, titled with the topic's first line (`topicTitle`). It then opens
the room with the topic in router state; the room sends it as the first
message once and clears the state, so a reload doesn't send it again. A story
started from an idea opens with a short message asking the partner to use the
idea's research. `data/useStoryActions.ts` holds these actions for Home and
Stories.

**The writing room** (`/v2/stories/:id`, `pages/write/`):

- `WritingRoom.tsx` loads the session and clears `readyAt`. The top bar has
  the stage stepper, the conversation toggle and Publish (Share once the story
  is live). Publish is disabled until there is a draft; see
  [Publishing](#publishing-phase-4).
- `DraftDoc.tsx` shows the latest draft, a version menu, word count, sources
  and Edit. The tag above the title is the move picker (`MovePicker.tsx`,
  G1): pick another blog, no blog, or start a new one. A published story shows
  a plain tag instead, since it can't move.
- `ChatPane.tsx` reuses `useWriterChat` (the existing WebSocket protocol,
  unchanged). It stays mounted while hidden, so closing the panel doesn't drop
  the connection or a running reply. On desktop it is a side panel that starts
  open. Below 900px it is a bottom sheet that starts closed, and opens by itself
  only when the story has no draft yet.
- `useDraft.ts` loads versions and saves hand edits after a 1.5s pause.

Decisions and why:

- **Edits belong to the version they were made in.** When the partner saves a
  new version mid-edit, the room ends editing, shows the new version, saves the
  writer's edits to the version they typed in, and says so in a toast. Saving
  them into the new version would silently overwrite the partner's work.
  Pending edits are kept per version, so edits to an older version that
  haven't saved yet survive the writer editing the new one. A failed save keeps
  the editor open and retries every 5 seconds, up to three times; then Done
  retries. An emptied draft isn't sent (the server refuses it).
- **The idea opener waits for the draft list.** Autopilot and the Agents API
  leave the idea's research on the story but write the draft without a
  conversation. Sending the opener whenever the chat is empty would start a new
  turn on a draft the writer only came to review, so the room sends it only
  when the story has no draft yet.
- **The agent now mirrors its drafts into D1.** Lists read `sessions` in D1,
  but the writer agent only kept the draft number and title in its own
  storage, so every list showed "Untitled" and no draft count. `saveDraft` and
  renaming the latest draft now update `current_draft_version` and `title`,
  in order and off the chat turn's path.
- **TiptapEditor dropped the first edit.** It skipped the first `onUpdate` to
  ignore the load, but the load doesn't fire one, so the writer's first change
  was lost. It now skips an update only while the text still matches what it
  loaded. Classic uses the same editor and gets the fix too.
- **Markdown is styled in v2's own CSS.** Streamdown marks bold and links with
  `data-streamdown` attributes and expects Tailwind classes, which the `.v2`
  styles don't use. `.vprose` styles them directly, and v2 uses `.vprose`
  rather than `.prose`, which the classic stylesheet styles globally.

## Publishing (Phase 4)

Publish in the writing room opens `pages/write/PublishDialog.tsx`, loaded
lazily so `marked` and the dialog stay out of the main v2 chunk. If the writer
is editing, the room saves first and stays put if the save fails.

**Publish** (a story that isn't live):

- The blog: the story's blog, else the scoped blog, else the first one. With
  more than one blog it is a menu. Picking another blog moves the story there
  on publish, and the dialog says so. With no blogs it shows a "Start a blog"
  card (the classic page until Phase 5).
- An EmDash blog that is still being set up shows "still being set up" and
  Publish stays off. The dialog asks for that blog every 5 seconds
  (`fetchPublication`) and turns Publish on once it is ready. A failed setup
  links to the blog. The server refuses unready EmDash blogs with a 409 anyway.
- "Post details" (closed by default, opens itself if the address is invalid)
  holds the address, hook, summary and tags. The hook, summary and tags are
  written by `generateSeo` as the dialog opens; anything the writer types
  wins. Publish waits up to 12 seconds for them, then goes without.
- "Also share on" LinkedIn and X. Turning one on writes the post from the hook
  (`generateTweet`, `generateLinkedInPost` in link mode); the writer can edit
  it. The X box counts down from 256 because the server adds the link and
  counts it as 24 characters. A network that isn't connected links to Settings.
- It publishes the version that was on screen when the dialog opened
  (`draftVersion`), even if the writing partner saves a newer one meanwhile.
  Publish waits while the partner is writing. Publishing keeps only version 1
  and the published version (the agent's `finalizeDraft`), so when an older
  version is chosen the dialog says which later versions will be deleted, and
  the room reloads the version list afterwards. The post goes to `https://<host>/<slug>`, where the host is
  the active custom domain or `<slug>.hotmetalapp.com` (`lib/blog-url.ts`).
- If the server answers that the post went out but couldn't be recorded
  (`PUBLISH_UNKNOWN`), Publish stays off and the dialog points to the blog, so
  a retry can't post it twice.
- Success shows the live link, how each share went, and Done (to Stories).
  Analytics events match classic: `PublishModalOpened`, `PostPublished`,
  `LinkedInPostPublished`, `TwitterPostPublished`, `PublishFailed`.

**Share** (a story that is already live, including one the partner published
from the chat): the live link, LinkedIn and X posts
(sent without a `publicationId`, so the server shares the live post), and a
link to the classic editor for changing the post itself.

**Take it elsewhere** (both): copies the story as Markdown, HTML (rich text
plus plain text on the clipboard), a LinkedIn post, or an X thread
(`lib/export.ts`, tested in `test/v2-export.spec.ts`). The thread splits by
paragraph, then sentence, then word, counts links as 23 characters, numbers
the posts and puts the link in the last one.

`shell/Dialog.tsx` is the shared modal: it renders into the v2 layer, keeps
Tab inside, closes on Escape or the backdrop (not while publishing), locks page
scroll and gives focus back to the button that opened it. Its keys are handled
on the document, because a focused button that turns disabled (Publish while
publishing) drops focus to the page, where the dialog would never hear them. On phones it is a
bottom sheet.

Decisions and why:

- **Scheduling is left out.** The plan asked for "publish now"; a schedule
  needs a server-side queue v2 doesn't have yet.
- **LinkedIn posts are link posts.** Classic also offers a text-only post; one
  mode keeps the dialog short, and a link post brings readers to the blog.
- **Updating a live post stays in classic.** Changing what readers already
  see deserves its own flow (what changed, which version goes out); the dialog
  only shares and copies a live post for now.
- **The not-ready state polls one blog.** Reloading the whole blog list blanks
  it while it loads, which would empty the picker every 5 seconds.
- **The hidden chat pane widened the page on phones.** Its screen-reader label
  was absolutely positioned against the page, not the pane, which made the
  page 28px wider than the screen and pushed the dialog off the edge. `.chat`
  is now its own positioning context.

