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

## Structure

Home: 1. Nav, 2. Hero box (opens the sign-up sheet), 3. How a story comes
together (index + frame), 4. Consistency (Autopilot controls), 5. Written for
your audience, 6-9. Ask and answer with a sticky stage (Talk, voice, looks,
assistant), 10. Companies teaser, 11. Pricing, 12. FAQ (4), 13. Closing
composer, footer. Plus companies.html and agents.html.

Source: the three pages are built from shared parts (`base.css`,
`common.js`, nav and footer) by a small script kept outside the concept
folder. Each page stays one self-contained HTML file with inline CSS and
classic JS.

## Motion

- Hero: rise-in stagger. Sheet: spring in, backdrop fades.
- Walkthrough: crossfade between frames, with per-frame entrances (ideas slide
  in, bubbles pop, sources land, the draft streams with an amber caret, the
  edit strikes through and inserts, publish checks pop).
- Consistency rows re-enter on each change. Audience cards rise in sequence.
- Stage: crossfade; Talk ticks and flips before/after every 7s; looks cycle
  every 3.2s until hover, focus or a click takes over.
- Reduced motion: no autoplay, the walkthrough shows all six frames, and
  everything lands finished.
- Full-page captures (viewport taller than 1500px): still mode, inline stage,
  walkthrough parked on step 1.

## Known gaps

- "Create your free account" is `#` and does nothing in the prototype; the real
  flow should carry the idea into the new account (for example as the first
  story's seed).
- The stage only pins at >= 960px wide and 600-1500px tall.
- Maya Okafor, "Field Notes", Northwind and its blogs, the research sources and
  the build-times post title are illustrative.
- The RSS tile says "feeds" without a URL pattern, because none was confirmed.
- The curl example matches `CreatePostRequest` in
  `apps/web/src/agents-api/v1/openapi-spec.ts` (required `title` and
  `markdown`, optional `publishedAt`), but `$PUBLICATION_ID` is a placeholder.
