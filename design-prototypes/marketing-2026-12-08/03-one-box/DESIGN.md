# 03 One Box: design notes

## Originality gate (written before coding)

**Generic answer this must not collapse into.** A centered "AI chat" landing
page: big headline, a prompt bar that does nothing, a browser-framed dashboard
screenshot, a logo strip, then a 3x2 grid of icon feature cards and a purple
gradient. Also the local trap: re-skinning the dashboard and calling it a
marketing page (rail, pills, soft cards everywhere).

**Content-native rule.** Ask -> answer. The page is a calm conversation a
writer has with the product. Every section opens with the writer's own
question (set in Literata italic, because the writer's words are always
Literata), answered by a short Bricolage headline and ONE live product moment.
The hero box is the first question ("What do you want to write about?") and it
actually answers: type or pick an idea and a story begins under it.

**First-viewport silhouette and type roles.** Blurred, the fold reads as: a
thin nav line, one small grey kicker, a two-line centered Bricolage headline
(500, tight tracking), one quiet sub line, then a single large white rounded
box with a soft shadow, three small chips beneath it, then one amber pill CTA
with a text link beside it. Nothing else. Roles: Bricolage Grotesque = the
product talking (display, answers); Geist = interface and explanation;
Literata = the writer (questions, drafts, voice samples, blog titles).

**Invalidating fallbacks (if any of these appear, the concept failed).**
- A screenshot or browser frame anywhere.
- An icon card grid, logo strip, numbered 01/02/03 sections, testimonials.
- A box that is decorative only, or a demo that cannot be reset or run by
  keyboard.
- Gradient blobs or glass; amber used for decoration instead of action/"now".
- Paragraph walls: more than ~25 words per section outside the stage.

**How it still serves the page's job.** H1 + box + "Start writing free" are
all in the first viewport at 1440x900 and 390x844. Trying the box is optional:
it plays inline, is labeled "Demo", never navigates or blocks scrolling, and
ends on "Like it? Start writing free". All copy is real HTML text; the sticky
stage is an enhancement, and without JS (or on mobile) each answer sits right
under its question.

## Tokens (prototype-only)

| Token | Value | Role |
|---|---|---|
| `--bg` | `#faf9f7` | warm paper, page |
| `--surface` | `#ffffff` | the box, cards in moments |
| `--sunk` | `#f3f1ed` | the stage, chips, quiet fills |
| `--ink` / `--ink-2` / `--ink-3` | `#1c1917` / `#57534e` / `#78716c`* | text levels |
| `--line` / `--line-2` | `#ece9e4` / `#e2ded8` | hairlines |
| `--amber` | `#d97706` | live dots, focus, "now" |
| `--amber-2` | `#b45309` | primary CTA fill (white text 5:1) |
| `--amber-soft` / `--amber-line` | `#fdf3e4` / `#f4d3a5` | focus glow, "ready" states |
| `--mono` | JetBrains Mono, then ui-monospace | code, API paths, look details |
| radius | 18px cards, 26px the box, 999px buttons/chips | |
| ease / spring | `cubic-bezier(.2,.8,.2,1)` / `cubic-bezier(.34,1.45,.55,1)` | |

*The app's `--ink-3` (#a29c96) fails AA on paper for body-size text, so the
page uses #78716c for readable faint text and keeps #a29c96 only for
decorative marks and placeholders.

## Type roles

- Display: Bricolage Grotesque 500, letter-spacing -0.035em; H1 clamp(2.5rem,
  5vw, 4.5rem); H2 clamp(2rem, 3.4vw, 3rem).
- UI/body: Geist 400/500, 15-18px.
- Writer's words: Literata (questions in italic 400; drafts and titles 400/500;
  "your voice" sample in italic).
- Max two weights visible per block (400 + 500).

## Signature moment

The hero box works. Enter an idea (or click a chip, or press the Talk mic) and,
one step at a time under the box: the partner's first question about the angle
and a short answer in the writer's words, three sources landing, the first two
sentences of a draft streaming in Literata, then the publish moment (blog card
in the Editorial look with an ink check and LinkedIn/X). Ends on one line,
"Like it? Start writing free"; the header control becomes "Reset demo".
`#demo` in the URL jumps straight to the finished state.

## Round 1 revisions

- Hero box reads as paper: Literata 24px placeholder and text, amber caret;
  Talk and send are neutral (send turns ink). The demo label lives under the
  box as one line ("Demo · Try:" + three idea links). One primary path: the
  amber "Start writing free", with "Free plan. No credit card. · See how a
  story comes together" as quiet text. Pill buttons lost the orange glow.
- Stage: no beige panel; each moment is one white surface on paper. Two peaks
  (voice sheet with a 34px Literata line; one large blog look with a name
  selector); assistant and companies are compact. Talk's 3D orb is gone (flat
  ink waveform; the live dot is the only amber).
- Amber discipline: primary CTA, caret/focus, the Talk live dot, "your voice",
  "Ready for review", "2 questions waiting", and the active step of the story
  line. Company avatars are ink/stone/amber neutrals.
- "How a story comes together" is one neutral line of five steps; steps fill
  in ink and only the current step is amber.

## Round 2 revisions

- Hero has one focal point, the box: darker Literata placeholder, heavier
  shadow, send turns amber as soon as there is text. No badge on the fold;
  "Try:" ideas are plain italic links. Subhead is one line. Under the box, a
  small "Start writing free" pill with "Free plan. No credit card." beside it
  (the nav keeps its own CTA). The "How a story comes together" heading peeks
  above the 900px fold. The playback panel is labeled "Demo · nothing is saved".
- Stage moments are bigger (560-640px, about 51-58% of content width) with a
  4fr/7fr grid that pulls the text column in. Talk is the one dark card (ink
  call screen) so framing varies; voice and the blog look are the two peaks.
- "How a story comes together" is no longer a strip: it is one Literata
  sentence of five clauses that light up in turn (the current clause in ink
  with a 2px amber underline). Same five steps, same heading.
- Answer headings are statements: "Yes. Say it out loud.", "Yes. It sounds
  like you.", "To a blog worth owning.", "It can. Let it run.", "Yes. Start a
  story from Claude.", "Every company blog, in one place."
- Craft: speech-bubble icon and "Hot Metal connected" (no "MCP") in the
  assistant header; one neutral pill style for all Northwind statuses;
  "Learned from..." sits inside the voice card as its header; edge fade on the
  mobile look-name rail; the closing section is a real composer whose idea
  plays in the hero demo.
- Amber only on the primary action plus at most one live signal per moment
  (Talk live dot, the Drafting spinner, the active story clause). Status
  pills, labels, avatars and the demo end panel are neutral.

## Polish pass (final)

- One stage frame: every moment uses the same frame (`.surf`: width up to
  680px, 31rem tall on desktop, 24px radius, white, one shadow). On the sticky
  stage the frame is drawn once (`.stage::before`) and stays put; only the
  content inside crossfades. Talk keeps its dark surface as the single
  exception. Inline (full-page and mobile) rows are about 80px apart.
- The blog looks sit inside the frame with the name rail under them; the
  repeated features caption is gone (the answer text says it once).
- Hero: the box is the focal action; "Start writing free" under it is an
  outlined ink button with the microcopy. Amber stays on the nav CTA and on
  send while typing.
- Demo: compact and contained under the box. One step at a time (a 4-segment
  progress mark + label), ending on the Field Notes card with an ink check and
  a single "Like it? Start writing free" line. Reset is the control in the
  demo header (and Escape in the box).
- Closing composer is the same `.box` as the hero (field edge, caret, Talk,
  send); its idea plays in the hero demo.
- Cuts: How eyebrow (heading kept, sentence shortened to five short clauses),
  FAQ eyebrow, the API code line (now plain words), green statuses (ink check),
  Autopilot topic pills. H1 tracking loosened to -.033em.

## Round 3 (user revision: less text, one focal moment per screen)

Supersedes the polish pass where they differ.

- Fold: no CTA pill under the chips (the amber nav CTA stays); one quiet
  "Free plan. No credit card." line. Send is live amber at rest; an empty box
  plays the first idea. H1 is Bricolage 400 at -.02em (same size). The top of
  the payoff page peeks below the box at 1440x900.
- Payoff page (`#how`): one 740px blog page in Literata under the box (blog
  name, date, headline, three paragraphs in Maya's voice, "Published to your
  blog · Share to LinkedIn / X"). A one-line flow ("You talk it through →
  ... → publish") sits above it; the H2 "How a story comes together" stays as
  a visually hidden heading. The demo drafts into this page (skeleton → words
  streaming) and publishes it, so the demo ends on the page. The old thumbnail
  and the dimmed story sentence are gone.
- Stage: one surface each, sized to content. Talk dark card; voice on the page
  with hairlines only; the blog look preview is its own surface; Autopilot,
  assistant and Northwind are content-height white cards; Northwind modes are
  one quiet text label per row. The persistent white frame is gone.
- Copy: each moment is question, short answer, one supporting line. The
  agents link points to /ai-agents.
- Craft: line-clamped look headlines get bottom padding so descenders never
  clip; the mobile look strip starts at "Starter"; "Try:" stays with the
  first idea on mobile.

## Round 4 (user revision: sign-up sheet, walkthrough, two new pages)

Supersedes earlier rounds where they differ.

- Hero ends at the box. Send, Enter, a chip or Talk opens a sign-up sheet
  (native `<dialog>` with `showModal()`, dimmed page behind): "You're two
  clicks from your first story.", the idea quoted back in Literata with "We'll
  keep it for your first story.", one amber "Create your free account", "Free
  plan. No credit card." and a close button. Escape, the close button or a
  click on the dimmed page closes it; Tab cycles inside it; focus returns to the
  box it came from. An empty submit uses the first chip's idea. The closing
  composer does the same. The run panel, payoff page, flow line, demo scripts
  and `#demo` are gone. `#signup` opens the sheet for screenshots. On screens
  under 480px the placeholder is "What will you write about?" so it stays on one
  line. On desktop the fold fills the viewport, so nothing peeks under the box.
- "How a story comes together" (`#how`): a six-step index on the left (Ideas
  find you, Talk it through, Research, Draft in your voice, Edit together,
  Publish) and one fixed 300px product frame on the right. The active step
  shows its one-line description; there are no numerals or progress dashes.
  It plays by itself (4.3s a step) while in view, pauses on hover or focus,
  and stops for good once someone clicks a step. The steps are an ARIA
  tablist (arrow keys, Home and End). Maya's $9 to $29 story is the thread.
  With reduced motion or no JS, all six frames show at once in a grid, each
  with its caption. On mobile the frame sits above the index.
- Consistency ("Hot Metal keeps going."): replaces the old Autopilot stage
  scene. A real control card: mode (Suggest ideas to me / Draft for my review /
  Write and publish) and schedule (Several times a day / Every day / Every few
  days / Weekly) are radio groups; the week strip and the three rows (labels
  and statuses) update.
- Written for your audience: one idea, then two cards side by side ("For
  first-time founders", "For freelancers setting rates"), each with an angle
  and a different opening line in Literata. There are no metrics or scores.
- Stage: four scenes (Talk, voice before/after, blog looks, assistant teaser
  linking to agents.html). Every scene is the same 680 x 496 frame at the same
  anchor, white except Talk. The dots are gone; the left-column questions are
  the index. The stage column's padding matches the step padding, so the frame
  does not shift on the first or last step, and the section ends with enough
  room that the next section never shows beside the pinned frame.
- Blog looks are full-size cropped slices: masthead, headline and opening
  paragraph in real type (Literata, Geist, Bricolage at 15-17px body), cropped
  with a soft bottom fade inside the white card. On mobile they reflow at the
  same sizes and crop; they are not scaled down. Switching looks crossfades.
- Only one answer starts with "Yes." (Talk). Voice is "It sounds like you.";
  the assistant answer is "Right from Claude."
- Companies teaser: its own section with the Northwind card, linking to
  companies.html. The FAQ dropped "Will it sound like me?" and "Can my AI
  assistant use Hot Metal?" No ideas/Autopilot question was added (the
  consistency section covers it). FAQ answers no longer start with "Yes."
- New pages share the nav, footer and base CSS (built from one source, so they
  stay in sync). "Hot Metal" links to index.html; the nav's For companies / For
  agents link to the pages (marked `aria-current` there); How it works,
  Pricing and FAQ link to `index.html#...` from the subpages.
  - companies.html: H1 "Scale a content machine." with the Northwind card, then
    five sections (blog by blog; Autopilot and semi-autopilot schedules; API,
    MCP and RSS with archive import; LinkedIn and X; Growth and Enterprise
    plans with mailto:hello@hotmetalapp.com) and a closing CTA. It does not
    mention team collaboration, SSO, templates, logos, testimonials or stats.
  - agents.html: H1 "Write with Hot Metal from your assistant." with the
    assistant card. Then: the connector in three steps (URL with Copy, access
    and permissions, the sentence to say) and the public skill; what an
    assistant can do; the API (base URL, bearer `hm_…` key, OpenAPI link);
    what the API can do; and a curl import example. Closing CTA. No content
    is hidden (no scroll reveals on this page).
- Mono is JetBrains Mono (latin subset, OFL, copied from a local font file
  already on this machine), with ui-monospace as the fallback.

## Round 5 (user revision: break the metronome, size to content)

- Left/right pairings are down to three on home: the walkthrough,
  consistency (flipped, artifact first) and Talk. The sticky stage is gone;
  each moment is its own section and wakes when it scrolls into view. The
  italic questions still carry the story.
- Voice sits on the bare page: the generic line struck through, then "the
  same thought, in your voice" in Literata italic at display size.
- Audience sits on the bare page: one idea, one hairline running down between
  the two openings. No white cards.
- Blog looks are the visual peak: 1104px wide and centred, each look shown at
  1.28x on wide screens. Each look fades to its own background colour
  (`--lb`), which fixes the muddy One Signal bottom. The short looks got one
  more sentence so every look reaches the crop.
- The assistant and companies moments are now one text band with two links
  (agents.html, companies.html). No chat card, no Northwind card on home.
- Size to content: walkthrough panels stack in one grid cell, so the frame is
  as tall as the tallest step (286px at 1440). On a phone the draft keeps one
  paragraph, so the ideas step no longer leaves a void.
- Mockup metadata is cut to one line: "Ideas for Field Notes", "Research · 3
  sources", "Draft · in your voice", "Editing together", "Published". The
  word "example" appears once per page (Northwind on companies).
- Defects: same placeholder on desktop and mobile ("What will you write
  about?"); the "Or bring your own idea" pill sizes to its text; code blocks
  never wrap, so the curl URL stays on one line and the block scrolls
  sideways; the companies Look row shows an "Aa" type specimen on the look's
  paper colour instead of a checkbox-like swatch; "custom voices" on both
  pages.
- companies.html: hero keeps the Northwind card. Two alternating rows (each
  blog its own voice; schedules, flipped), then one centred moment: a post
  flowing out to its blog, LinkedIn, X, the RSS feed and your own agents
  (`GET /publications/{id}/posts`), with archive import in the copy. Growth
  matches home; Enterprise lists unlimited blogs, posts and custom voices,
  plus support and an SLA.
- agents.html: the hero artifact is the connector setup itself: the URL with
  Copy, which blogs it may use, whether it may publish, LinkedIn and X as
  separate switches (real `role="switch"` buttons), "Revoke access any time"
  and the skill link. Then two rows: four abilities, and the API (capabilities
  in one sentence, base URL and auth as comments in the curl card, OpenAPI
  link). The duplicate chat and the "Blogs, drafts and posts" card are gone.

## Round 6 (founder review: no small text before big text)

The rule for all three pages now: a section starts with its heading, and
nothing small sits above something big. Small text may follow big text. This
supersedes the italic-question device from rounds 3 to 5 and the per-round
notes above that mention kickers, chips or "Free plan. No credit card."

- Hero: no tagline above the H1, no "Try:" chips, and no forced
  full-viewport height, so the walkthrough follows at normal section rhythm.
  Under the box: "Free plan. No credit card needed." at body size in ink-2.
- "The blogging platform for the AI era." is now the H2 of the closing
  section above the last writing box, and leads the home `<title>` and meta
  description.
- Every italic question kicker is gone (walkthrough, consistency, audience,
  Talk, voice, looks, ways band, pricing, and both subpages), as are the
  "Hot Metal for companies / for agents" eyebrows.
- Walkthrough heading: "How Hot Metal helps you write." (`#how` kept). Frame
  bars read like the product ("Field Notes · Ideas", "· Sources", "· Draft",
  "· Published"), not captions. Research sources show the title first, then
  the kind.
- "Partner" is gone everywhere. Hot Metal asks the questions; Talk is "a live
  call with Hot Metal". The Talk transcript has no speaker labels: your lines
  are Literata italic on the right, Hot Metal's are sans on the left (speaker
  names stay for screen readers).
- Audience: heading, one line ("Before it drafts, Hot Metal asks who the post
  is for and shapes the angle for them. One idea, two readers:"), then the two
  Literata openings, each followed by a small attribution
  ("— for first-time founders"). The idea line, fork and "Angle:" lines are
  gone.
- Voice: no labels. The generic sentence is smaller, grey and struck through
  as a whole (the strike draws in). A short hairline drops from it to the big
  Literata line. "Not this, this" reads without a caption. The answer line is
  the coordinator's "Point it at your blog and it learns how you write."
- Sign-up sheet: no "Your idea" label; the quote leads and "We'll keep it for
  your first story." follows. An empty submit opens the sheet without a quote
  (heading, button, fine print), so nothing is invented for the user.
- Plan names are set as real card headings (Bricolage 21px, ink), not grey
  captions.
- companies.html: the flow's post card shows the title first and the blog name
  after it. agents.html: the code card's bar says "curl"; product labels
  ("Connector URL", "Blogs it can use", "What it may do") stay because they
  are the product's own UI.

## Structure

Home: 1. Nav, 2. Hero box (opens the sign-up sheet), 3. How Hot Metal helps
you write (index + frame), 4. Consistency (flipped pairing), 5. Written for
your audience (bare), 6. Talk (pairing, the dark card), 7. Voice (bare,
display type), 8. Blog looks (wide, centred), 9. Assistant and companies text
band, 10. Pricing, 11. FAQ (4), 12. "The blogging platform for the AI era."
and the closing box, footer. Plus companies.html and agents.html.

Source: the three pages are built from shared parts (`base.css`,
`common.js`, nav and footer) by `_build/one-box-src/build.py` (run it from
that folder). Each page stays one self-contained HTML file with inline CSS and
classic JS.

## Motion

- Hero: rise-in stagger. Sheet: spring in, backdrop fades.
- Walkthrough: crossfade between frames, with per-frame entrances (ideas slide
  in, bubbles pop, sources land, the draft streams with an amber caret, the
  edit strikes through and inserts, publish checks pop).
- Consistency rows re-enter on each change. The two audience openings rise
  in sequence. Voice: the strike draws across the generic sentence, the
  hairline drops, then the line in your voice arrives.
- Scenes wake when 30% visible: Talk ticks and flips before/after every 7s;
  looks cycle every 3.2s until hover, focus or a click takes over.
- companies.html: the five flow lines draw in from the post.
- Reduced motion: no autoplay, the walkthrough shows all six frames, and
  everything lands finished.
- Full-page captures (viewport taller than 1500px): still mode, every scene
  on, walkthrough parked on step 1.

## Known gaps

- "Create your free account" is `#` and does nothing in the prototype; the real
  flow should carry the idea into the new account (for example as the first
  story's seed).
- Maya Okafor, "Field Notes", Northwind and its blogs, the research sources and
  the build-times post title are illustrative.
- The RSS destination has no URL pattern, because none was confirmed.
- The agents access switches toggle on click but save nothing; the blog names
  in them are illustrative.
- The curl example matches `CreatePostRequest` in
  `apps/web/src/agents-api/v1/openapi-spec.ts` (required `title` and
  `markdown`, optional `publishedAt`), but `$PUBLICATION_ID` is a placeholder.
