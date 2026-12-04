# 04 · Calm

A fourth dashboard direction, made after the first three (The Line, One Box,
Front Page) were rejected as too text-heavy. Static prototype: open
`index.html` in a browser. No server or network needed. Switch between a
brand-new account and a returning writer with the Demo pill (or `?demo=new`).

## The idea

Copy what AI writing tools do (Perplexity, Manus, Copilot, AirOps): one large
"What do you want to write about?" box in the middle of the screen. Then show
only what needs the writer, as a few cards. Everything else is one click away
in a four-item rail: Home, Stories, Blog, Voice.

Every rail item is either the writer's own (Stories, Voice) or a blog's
(Blog). Autopilot is not in the rail: topics, ideas and the schedule belong to
one blog, so Autopilot lives inside that blog (Blog → Autopilot, with a
"← Working Draft" link back). Home's "Ideas for you" links to it when one blog
is picked.

## One home, two scopes

The top-left switcher picks the scope: **All blogs** or one blog. Every screen
keeps the same layout in both scopes; only the content is filtered.

- **All blogs:** cards and story rows carry a small coloured blog tag, and
  Home ends with a "Your blogs" row of live thumbnails with one status line
  each ("1 ready · 1 drafting"). Blog shows all blogs as large cards. New
  stories start with **no blog** unless you pick one.
- **One blog:** exactly the original Calm screens for that blog. New stories
  start on that blog.
- With a single blog the switcher simply shows that blog; "All blogs" becomes
  useful from the second blog on.

## Writing without a blog

Writing never needs a blog (a writing session's blog is optional in the data
model too). Stories without one are tagged "No blog" and copy out as Markdown,
HTML, LinkedIn or X.

- The composer always shows "For [blog ▾]" once you have a blog. "No blog,
  just write" is the first option.
- The tag above a draft's title is a picker: move the story to any blog, to no
  blog, or to a new blog (the start-a-blog flow then ends with "Back to
  ‘[story]’" and the story is on the new blog). The blog only decides the voice
  and where it publishes, so nothing is locked in. Published stories keep a
  plain tag.

## Before you have a blog

- The switcher is a dashed **Start a blog** button; the Blog tab has a dot.
- **Home:** the composer plus a four-step checklist (write, voice, start your
  blog, ideas every morning). The last two are optional; the blog step shows a
  fan of previews already carrying "Your blog".
- **Blog tab:** "Your own blog, ready in a minute." next to a live browser
  preview that cycles through all eight Looks (or pick one by name).
- **Autopilot** has no page yet: it arrives inside your first blog ("Give me
  ideas" opens the Blog invitation). In the data model topics and ideas belong
  to a publication; an account-level Autopilot would need a backend change.
- **Publish dialog:** the destination is replaced by "Publish it on your own
  blog · Start a blog". After the blog is created, the flow ends on
  "Publish ‘[story]’", which reopens the dialog pointing at the new blog.

## How you get a blog

A full-screen flow with the live preview always on the right (on top on a
phone):

1. **Name** – name and optional one-liner. The preview's masthead and the
   address (`fieldnotes.hotmetalapp.com`) update as you type, with an
   "Available" check.
2. **Look** – eight thumbnails, each already showing your name and your own
   story titles. "See a real Press Machine blog" opens the real template
   screenshot.
3. **Ideas** – topic chips plus "Find me ideas every morning" (on by default,
   suggest-only).
4. **Setting up** – honest progress (reserve address, apply look, go live),
   because creating a blog provisions a real EmDash site. You can close it and
   keep writing; a toast says when it's live.
5. **Live** – drawn check, type-sort confetti, then "Write your first story"
   (or "Publish ‘…’" if you came from Publish) and "See my blog".

## Screens

- **Stories:** one list with a sliding filter (All / Ready / Drafting / Ideas /
  Published). Each stage has its own dot, which fills as the story moves on.
- **Writing room:** draft in the middle, stage stepper on top, conversation in
  a closable side panel (a bottom sheet on phones). The blog picker sits above
  the title. A green "Editor pass" pill opens the before/after edits.
- **Publish:** destination (switchable when you have several blogs), now or
  schedule, or take it elsewhere from four tiles.
- **Blog (one blog):** large live preview, eight Look thumbnails drawn with
  your name and stories, a floating "Use this look" bar while you try one.
- **Voice:** "Learn my voice" first, then three built-in voices with a sample
  sentence. In All blogs it sets your default; in one blog, that blog's voice.
- **Autopilot (inside a blog):** one sentence with tappable parts, an on/off
  switch and "Lately". Switching blogs in the top-left shows that blog's
  Autopilot; switching to All blogs goes back to the blog list.

## Look previews

The eight Looks are drawn in CSS (sized with container-query units), not
screenshots, so they can show the writer's own blog name, tagline and titles
at any size: from the 76px fan in the checklist to the full preview. Each
imitates its template: Press Machine's newspaper masthead, One Signal's dark
mono layout, Cover Stock's red covers, Horizon's timeline numerals, Poster's
huge condensed headline. The five real templates also link to their actual
screenshot in `img/`.

## Micro-animations

Staggered entrance on every screen; sliding active pill in the rail and the
filters; a placeholder that types example topics; the send button turns amber
when there is text; idea cards slide away and the rest reflow (FLIP); the
setup ring fills; checkmarks draw themselves; pulsing "ready" dot; typing
indicator from the writing partner; preview fans spread on hover; blog
previews crossfade between Looks; the name bumps in the address as you type;
spinner-to-check build steps; the publish button fills, then "type sorts"
(H-O-T-M-E-T-A-L) burst out of the check mark. Everything respects
`prefers-reduced-motion`.

## Real vs demo

Navigation, scopes, filters, Not for me, Write this, choosing a Look, the
start-a-blog flow, voice learning, the Autopilot sentence and publishing all
work locally and reset on reload. Publishing, copying, chat replies, blog
creation and voice learning are mocks and say so. Content is demo data based
on the real Working Draft, Looking Ahead, Hot Metal Story and Catalyzed blogs.
