# Dashboard v2 ("Calm")

The dashboard lives at `/dashboard` in `apps/web`; the public site keeps the
root (`/`, `/blog`, `/pricing`, ...). It replaced the classic dashboard on
2026-12-07 (Phase 8, below). The design is the Calm prototype in
`design-prototypes/dashboard-ux-2026-12-04/04-calm/`; the build plan, URL map,
backend gaps and phases are in [plans/dashboard-v2.md](plans/dashboard-v2.md).

## Who can open it

Every signed-in account. `/dashboard/*` renders `DashboardV2Route` inside
`ProtectedRoute`; signed-out visitors go to sign-in and come back to the URL
they asked for. Until the switch an allow-list (`DASHBOARD_V2_ALLOWLIST`,
`dashboardV2` on `GET /api/me`) kept it to chosen accounts; both are gone.

## The switch (Phase 8)

- **URLs.** `V2_BASE` is `/dashboard`. The classic routes (`/writing`,
  `/ideas`, `/publications`, `/styles`, `/settings`) and `/dashboard` were removed
  without redirects: nothing outside the app linked to them except the emails
  and the LinkedIn/X return, which now point at the dashboard. Unknown paths
  fall to the catch-all, which goes to `/`.
- **Entry points.** Sign-in and sign-up already landed on `/dashboard`, as do
  the public navbar and the post-checkout redirect. Notification emails link
  to `/dashboard/stories?show=idea` (new ideas), `/dashboard/stories?show=ready`
  (draft ready) and `/dashboard/settings#emails` (preferences). The MCP consent
  page keeps `/connect/mcp`; its "Back to settings" goes to
  `/dashboard/settings#assistants`.
- **LinkedIn and X** return to `/dashboard/settings?connected=…#sharing` (or
  `?error=…`), built by `settingsUrl()` in the publisher's `routes/oauth.ts`.
  The providers' own redirect URLs are the publisher callbacks
  (`LINKEDIN_REDIRECT_URI`, `TWITTER_REDIRECT_URI`), so nothing changes in the
  LinkedIn or X developer portals.
- **Classic code** was deleted afterwards (branch
  `chore/remove-classic-dashboard`): 55 files only the classic dashboard used
  (its pages, layout, chat, draft, publication, session, settings and style
  components, three stores, two hooks, `lib/constants.ts`, `lib/format.ts`)
  plus the API helpers only they called. The server API is unchanged.

Deploy web, publisher and notifications back to back: until all three are
out, a LinkedIn/X return or an email link can land on the old or new address
and fall through to `/`. Then delete the `DASHBOARD_V2_ALLOWLIST` secret.

## How the code is laid out

Moving to another page starts at its top (`useScrollToTopOnNavigate` in
`V2App.tsx`): the window is the scroller and keeps its position across in-app
links otherwise. Back and Forward, and links to a section (`#…`), are left to
the browser and the page.

- `src/v2/` holds everything: `V2App.tsx` (routes, relative to `/dashboard/*`),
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
  (`V2_BASE = '/dashboard'`). `destinations` in the same file says where a
  story, idea, blog or settings section opens.
- **Scope.** "All blogs" or one blog, remembered per user in `localStorage`
  (`hotmetal:v2:scope:<userId>`). Blogs have no stored colour, so
  `assignBlogColors()` (`src/v2/lib/blog-color.ts`) gives each one a colour
  from its ID, stepping to the next free colour so a writer's blogs never
  share one; blogs are placed oldest first, so a new blog never recolours an
  older one.

## Status

Phase 1 (shell) is built: the rail with the sliding pill, the scope switcher,
and Home with real data.

Phase 3 (Stories and the writing room) is built; see
[Stories and the writing room](#stories-and-the-writing-room-phase-3).

Phase 4 (Publish) is built; see [Publishing](#publishing-phase-4). Since the
pre-switch work, a live post is changed and updated in v2 too.

Phase 5 (Blogs and starting a blog) is built; see
[Blogs and starting a blog](#blogs-and-starting-a-blog-phase-5).

Phase 6 (Autopilot and Voice) is built; see
[Autopilot and Voice](#autopilot-and-voice-phase-6).

Phase 7 (settings) is built; see [Settings](#settings-phase-7).

Before the switch (Phase 8), v2 gained what classic could still do and v2
couldn't: story images, editing and updating a live post, deleting a story,
editing, copying and removing voices, clearing ideas in bulk and removing a
topic. See [Before the switch](#before-the-switch-capabilities-v2-was-missing).
Every classic screen now has a v2 home. One was missed at the switch: classic's
idea page (angle, brief, sources). It came back as the idea row that opens in
place on Stories (see below).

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

**Stories** (`/dashboard/stories`, `pages/StoriesPage.tsx`) lists sessions and new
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

**Reading an idea before writing it.** Clicking an idea row opens it in place
(`pages/IdeaDetails.tsx`): the angle, the brief (`summary`, split into
paragraphs) and the sources. Only http(s) source links are shown, since they
come from the web. Nothing new is fetched: `GET /api/ideas` already returns
these fields. One idea is open at a time, and it lives in the URL
(`?idea=<id>`); choosing a filter closes it. A whole-row button carries the
title and `aria-expanded`; Write and Not for me sit above it and stay shown
while the idea is open. Home's idea cards link to `destinations.idea(id)`
(Stories, Ideas filter, that idea open); arriving that way scrolls the idea's
top into view once, and opening an idea on the page itself never scrolls.
Beside it, a blog filter (`BlogFilter` in `shell/ScopeSwitcher.tsx`) picks
"All blogs" or one blog. It changes the same scope as the switcher at the top
rather than keeping its own, so the page never shows one blog while the
switcher says another.

**Starting a story.** The Home composer creates a session on the chosen blog,
or on none, titled with the topic's first line (`topicTitle`). It then opens
the room with the topic in router state; the room sends it as the first
message once and clears the state, so a reload doesn't send it again. A story
started from an idea opens with a short message asking the partner to use the
idea's research. `data/useStoryActions.ts` holds these actions for Home and
Stories.

**The writing room** (`/dashboard/stories/:id`, `pages/write/`):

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
  the connection or a running reply. On desktop it is the left pane, beside the
  draft on the right, and starts open. Below 900px it is a bottom sheet that
  starts closed, and opens by itself only when the story has no draft yet.
  Each tool call shows as a step line (`tool-line.ts`). A step is only shown as
  running while its turn is live: this tab's reply, a turn the server is
  streaming from elsewhere (another tab, Autopilot, an assistant), or one being
  recovered after a deploy. A step that a finished turn left unfinished (it was
  stopped or cut off) reads "… didn’t finish" instead of spinning forever.
  A step that finished with `{ success: false }` (a refused publish, a failed
  search) reads "… didn’t work", as the Talk panel shows it.
- `useDraft.ts` loads versions and saves hand edits after a 1.5s pause.
- `SplitHandle.tsx` is the divider between the conversation and the draft
  (desktop only; hidden below 900px and while the conversation is closed). The
  two panes start even. Drag the divider, or focus it and use the arrow keys
  (Shift moves four times as far; Home and End go to either limit). A
  double-click or Enter evens them out again. Neither pane goes below its
  minimum: 320px for the conversation, 360px for the draft. The split is the
  conversation's share of the width (`lib/split.ts`, tested in
  `test/v2-split.spec.ts`). It is remembered on this device in localStorage
  (`hotmetal:v2:chat-split`); evening it out removes the key.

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
- **Conversation on the left, draft on the right, and the writer sets the
  split.** The conversation used to be a fixed 380px panel on the right. Now
  the two panes start even, because the writer spends as much time talking to
  the partner as reading the draft. The writer can then drag the divider to
  favour either one. While a drag is under way the divider writes `--split`
  straight onto the room. The room's state, and what is remembered, change only
  when the drag ends, so the chat and the draft don't re-render on every move.
  A click without a drag changes nothing, so a split remembered from a wider
  screen survives a click on a narrower one. The grid clamps the split with
  CSS `clamp()` as well, so a split remembered from a wider screen still keeps
  both minimums. The three columns (conversation, a zero-width divider column,
  draft) are placed explicitly, because the conversation leaves the grid when
  it becomes the bottom sheet on phones. In the writing room, toasts sit
  higher and let clicks through, so they don't cover the message box's send
  button, which is now in the middle of the screen.
- **Markdown is styled in v2's own CSS.** Streamdown marks bold and links with
  `data-streamdown` attributes and expects Tailwind classes, which the `.v2`
  styles don't use. `.vprose` styles them directly, and v2 uses `.vprose`
  rather than `.prose`, which the classic stylesheet styles globally.

### Feedback mode (notes on the draft)

Instead of typing "in the second paragraph, change…", the writer can mark up
the draft and send all the notes at once.

- **Feedback** sits beside Edit above the draft. It works on the latest
  version as it reads (not while editing by hand, and the version menu stays
  put meanwhile); Edit is hidden while it's on. Its count shows the notes
  not sent yet.
- **Select text and the note box opens.** With a mouse, letting go of a
  selection opens a small box under the passage with the cursor in it (an
  empty box closes without a note). Touch and keyboard selections get a
  **Comment** button instead, under the selection (above it when the tray
  would cover it), because a box would take the focus while the selection's
  handles or Shift+arrows are still moving it. Decided 2026-12-08 after a
  hands-on test: with only the Comment button, the writer selected text and
  then typed in the tray's whole-draft box, which cleared the selection. Only
  the main button counts (a right-click is left to the context menu). The
  tradeoff: in feedback mode a mouse selection turns into a note, so copying
  from the draft means leaving feedback mode first. Enter adds the note,
  Shift+Enter starts a new line, Escape cancels. Clicking elsewhere, tabbing
  out, or the box closing any other way (another note opened, the draft
  reloading) keeps what was typed. A
  selection that cuts a word takes the whole word, within its paragraph:
  blocks sit side by side with no text between them, so a heading's last
  word and the next paragraph's first word would otherwise merge. On phones
  the button follows the selection through `selectionchange`; a touch that
  scrolls ends in `pointercancel`, which resets the "button held" state.
- **Notes show in place.** Each passage gets an amber highlight and a numbered
  dot in the right margin, in reading order. Clicking either opens the note
  to change or remove it; clicking the dot again closes it. When the keyboard
  closes a note, focus goes to its dot; when the tray closes, to Feedback.
- **The tray** floats at the bottom of the draft: the notes (click one to
  jump to it), or before the first note a highlighted hint ("Select text in
  the draft to add feedback on specific sections"); a **Note on the whole
  draft** link that opens its box (it stays open while it has text, so it
  never looks like the place to type a note on a selection); Discard (asks
  again) and **Send feedback**. Send waits while the partner is replying or Talk is on.
  The × leaves feedback mode and keeps the notes.
- **Sending** puts one message in the conversation, opens the conversation,
  and ends feedback mode. The conversation shows it as a card (the quotes and
  notes) rather than the raw text.
- **Kept until sent.** Notes are saved on this device
  (`hotmetal:v2:feedback:<sessionId>` in localStorage), so a reload or
  closing the story keeps them. If the partner saves a new version first,
  each note looks for its passage in the new one; a note whose passage was
  rewritten shows "Text changed" and still goes out.

The message (built by `feedbackMessage` in `pages/write/feedback.ts`, read
back for the card by `parseFeedbackMessage`, both tested in
`test/v2-feedback.spec.ts`):

```
Feedback on version 3 (2 notes and a note on the whole draft)

1. Paragraph 2 under “Why now”
> the exact text the note is about
Make this punchier.

2. Item 1 of the list under “What the tools are good at”
> another passage
Merge these two.

A note on the whole draft:
Trim the middle section.

Please make all of these changes in one new version and keep everything else as it is. …
```

Decisions and why:

- **Quotes, not line numbers.** A rendered draft has no stable lines: they
  change with the pane's width. The exact quoted text is what the agent can
  find in the Markdown it reads with `get_current_draft`. The quote is the
  text as it reads on the page (no Markdown marks or link addresses), and
  the message and the prompt say so, so the agent matches on words;
  the section heading and paragraph (or list item) number help a person
  reading the message and tell repeated phrases apart. Quotes over 280
  characters are shortened to their start and end.
- **Built on the browser, not a library.** The CSS Custom Highlight API
  (every current browser since 2025) highlights passages without changing
  the Markdown renderer's DOM, so Streamdown can re-render freely. Each note
  keeps its quote, its offset in the draft's text and the 32 characters
  before it (`locate()` prefers the same spot, then the same words after the
  same prefix, then the nearest copy). Annotation libraries (Recogito's text
  annotator and similar) bring their own popups and styling for a job this
  small.
- **One message through the existing chat.** The room sends it through the
  conversation's own connection (`ChatPane`'s `sendRef`), so it is a normal
  turn: it shows in the history, Talk and other tabs see it, and nothing new
  is needed on the server. The writer agent's prompt has a short "Feedback
  Notes" section on the format: make every change in one `save_draft`, ask
  about a passage it can't find, then list the changes by note number.
- **No margin column.** The draft pane is often under 700px wide beside the
  conversation, so notes live in the tray instead of a Google Docs style
  margin; only the numbered dots use the margin.

## Publishing (Phase 4)

Publish in the writing room opens `pages/write/PublishDialog.tsx`, loaded
lazily so `marked` and the dialog stay out of the main v2 chunk. If the writer
is editing, the room saves first and stays put if the save fails.

**Publish** (a story that isn't live):

- The blog: the story's blog, else the scoped blog, else the first one. With
  more than one blog it is a menu. Picking another blog moves the story there
  on publish, and the dialog says so. With no blogs it shows a "Start a blog"
  card, which closes the dialog and opens the start-a-blog flow with this
  story (see Phase 5).
- An EmDash blog that is still being set up shows "still being set up" and
  Publish stays off. The dialog asks the shared setup watcher
  (`watchSetup`, see Phase 5) to keep checking it, and Publish turns on once
  it is ready. A failed setup
  links to the blog. The server refuses unready EmDash blogs with a 409 anyway.
- "Post details" (closed by default, opens itself if the address is invalid)
  holds the address, hook, summary and tags. The hook, summary and tags are
  written by `generateSeo` as the dialog opens; anything the writer types
  wins. Publish waits up to 12 seconds for them, then goes without. While
  they're being written, the closed "Post details" row shows a spinner and
  "Writing the hook, summary and tags…", and the empty fields shimmer.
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
  `LinkedInPostPublished`, `TwitterPostPublished`, `PublishFailed`. Every
  event the dashboard sends, and from which file, is listed in
  `docs/analytics.md`.

**Share** (a story that is already live, including one the partner published
from the chat): the live link, an "Update the post" section (see
[Updating a live post](#updating-a-live-post)), and LinkedIn and X posts
(sent without a `publicationId`, so the server shares the live post).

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
- **Updating a live post** first stayed in classic; it moved to v2 before the
  switch (see [Updating a live post](#updating-a-live-post)).
- **The not-ready state checks one blog.** Reloading the whole blog list
  blanks it while it loads, which would empty the picker. Since Phase 5 the
  check is the shared setup watcher, which updates that one blog in place.
- **The hidden chat pane widened the page on phones.** Its screen-reader label
  was absolutely positioned against the page, not the pane, which made the
  page 28px wider than the screen and pushed the dialog off the edge. `.chat`
  is now its own positioning context.

## Blogs and starting a blog (Phase 5)

**Look previews.** `looks/BlogMock.tsx` draws each of the eight templates
(`PUBLICATION_TEMPLATES`) as a small CSS sketch, ported from the Calm
prototype. One structure per look, sized in container units, so the same
markup is a thumbnail and the big preview. It takes `MockContent` (name, line,
newest three titles) and pads missing titles with placeholders. A blog shows
its real post titles (`fetchPublishedPosts`) once its site can be asked, else
the stories published from Hot Metal. Before a blog exists, previews use the
writer's own name and story titles. `looks/Stage.tsx` crossfades the big
preview when the look changes; `looks/LookFan.tsx` fans three looks out (the
Home checklist and the Publish dialog's "Start a blog" card).

**Routes** (`V2App.tsx`):

- `/dashboard/blogs`: before the first blog, an invitation that cycles through the
  looks (picking one stops it, and "Start your blog" starts on that look).
  With the scope on "All blogs", every blog as a card. With the scope on one
  blog, it goes to that blog's page.
- `/dashboard/blogs/:id`: the blog's page. Opening it makes that blog the scope;
  switching scope there goes to the new scope's page. The top half puts the
  name, tagline, address (copy, Visit once the site is ready) and links to
  Settings, Voice and Autopilot on the left, beside a small live preview, so
  the links and the looks are above the fold (one column on phones, preview
  after the links). Clicking the preview (zoom cursor) grows it into a large
  window over the page (`pages/blogs/BlogPreview.tsx`: a layout animation of
  left/top/width, since the mock is sized in container units and the browser
  bar in pixels); a click anywhere, Escape or its close button shrinks it
  back. Then the eight looks, then two widgets: **Latest posts**
  (the newest four on the live blog, each opening the post) and **Comments**
  (the newest three, how many wait for approval, and a link to the comments
  page, which replaced the old Comments row).
  Clicking a look previews it and shows a "Trying X · Cancel · Use this look"
  bar, announced to screen readers; "Use this look" saves `templateId` (the
  looks are locked while it saves), and Cancel or Escape goes back. While an EmDash site is being set
  up the page says so; a failed setup offers Try again
  (`reprovisionPublication`).
- `/dashboard/blogs/new`: the start-a-blog flow.

**The start-a-blog flow** (`pages/blogs/StartBlogFlow.tsx`) is a full-screen
modal with a live preview beside it:

1. Name and an optional line. The address is made from the name (or edited
   with Change), and checked with `GET /api/publications/slug-available` once
   typing pauses. Next stays off until it is available (or the check itself
   failed; the server checks again on create).
2. Look.
3. Topics (suggestions plus the writer's own) and "Find me ideas every
   morning" (on by default).
4. Setting up. `POST /api/publications` with the name, address, line,
   `templateId`, the writer's name as author, their timezone,
   `autoPublishMode: 'ideas-only'` and a daily 8:00 schedule. Then, best
   effort, the topics, `scoutEnabled: false` if the switch was off, and the
   story move. The steps are real: the address is reserved when the create
   returns, then the EmDash site is polled until it is ready.
5. Live: confetti, then back to the story, "Write a story", or the blog.

It opens over the page the writer came from: `useStartBlog()` /
`StartBlogLink` navigate with `state.bg` (the current location), and
`V2App` renders the main routes at `bg` plus the flow on top, so the page
behind stays mounted. Closing goes back (`navigate(-1)`); opened from a
typed URL, it goes to `/dashboard/blogs`. `?story=<id>&move=1` (from the Publish
dialog and the story's blog menu) moves that story into the new blog and
ends with "Back to <story>". After the move the flow calls
`V2Context.noteStoryMoved(sessionId, publicationId)`; a writing room open on
that story behind the flow updates its blog from it, so going back (by any
route: the button, X, Escape, the browser's Back) shows the new blog without a
reload. Leaving for the page behind is always `navigate(-1)`, so that page is
never pushed twice.
A writer's first blog becomes the scope as the flow closes (not before: the
page behind would follow the scope to another URL and close the flow).

Closing the flow while the site is still being set up says "Still setting
up. We'll tell you when it's live." Setting up carries on, and a toast says
when the blog is live (or that setup didn't finish). That also happens if the
writer leaves with the browser's Back button, even while the blog is still
being created.

**Setup watcher.** `V2Context.watchSetup(id, announce?)` checks a blog that
is being set up every 4 seconds (`fetchPublication`) and updates it in `pubs`
(`upsertPub`) until it is ready or failed. Each blog has one watcher, however
many screens ask. Blogs that are still being set up when the list loads are
watched straight away, so every screen updates by itself.

**Home.** Blog cards draw the blog's look. "A few things to try"
(`pages/SetupChecklist.tsx`) shows for a writer who has no blog or no
published story yet, until every step is done or they hide it (per user, in
`localStorage`). Every step is worked out from real data, so there is no
server-side checklist state:

| Step | Done when |
| --- | --- |
| Write your first story | they have any story |
| Teach it your voice | `defaultStyleId` is set, or they have a style that isn't prebuilt |
| Start your blog (optional) | they have a blog |
| Get ideas every morning (optional) | any blog has Autopilot on |

The kicker says "Welcome to Hot Metal" until the first story.

**Modals.** `shell/useFocusTrap.ts` (Tab wraps, focus that escapes comes
back, Escape) is shared by `Dialog` and the flow. `shell/scrollLock.ts`
counts page-scroll locks, so a dialog closing as the flow opens can't leave
the page locked or unlocked, and it gives focus back to the opener only if
nothing else has taken it since.

Not built: the prototype's "See a real blog" screenshots (no screenshots in
the app yet).

## Autopilot and Voice (Phase 6)

No backend changes: both pages use endpoints that already existed, plus
`PATCH /api/me` for the account default voice (`updateCurrentUser` in
`src/lib/api.ts`).

### Autopilot (`/dashboard/blogs/:id/autopilot`)

`pages/blogs/AutopilotPage.tsx`, with the pure mapping in
`pages/blogs/autopilot.ts`. Home's "Turn on Autopilot", the setup checklist
and the blog page all link here. Opening it makes that blog the scope
(`useBlogScope`, shared with the blog page); switching scope goes to the other
blog's Autopilot, or to the blogs list for All blogs.

The page is one sentence the writer taps to change:

> **Every day** at **8:00 AM**, look for ideas about **AI tools +1** and
> **write a draft for my review**, **up to 3 a week**.

| Token | Stored as | Notes |
| --- | --- | --- |
| How often | `scoutSchedule` | Every day → `{type:'daily',hour}`; Every 2–6 days / Every week → `{type:'every_n_days',days,hour}`; Twice a day … 6 times a day → `{type:'times_per_day',count}`. There are no weekday schedules on the server, so none are offered. A shape classic stored that isn't listed (every 10 days) keeps its own label. |
| At | the schedule's `hour` | Hidden for several-times-a-day. Changing frequency keeps the hour; coming back from several-a-day uses 8:00. |
| About | the blog's topics | A panel (Popover `kind="dialog"`) toggles `isActive` on existing topics, adds suggestions and the writer's own (`createTopic`, quota errors shown as a toast). With none active the token reads "pick topics" and a warning shows. |
| Then | `autoPublishMode` | "suggest them to me" (`ideas-only`), "write a draft for my review" (`draft`), "write and publish them" (`full-auto`). |
| How many | `cadencePostsPerWeek` | Only for `draft` and `full-auto`. Options go up to the plan's `postsPerWeekPerPublication` (unlimited shows 14, as in classic). |

Plan limits come from `getTierLimits` (`@hotmetal/shared`): on Creator,
several-times-a-day options are shown but locked ("Comes with Growth"), as the
server rejects them (`timesPerDayScheduleAllowed`).

Every change shows at once (`V2Context.upsertPub`) and is saved in order,
one request at a time, so the server ends in the same state as the page even
after quick taps. A failed save puts back what the server last confirmed,
drops the changes queued behind it (they were made on top of it), and shows a
toast (plan-limit errors include the upgrade email). The page is keyed by blog
ID, so topics and saves in flight never carry over to another blog.

Below the sentence: the safety line ("Nothing is published without your
review", or a warning for `full-auto`), then "Next look …" and "Times are in
<blog's time zone>". Times are the blog's `timezone`, and "Next look"
(`upcomingAt(nextScoutAt, now, zone)` in `lib/time.ts`) counts days in that
zone. When it differs from the browser's zone, "Use <browser zone>" saves the
browser's zone. The On/Off switch sets `scoutEnabled`.

**Lately** (`lately()` in `autopilot.ts`) is built from what the app already
has: drafts waiting for review (`readyAt`) and new ideas, one entry per day,
newest first. There is no record of runs, so a run that found nothing doesn't
show. "Look now" calls `triggerScout`, which runs the whole Autopilot: in
`draft` it also writes a draft and in `full-auto` it publishes, so the toast
says so and `full-auto` asks first ("Look and publish now?"). The server skips
a look while Autopilot is off or has no active topic, so the button is blocked
then, with the reason beside it.

### Voice (`/dashboard/voice`)

Scoped to one blog, the page starts with a link back to that blog, like the
other per-blog pages.

`pages/voice/VoicePage.tsx`, helpers in `pages/voice/voice.ts`.

- **All blogs scope** sets the account default (`defaultStyleId`, used for
  new stories) and updates `userStore$.user`.
- **One blog** sets that blog's `styleId`. A note says whether the blog has
  its own voice ("Use my default instead" clears it), uses the default, or
  has none.

**Learn my voice.** The writer pastes a blog address (`blogUrl()` adds
`https://` and needs a dot in the host). `analyzeStyleUrl` reads it, which can
take minutes, so the card shows an indeterminate bar and "Try another
address". The result shows a few traits and the sample rewrite; "Use this
voice" saves it with `createStyle` (named "My voice (host)") and makes it the
voice here. Only the latest request counts. Plans: Creator has no custom
voices (the card explains and gives the upgrade email); at the plan's limit it
points to Styles in classic. `analyze-url` doesn't check the quota, so the
limit is checked here before analysing and again by `POST /styles`.

The writer's own voices come first (newest first), then the built-in ones
(oldest first), each with a quoted first sentence or two of its sample
(`sampleQuote()`). Each of the writer's own voices has a menu to edit, copy or
remove it; a built-in one can be copied to edit (see
[Before the switch](#before-the-switch-capabilities-v2-was-missing)).

### Shared pieces

- `shell/Popover.tsx` has `kind: 'menu' | 'dialog'`. Menus use arrow keys;
  a dialog panel (the topics panel) starts focus on its first control and
  closes when Tab leaves either end, focusing the token again.
- Controls that would lose focus while saving use `aria-disabled` /
  `aria-busy` with a guard instead of `disabled`. When a control goes away
  (the learn card changing state, "Use this voice"), focus moves to what
  replaces it (the next button, the address field after an error, the new
  voice's card).

Tests: `test/v2-autopilot-voice.spec.ts` (schedule mapping, topics label,
Lately, `upcomingAt` across zones, the voice helpers).

## Settings (Phase 7)

### A blog's settings (`/dashboard/blogs/:id/settings`)

- **About**: name, line (tagline), about (description), author and the tone
  for Autopilot. It saves as the writer types (800 ms after the last key, on
  blur, and when the page closes) through `usePubSave`. Only changed fields are
  sent (`aboutChanges()` in `pages/blogs/settings.ts`). A blog always keeps a
  name and an author, so those are skipped while empty. A failed save goes back
  to what the server last confirmed (`lastConfirmed()`), so the next edit
  sends everything that is still unsaved.
- **Address**: `{slug}.hotmetalapp.com` with a copy button, and the custom
  domain card (`DomainCard.tsx`). The card connects, shows the DNS records to
  add (plus the certificate record when Cloudflare asks for one), checks every
  10 seconds for 3 minutes, and removes the domain. Checks that started before a
  connect or remove are ignored (a generation counter), so a slow answer can't
  bring a removed domain back. `domainInput()` takes a pasted URL down to the
  domain and accepts what the server's `DOMAIN_PATTERN` accepts.
- **Feeds**: the excerpt and full feeds, each with its RSS and Atom addresses.
- **Comments**: on or off, and whether new comments wait for approval. A link
  to the blog's comments page (with how many are waiting) stays there when
  comments are off, so old comments can still be managed.
- **Delete**: the writer types the blog's name. The server takes the EmDash
  site offline first, then releases the custom domain in Cloudflare so it can
  be connected to another blog later. Stories stay; topics and ideas go.

`usePubSave(pub)` (shared with Autopilot) shows each change at once and saves
them one at a time, in order. A failed save puts back what the server
confirmed and drops the saves queued behind it.

### Comments (`/dashboard/blogs/:id/comments`)

Waiting, Approved and All, newest first (`commentsIn()` in
`pages/blogs/comments.ts`). The page starts on Waiting, or on All when nothing
is waiting. Approve is one tap. Delete asks once: the button turns into
"Delete it?". After a card leaves, focus moves to the next card, or to the
tabs.

### Account settings (`/dashboard/settings`)

Reached from Settings in the rail (and in the phone header on Home). On phones
the page header also carries the account menu (see Phones and tablets). Sections
can be linked with a hash: `destinations.settings('sharing' | 'emails' |
'assistants' | 'api-keys')`. `destinations.connections()` is
`/dashboard/settings#sharing`.

- **Plan** (`PlanCard.tsx`): the plan and its state from `planSummary()`
  (renews on, ends on, payment failed, trial, paused). Upgrade opens a dialog
  with the Growth prices (`fetchGrowthPrices()` in `lib/growth-plan.ts`), then Paddle's checkout. After checkout it
  polls until the plan changes (`pollForTierChange`). Manage billing opens
  Paddle's portal; Paddle has no return address, so the writer comes back on
  their own. Cancel (only on an active plan, as in classic) ends the plan at
  the end of the period. If the subscription can't be read, the card shows
  the account's own tier rather than offer a paid account an upgrade.
- **Sharing** (`SharingCard.tsx`): LinkedIn and X, each with Disconnect. A
  LinkedIn sign-in that runs out within a week (or did) says so and adds
  Connect again. X's expiry is ignored: its sign-in lasts about two hours and
  the publisher renews it when it posts. See the OAuth note below.
- **Emails** (`EmailsCard.tsx`): the four email switches. Each saves on its own
  and ignores taps until its save is back; a failure flips it back.
- **Assistants** (`AssistantsCard.tsx`): the MCP address and setup prompt, the
  connected assistants, Change (only ever less access) and Disconnect. Change
  keeps classic's rules (`account.ts`): Read stays on, sharing needs Publish
  and goes with it, a connection to some blogs can only drop blogs, at least
  one blog that still exists must stay ticked, and `expectedPolicyVersion` is
  sent, so a connection changed elsewhere is refused. Blog names come from the
  v2 context; until they load (or if they fail) a connection shows how many
  blogs it reaches, and Change waits.
- **API keys** (`ApiKeysCard.tsx`): list, create (named, at most 100
  characters; the key shows once, in the dialog), revoke. The server allows
  10 keys; New key says so at 10.
- **Webhook signing secret** (`WebhookSecretCard.tsx`), below the keys: Show
  fetches the secret only when asked (Hide drops it), with Copy; Rotate asks
  first, then shows the new one. Rotate waits while Show is loading, so an
  older answer can't replace the new secret.

**LinkedIn and X return to this page.** The publisher redirects to
`${WEB_APP_URL}/dashboard/settings?connected=…#sharing` (or `?error=…`).
`SharingCard` shows the toast and removes the query, keeping the hash.

### Shared pieces

- `shell/SwitchRow.tsx`: a setting with a switch (and what shows under it while
  on). `busy` keeps it focusable but ignores taps.
- `shell/useRefocus.ts`: for dialogs whose opener goes away (Disconnect turning
  into Connect, a revoked key). It moves focus after the dialog has unmounted
  and handed focus back, which a `requestAnimationFrame` can't promise.
- `lib/copy.ts`: `useCopy()` copies text and says so in a toast.

Backend fix: `PATCH /api/notifications/preferences` ignored `newComment`, so
turning off comment emails failed (400) whenever it was the only change. It now
saves it, and answers 400 instead of 500 for a body that isn't a JSON object.
See [API_GUIDE.md](API_GUIDE.md#email-preferences-get--patch-apinotificationspreferences).

Tests: `test/v2-settings.spec.ts` (about changes, comments filter, domain
input, OAuth return, plan summary, connection line, assistant access rules)
and `test/notification-preferences-http.spec.ts`.

## Phones and tablets

The layout changes at a few widths, all in `v2.css`:

| Width | What changes |
| --- | --- |
| ≤ 1000px | The start-a-blog flow's side panel narrows. |
| ≤ 900px | The writing room's conversation becomes a bottom sheet; blog and look grids drop to two columns; Voice cards go to two columns. |
| ≤ 720px (phones) | The rail becomes a bottom tab bar, and the writing room hides it. Dialogs open as bottom sheets. Story rows put the date under the title so the title gets the row. The writing room's top bar is compact (short step lines, smaller Publish). DNS values wrap instead of being cut off. |
| ≤ 400px | "Update post" reads "Update" (`.hide-xs`). |
| < 360px | The writing room's step label hides; only the dots show. |

Touch screens (`pointer: coarse`, which includes iPads) get two more things.
Every text field is at least 16px, because iOS Safari zooms the whole page
into a focused field with smaller text. Small icon buttons (copy, more) grow to
a 36px target. Anything shown only on hover elsewhere is always shown under
`hover: none`.

The account menu (Clerk's `UserButton`) lives at the bottom of the rail. The
phone tab bar has no room for it, so `shell/AccountButton.tsx` shows it in the
header of Home and Settings below 720px. Without it there was no way to sign
out on a phone.

The Stories filter tabs fit a 375px phone. At 360px they scroll sideways, which
the control has always allowed.

How these were checked (2026-12-08): the mock harness (see the repo memory
note on dashboard v2 checks) at 320, 360, 375, 768, 820, 1024 and 1280px wide,
with a script that lists anything wider than the screen, text fields under
16px and tap targets under 32px.

## Before the switch: capabilities v2 was missing

Built on branch `feat/v2-missing-capabilities` so v2 can replace classic.

### Story images

- **Model.** Cover images: ByteDance Seedream 5.0 Pro on fal.ai
  (`bytedance/seedream/v5/pro/text-to-image`, `lib/fal-images.ts`), replacing
  Workers AI Flux. Images inside the article use Nano Banana 3 (below). Both
  go through `makeStoryImages` (`lib/story-images.ts`): quota, fal, logs,
  usage report, copy to R2. Four JPEGs (about $0.07 each, in fal's cheaper tier up to
  1536²), each from its own synchronous call, all four side by
  side. Asking one call for four makes them one after another: on 2026-12-08
  that took 141 seconds, past the old 90-second limit, so the writer waited
  90 seconds, got nothing, and fal still made and billed all four. Each call
  now has 180 seconds. A Worker's fetch has no time limit of its own while
  the browser stays connected, so this limit only stops a call that hung.
  When some calls fail, the writer gets the images that were made. It needs
  the `FAL_API_KEY` secret; without it `generate-images` answers 503.
- **Shape.** Images are made in the shape the story's blog shows them:
  `imageSize` on each entry of `PUBLICATION_TEMPLATES` (content-core),
  read with `templateImageSize`. One Signal 2560×800 (its 16:5 strip),
  Starter and Cover Stock 2048×1024, Editorial 1728×1152, Bold 1792×1120,
  Horizon, Poster and Press Machine 1280×1280. A story with no blog, or an
  unknown template, gets the 1280×1280 square. Before 2026-12-08 every image
  was square, and One Signal cropped it to a third of its height. Each size
  stays within Seedream's limits (921,600 to 4,624,220 pixels, aspect up to
  16:1) and fal's cheaper tier; a test checks this. The dialog shows the
  options in that shape, and the image above the title is shown at 2:1, or
  wider when the blog's shape is wider.
- **Storage.** fal's result URLs aren't kept for good, so each image is copied
  to R2 at `sessions/{id}/{uuid}.jpg|png`. Downloads must stay on
  `*.fal.media` over https (redirects are followed by hand and checked each
  hop), be JPEG or PNG, and be under 15 MB.
- **Spend limits.** `IMAGE_RATE_LIMITER` (a `ratelimits` binding, about 5
  requests a minute per writer) stops bursts, but it is approximate and per
  location. The exact cap is the `ImageQuota` Durable Object, one per writer,
  which counts **images** per UTC day against the tier's `imagesPerDay`
  (Creator 40, Growth 120, Enterprise 400; before 2026-12-09 it counted
  requests of four, 10/30/100). Cover options, article-image options and the
  writing partner's images all count. A request takes as many as the day has
  left, up to what it asks for (`take(day, limit, n)` returns `granted`), and
  makes that many. Each image fal turned down outright (4xx) is given back; a
  timeout, a 5xx answer, a Nano Banana answer with no image or a failed
  download may still have been billed, so it counts. On the day of the switch
  a writer's count from earlier that day is read as images, so they get a few
  more that day.
- **Errors.** Only fal's safety refusal (`content_policy_violation`) reaches
  the writer ("Try describing it differently"); anything else is a 502. The
  logs keep fal's error types and messages but not the echoed prompt.
- **Logs** (Workers Logs and Axiom, `component: images`). Each failed fal
  call: `generate-images: a fal request failed` with `durationMs`,
  `errorName`, `timedOut`, `status`, `rejected`, `unbilled` and `detail`.
  No image at all: `generate-images error` (`failed`, `durationMs`, the first
  failure's reason). Images made but none stored: `generate-images error: no
  image could be stored`. Success: `generate-images done` with `durationMs`,
  `generateMs`, `requested`, `generated` and `stored`. The usage report
  (`image_generate`) adds `maybe_billed_failures`: failed calls fal may still
  bill. A request where no image was made sends no usage report.
- **Choosing.** `select-image` takes an image only at an address this app
  handed out for the session (`IMAGE_BASE_URL/sessions/{id}/…`, or
  `{origin}/api/images/sessions/{id}/…` in dev), which must exist in R2. It
  stores the URL rebuilt from the key. `imageUrl: null` clears it.
- **UI.** `CoverImage.tsx` shows the image above the title with Change and
  Remove, or "Add an image" once there is a draft. The dialog (`ImageDialog`,
  shared with article images) suggests a description from the draft, makes
  four options, and offers "Upload your own" (5 MB, JPEG/PNG/WebP/GIF). While
  editing, an Image button puts an image into the draft at the cursor (see
  "Images in the article" below). A live story's image can be changed but not removed:
  the CMS update ignores an empty image, so removing it here wouldn't reach the
  post.

### Images in the article

Added 2026-12-09 on branch `claude/blog-images-throughout-df9c3e`.

- **Placing one (edit mode only).** While editing, the draft's Image button
  opens a menu: **Upload** (the file picker; paste and drop still work) or
  **Generate**. Generate opens `ImageDialog` for that spot: the description is
  suggested from the text around the cursor (`generate-image-prompt` with
  `{ before, after }`, `createInlineImagePrompt`), the writer picks a shape
  (Wide 16:9, Classic 4:3, Square 1:1, Tall 4:5), it makes **two** options,
  and the chosen one goes in at the cursor as `![alt](url)`. The alt text is
  written by Haiku from the description while the images are made
  (`createImageAlt`, cleaned by `cleanAlt` so it can't break the Markdown).
  After inserting, the cursor stays in the draft. Choosing a place outside
  edit mode was left for later.
- **Model.** Google Nano Banana 3 on fal (`google/nano-banana-3`, released
  2026-12-08), which draws diagrams, charts and labels accurately. One call
  per image, `resolution: '1K'` (1344×756 at 16:9, sharp at a blog's
  column width on a retina screen), `output_format: 'webp'`. fal bills it by tokens (about $0.04 for a 1K image at
  the rates on fal's page on 2026-12-09). It answers a prompt it won't draw
  with text and no image; that is shown as "Try describing it differently"
  and still counts. Stored at `sessions/{id}/inline/{uuid}.webp`.
  Measured on 2026-12-09: about 13–19 s per image. PNG was 0.5–1.1 MB per
  diagram; the same B-tree diagram as WebP was 76 KB (about 15 times smaller)
  with lettering as sharp at full size and no visible artifacts at 3× zoom,
  so we ask for WebP. Images the writer uploads keep their own format.
- **Publishing.** Nothing new: the Markdown image becomes an `<img>` in the
  post's HTML (`marked`), EmDash gets an image block pointing at our URL, and
  every template styles `.prose img`.
- **Known gap.** If the partner saves a new version while the dialog is open,
  edit mode ends and the dialog closes, dropping its options (they still
  count). Rare: it needs a partner turn to finish during the minute it takes.

### Keeping images when the partner rewrites

The partner rewrites the whole draft on every `save_draft`, so it could drop
an image by accident. `save_draft` compares the new content with the current
version (`droppedImages`, `lib/draft-images.ts`, which reads Markdown images
the way the editor writes them: escaped brackets and parentheses, `<url>`,
titles) and refuses a version that leaves an image out, unless that image's
URL is in the new `removedImages` argument. The refusal lists the missing
images' Markdown and URLs so the partner can put them back or, when the writer
asked, list them. Both the chat and Autopilot prompts say to keep images and
how to remove one. In the chat the refused save shows as "Writing the draft
didn't work", followed by the retry.

### The partner's images

- **Setting.** Blog → Settings → Writing → "Partner can add images"
  (`publications.writer_images_enabled`, migration 0027, default on for every
  blog). Stories with no blog always allow it.
- **Gate.** `WriterAgent.imagesAllowed()` checks it each turn (and needs
  `FAL_API_KEY`; if the blog can't be read, no images that turn). Only then do
  the tools include `generate_image` (`tools/image-tools.ts`) and the prompt
  include `IMAGE_GUIDELINES`. When the blog turned it off, the chat prompt
  says so instead (`IMAGES_OFF_NOTE`): without it, a partner that had made an
  image earlier in the chat took the missing tool for a glitch and offered to
  retry. This applies to the chat, Autopilot
  (`handleAutoWrite`) and assistants writing through MCP; Talk never gets it.
- **Tool.** `generate_image({ prompt, alt, aspect })` makes one Nano Banana
  image through `makeStoryImages` (trigger `agent`, or `scout` in Autopilot),
  counted against the writer's daily images, and returns `![alt](url)`. The
  image isn't in the draft until the partner saves a version with it. In
  local dev (no `IMAGE_BASE_URL`) its URL is a path on the app
  (`/api/images/…`), since the agent has no request origin. Chat line:
  "Making an image…" / "Made an image".
- **Limits.** Besides the daily images, one chat turn can make at most 4 and
  one Autopilot run 3 (`MAX_IMAGES_PER_TURN`, counted before each call so
  side-by-side calls count too); after that the tool answers "That's enough
  images for this post". The run's abort signal reaches the fal call, so an
  Autopilot run that hits its 9-minute limit stops waiting for images.
  Autopilot is told to save the full text draft first and add images in a
  later save, so a slow image can't cost the post. API and MCP
  `generateDraft` jobs run through Autopilot's path, so they follow the
  blog's setting too and report as `scout`.
- **Instructions.** Add an image only when it truly adds: to explain
  something complex (a process, a system, a comparison, numbers that read
  better as a chart) or to make an important message land. Never decoration;
  most posts need none or one, rarely more than three. Labels and numbers must
  come from the post. Never the post's first line (the publish tool takes the
  first line as the hook). If it fails or the day's images are used up, carry
  on without.

### Updating a live post

- A live story can be edited by hand and given a new image; the partner can
  revise it too. None of that touches the post until it is updated.
- The writing room tracks whether a live story changed: a hand edit saved
  while it's live (a save left over from before it went live doesn't count),
  a new image, or a version newer than the live one (the highest `is_final`
  draft). Then the header's Share becomes an amber "Update post". The hand-edit
  part lasts for the visit only; after a reload only a newer version shows it.
- The dialog's "Update the post" calls `publishDraft` with the post's own
  slug, author, hook, summary and tags (`fetchCmsPost`), the blog and the
  version on screen. The server updates the existing CMS post because the
  session has a `cmsPostId`; no publish quota is used.
- The partner can't publish a live story again from the chat. Its
  `publish_to_cms` tool only creates posts, so it refuses any story with a
  `cmsPostId` and tells the writer to use "Update post". It checks the post id,
  not the phase: saving a new version moves a published story back to
  `revising`. While it posts, it sets the phase to `publishing`, as the room's
  publish does, so the two can't both create a post.
- Every chat turn in a live story carries a "Live Story" note in the writer's
  prompt (`buildSystemPrompt({ live })`), whatever the phase: new versions
  don't change the post until "Update post", and `publish_to_cms` is off
  limits. The `published` phase prompt no longer just congratulates: a writer
  back in a live story to revise it gets a revision. Assistants writing
  through the Agents API don't get the note (they have no room button).
- Only the newest version can go out. Updating keeps version 1 and the one
  published and deletes the rest (`finalizeDraft`), so an older version would
  delete newer work; the dialog says to open the newest one instead.
- The status line is always rendered, so a screen reader hears "The live post
  now shows your latest version." The button stays (as "Updated") so focus
  isn't lost.

### Deleting a story

From the writing room's More menu, or the trash button on a Stories row.
Deleting archives the session (`PATCH { status: 'archived' }`), as classic
does: it leaves every list, and a live post stays on the blog.

### Voices

The writer's own voices can be edited (name, a line about it, the
instructions), copied and removed; a built-in voice can be copied to edit.
"Describe a voice" writes one by hand. Removing one tells the writer which
blogs fall back to the default voice and whether they lose their default.

### Clearing ideas and removing topics

- Stories' Ideas group has "Clear ideas": dismiss the new and reviewed ideas,
  or delete every idea (promoted and dismissed included), for the blog in
  scope or all blogs (`POST /api/ideas/bulk`). Stories started from an idea
  stay. Both ask first.
- Autopilot's topics panel has a remove button beside each topic
  (`DELETE /api/topics/:id`). It removes at once and says so in a toast; the
  ideas it found stay.

Tests: `test/fal-images.spec.ts`, `test/images-http.spec.ts`,
`test/image-quota.spec.ts`, `test/draft-images.spec.ts`,
`test/image-tools.spec.ts`, `test/inline-image-prompt.spec.ts`.

## Talk: live voice with the writing partner (prototype)

The writer can talk a story through out loud instead of typing: before the
first draft, while the plan is still forming, and after each draft, to decide
what to change. Talk covers ideas, questions, quick research and reactions to
the draft. When the writer is ready for the draft (or the changes), the call
ends and the text chat writes it as usual: the first draft, or a new version. Built on branch `claude/voice-mode-v2-ux-857f31`.

**Why GPT-Live.** We compared Gemini Live, ElevenLabs (Speech Engine and Eleven
Realtime) and OpenAI (gpt-realtime-2.1 and GPT-Live). The writer wanted a
realtime speech-to-speech model, not speech-to-text-to-speech. GPT-Live
(`gpt-live-1.1`, about $0.05 a minute while talking and $0.02 while idle) is
full duplex (it can listen while it speaks, so backchannels and interruptions
feel natural) and has *client delegation*: when it needs facts it hands the
task to our server, keeps talking ("give me a minute to look that up"), and
speaks our answer when it arrives. That lets Claude and our existing research
tools stay the brains behind the voice. Eleven Realtime runs its own LLM and
can't call Claude; Gemini Live's tools would mean rebuilding ours for it.

**Who sees it.** Everyone when `TALK_ALLOWLIST` is `*`; otherwise only the
users it lists (Clerk user IDs or emails, comma-separated). Either way only
when the `OPENAI_API_KEY` secret is set. `TALK_ALLOWLIST` is a var in
`apps/web/wrangler.jsonc` (`*` in production); locally `.dev.vars` overrides
it. Emptying it and deploying, or deleting the secret, turns Talk off.
`GET /api/me` returns `talk: true` for them.

**Limits per plan** (`packages/shared/src/tiers.ts`): `talkCallsPerDay`
(Creator 3, Growth 10, Enterprise 30 calls per UTC day, counted exactly by the
writer's `TalkQuota` Durable Object, which shares `DailyQuota` with
`ImageQuota`; a call that fails to start is given back) and
`talkMinutesPerCall` (below). At about $0.05 a minute, a Creator's worst day
is about $1.50 of GPT-Live plus the Claude lookups.

**Analytics.** `Talk Started` when the call goes live, with `revising` (the
story already had a draft); `Talk Ended` with
`reason` (typing, draft, time_limit, safety, dropped, left, or closed when
the partner handed over, another tab took over, or our server ended it) and
`seconds`. In the writing room the mic takes the send
button's place while the message box is empty and no turn is running, with or
without a draft.

**How a call works.**

1. The browser asks for the mic, makes a WebRTC offer with an `oai-events`
   data channel, and posts it to `POST /api/sessions/:id/talk`.
2. The story's `WriterAgent` (`handleTalkStart`) creates the GPT-Live session
   with client delegation on (`agent/talk/live-api.ts`), then attaches to it
   as a *sideband* WebSocket. What the voice model knows (`prompts.ts`):
   - Its instructions: the persona prompt, either for planning or, once the
     story has a draft, for talking about changes (and, if the post is live,
     that a new version changes it only through "Update post"). With a draft
     they end with the current draft itself, up to about 9,000 tokens (some
     27,000 characters of English); past that it is told the backend has the
     rest. GPT-Live caps instructions at 16,384 tokens and can't change them
     after the call starts, but keeps them when it condenses a long call (past
     90% of its 128,000-token context it restarts the voice engine with the
     instructions and about 8,192 tokens of recent history). The draft comes
     last so that, if anything were cut, it would be draft text, not the rules.
   - Its starting history: as much of the text chat as fits, newest first.
     GPT-Live takes at most 128 messages and 8,192 tokens there; we send up to
     120 messages and about 6,000 tokens. Only text is sent (not tool calls).
   We can't run OpenAI's tokenizer in the Worker, so `estimateTokens` guesses
   on the high side: three ASCII characters a token (English prose averages
   about four), and a whole token for any other character (close to Chinese
   and Japanese; generous for Hebrew or Russian). Titles are capped too.
   Talking about changes, the partner keeps track of the ones agreed, sums
   them up when the writer seems done, and hands off only after a yes (or an
   outright "make them now"); agreeing to one change isn't a hand-off.
   Claude, behind it, always gets the whole chat. Audio flows browser↔OpenAI directly; the browser's data channel
   may only send `session.close`.
3. `TalkSession` (`agent/talk/talk-session.ts`) listens on the sideband. It
   keeps a timed transcript of both sides (`lib/talk-transcript.ts`, shared with the browser's captions). On
   `session.delegation.created` (which carries no task text) it waits 700 ms
   for the transcript to catch up, then gives Claude (`claude-sonnet-5`) the
   transcript, the whole text chat and the chat's research tools: web and news
   search, read a page, quick answers and deep research (`backend.ts`). Once
   the story has a draft it also gets the chat's own read-only draft tools
   (`get_current_draft`, `get_draft`, `list_drafts`; never `save_draft`), so it
   sees edits the writer made during the call and earlier versions. Whether
   there is a draft is checked on every lookup. Claude's short spoken answer
   goes back as `session.commentary.append`, cut into chunks under the 500-token
   limit; the research and its sources are kept as notes. Delegations run one
   at a time, with at most 8 waiting. A call lasts at most as long as the
   writer's plan allows (`talkMinutesPerCall` in `packages/shared/src/tiers.ts`:
   Creator 10, Growth 30, Enterprise 60 minutes). The Worker passes the
   allowance to the agent in the `x-talk-max-minutes` header; at the limit the
   call ends like "Back to typing" (a hand-off already under way still writes
   the draft or the changes). The browser shows a countdown in the last minute.
   While a call is open the agent holds the Agents SDK's `keepAlive()` (an
   alarm every 30 s). Between lookups nothing reaches the Durable Object except
   OpenAI's events on its own outbound socket, and after 15 minutes an outbound
   connection no longer keeps an object from being evicted, so without the
   heartbeat a quiet stretch of a minute or two could drop a long call.
4. The call ends in one of three ways: "Back to typing", "Write the draft"
   ("Make the changes" once there is a draft), or Claude deciding the plan or
   the changes are settled (it calls `start_writing_draft` with a brief), in
   which case GPT-Live says so before we close. We send
   `session.close`, and hang up if OpenAI doesn't confirm within 10 seconds.
   "Back to typing" always wins: pressed while the partner is handing over, no
   draft is written. Each end request names its call (`liveSessionId`), so one
   tab can't end another tab's call.
5. `finishTalk` adds the conversation (one message per side in turn, tagged
   `metadata.source: 'talk'`) and the research notes to the chat. When the
   writer asked for the draft, it then runs a normal writer turn from the
   conversation and the brief: the first draft, or, when the story already has
   one, the agreed changes saved as a new version.

**What the writer sees.** The call takes the message list's place. A drop of
molten metal (echoing the logo's amber dot) glows with the partner's voice and
sends a thin ring out when the writer speaks; both levels come from the audio
and are set as CSS variables each frame, so the panel doesn't re-render. The
partner's latest line is set in the writing face (Literata), the writer's
smaller and quieter below it. The orb stays in one place while the rest
changes below it.

While the partner looks something up, sparks circle the drop and the status
line says what it is doing ("Searching the web…", "Reading the page…",
"Reading the draft…"). Each step shows in a small trail as it happens: the
tool, its query, page host, question or draft version, then a check (or a
cross if it failed). Reading a draft never adds its citations as finds. Deep research adds
"Deeper research takes about a minute." The sources found collect as chips
(the page's host, linking to it) for the rest of the call; the twelve newest
are kept and the panel shows the last six. If the browser blocks the partner's
audio, the panel offers "Tap to hear your partner".

The steps come from the server: `TalkActivityTracker` (`agent/talk/activity.ts`)
wraps the research tools for each lookup and broadcasts a full snapshot
(`{ type: 'talk-activity', liveSessionId, busy, steps, sources }`, types in
`lib/talk-activity.ts`) on the story's agent WebSocket, the one the text chat
already uses. `useWriterChat` passes messages the chat client doesn't handle to
`useTalk`, which keeps only those for its own call.

**Limits and open questions.** The transcript is OpenAI's speech recognition,
so names may be misheard; the hand-off message says so. The voice model sees
the draft as it was when the call started; edits the writer makes during the
call reach it only through Claude's lookups, and the instructions ask it to
delegate when the writer says they changed the draft. Interrupting GPT-Live
does not cancel a lookup already running. A call lives in the Durable Object's
memory: if the object restarts, the call drops and the conversation so far is
lost. If our sideband connection drops, we hang the call up (otherwise the
writer would keep talking with nobody answering lookups or saving what is
said). When the plan's limit ends a call, the browser says "Calls on your plan
last up to N minutes. What you said is in the chat." Whenever a call closes
without the writer asking for any other reason (that, another tab taking
over, or the partner handing over to the draft), it says "The call ended.
What you said is in the chat." A deploy restarts the Durable Object within
about five minutes, which drops any call in progress. The browser also ends a call it cancelled while connecting, once the
server has started it, so an abandoned start doesn't stay open. Not yet tried against the live
API; `Talk session started` (`setupMs`) and `Talk delegation answered`
(`backendMs`) in the logs measure latency.

**Code.** Server: `agent/talk/*`, `lib/talk-transcript.ts`, `WriterAgent.handleTalkStart / handleTalkEnd /
runTalkDelegation / finishTalk`, `api/talk.ts`, `lib/talk-access.ts`. UI:
`v2/pages/write/useTalk.ts` (WebRTC, voice levels, captions, research
activity), `TalkPanel.tsx` (the orb, status, last line from each side, the
research trail and sources, the two ways out), `ChatPane.tsx`,
`lib/talk-activity.ts`, `agent/talk/activity.ts`.
The feature is called Talk because "Voice" already means writing styles.
Tests: `test/talk.spec.ts`. API: [API_GUIDE.md](API_GUIDE.md#talk-live-voice-with-the-writing-partner-prototype).

