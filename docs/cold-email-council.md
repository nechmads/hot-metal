# Cold Email Council

A public tool at `coldemails.hotmetalapp.com` (`apps/cold-emails`). A visitor pastes a cold email, or asks for one from scratch. Six AI reviewers, each with a researched rulebook, read it at the same time. Then the Council settles their disagreements and hands back one list of changes or one email. It is a lead-generation page for Hot Metal: no account, an email address for the result.

## How it works

1. `POST /api/sessions` checks the request, the daily limits and the budget, then starts a **Cloudflare Workflow** (`worker/workflow.ts`). The visitor can close the page.
2. Each reviewer is one model call in a step of its own, all in parallel, retried once. What they have marked so far is written to D1, and the page polls it, so the lamps and the pen marks show real progress. The envelope in the header (`src/table/waiting.tsx`) keeps moving between polls, in the colours of the reviewers still at work.
3. The Council is one call, after them. It gets their results, the email, and which reviewers failed. A failed reviewer never stops the session.
4. The result stays at `/s/<token>`. We email the link, without any of the visitor's text in it, also when nobody could finish.

| Where | What |
| --- | --- |
| `council/skills/*.md` | The rulebooks. The source of every rule, weight and source link |
| `council/registry.json` | Who the reviewers are |
| `council/models.json` | Models, effort, output limits, prices |
| `council/prompts/` | How a skill file is put to work, for a reviewer and for the Council |
| `council/evals/` | The 24 regression scenarios and what is checked in each |
| `worker/ai/` | Skill parsing, schemas, scoring, checks, model calls |
| `worker/db/` | D1: sessions, workspaces, limits |
| `shared/contract.ts` | Everything the page and the Worker say to each other |
| `src/` | The page |

### From Hot Metal's API and assistants

`worker/service.ts` is a second way in, for `apps/web` only: a `WorkerEntrypoint` it reaches over the `COLD_EMAILS` service binding, so it has no address on the internet. `apps/web` checks who is asking, and offers it as `POST` and `GET /agents-api/v1/cold-email-reviews` and as the MCP tools `reviewColdEmail` and `getColdEmailReview` ([API_GUIDE.md](API_GUIDE.md#cold-email-reviews), [mcp.md](mcp.md)). Both sides take their types from `packages/shared/src/cold-email-council.ts`.

It starts the same session as the page does, always with every reviewer, as `review` or `rewrite`. What differs:

- The session belongs to the Hot Metal account. Its workspace is found by a hash of the user ID, which no cookie can match.
- No email address is asked for, so there is no lead and no result email.
- The link shows the email and the result, but not the context that came with it: an assistant may have passed private notes. There is no way to delete an account's session yet.
- The limit is `DAILY_SESSIONS_PER_ACCOUNT`. The budget is shared with the public page, so either can use it up for the other. Four accounts at their limit would.
- Results are left out until the whole review is finished, so an assistant that polls doesn't read them several times.

### Scores

The model never gives a score. It gives each rule a status, and `worker/ai/scoring.ts` does the arithmetic with the weights in the skill file. Rules that are unknown or don't apply are left out, and under 60% coverage the score is called provisional. The Council's number is the plain average of the reviewers'. It measures the email against the rulebooks. It is not a predicted reply rate, and the page says so.

### What is checked after the model answers

`worker/ai/check.ts` drops or flags what the models may not do: rule IDs that don't exist, quotes that aren't in the email, "Re:" or "Fwd:" on a first email, and numbers that appear nowhere in what the visitor gave us. An invented number becomes a warning to verify. A prompt can ask for honesty; this makes the common failures visible.

Each suggestion says what to do with the words it quotes: `replace` them, `cut` them, or `ask`, when it needs a fact only the sender has. The page offers a button only for the first two.

### Who can see what

- A browser gets a cookie with a random secret; only its hash is stored. It owns that browser's sessions and saved profiles.
- Having a session's link is the permission to read it. Only the browser that made it can delete it. Session pages are `noindex`, are not cached and send no referrer.
- Deleting a session removes the email, reviews and versions. Its row in `runs` stays, with no content, so deleting doesn't reset a limit.
- Visitors are counted by an IP hash whose random salt is deleted within two days.
- Workflow steps return none of the email, because Cloudflare keeps step results for days.

## Local development

```bash
cp apps/cold-emails/.dev.vars.example apps/cold-emails/.dev.vars   # then add ANTHROPIC_API_KEY
pnpm --filter @hotmetal/cold-emails db:migrate:local
pnpm dev:cold-emails                                              # http://localhost:5190
```

Without a login to the right Cloudflare account, Vite asks which one to use; `CLOUDFLARE_ACCOUNT_ID` answers it. The notifications service isn't needed: without it, the result email is skipped and logged.

`http://localhost:5190/owner#local-owner` lifts the limits for your browser. What a run cost is in `usage` of `GET /api/sessions/:token`, for the owner only.

`pnpm dev:stack` runs the Council beside `apps/web`, for the API and the MCP tools. It uses the same local database, so stop `dev:cold-emails` first. In `apps/web` alone (`pnpm dev:web`) the Council is unavailable.

### Tests and evals

```bash
pnpm --filter @hotmetal/cold-emails test        # no network: real D1 and Workflow, scripted model
pnpm --filter @hotmetal/cold-emails typecheck
```

The evals call real models and cost real money, so they are separate. They need `ANTHROPIC_API_KEY` in the environment:

```bash
pnpm --filter @hotmetal/cold-emails evals --cases BR-T2,BH-T3
pnpm --filter @hotmetal/cold-emails evals --cases BR-T2 --expert anthropic:claude-sonnet-5-6 --council anthropic:claude-sonnet-5-6
```

Each prints score, time and cost, and saves everything written to `council/evals/results/` (not committed).

## Configuration

| Variable | Kind | What |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | secret | The reviewers and the Council |
| `OWNER_KEY` | secret | Opened at `/owner#<key>`: no limits, and costs in the API |
| `OPENAI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY` | secret | Only if their models are chosen |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_PRIVATE_KEY` | secret | Writes new addresses to the leads sheet |
| `AXIOM_TOKEN` | secret | Logging |
| `EXPERT_MODEL`, `COUNCIL_MODEL` | optional var | `provider:model`, over `models.json` |
| `REVIEWER_MODELS` | optional var | JSON of reviewer to `provider:model` |
| `LEADS_SPREADSHEET_ID` | var | Empty turns the sheet off. Addresses are always in the `leads` table too |
| `DAILY_SESSIONS_PER_VISITOR`, `_PER_EMAIL`, `_PER_ACCOUNT`, `DAILY_SESSIONS`, `DAILY_BUDGET_USD` | var | Limits over any 24 hours |

**Cost.** Full Council runs on Claude Opus 5.6 have cost between $0.25 (a review) and $0.69 (a rewrite), and taken 35 to 60 seconds. The budget of $60 a day therefore covers roughly 90 to 240 sessions.

**Data retention.** Claude Opus 5.6 needs an Anthropic organization with 30-day data retention. Requests also turn on Anthropic's refusal fallback: when a safety classifier declines a request by mistake, another model answers it.

## Changing the Council

- **Edit a rule:** change the skill file and raise its version. Each review stores the version and a hash of the file it used.
- **Add a reviewer:** add the skill file in the same format and an entry in `registry.json`. No other code names a reviewer.
- **Change a model:** `models.json`, with its price, or the cost is unknown and the budget counts an estimate.

Then run the evals.

## First deployment

1. The database exists (`hotmetal-cold-emails`, its ID is in `apps/cold-emails/wrangler.jsonc`).
2. `pnpm --filter @hotmetal/cold-emails db:migrate:remote`
3. `pnpm deploy:notifications` first: the Worker binds to its new `sendColdEmailCouncilNotification` method.
4. `pnpm deploy:cold-emails`. From now on deploy this before `apps/web`, whose `COLD_EMAILS` binding needs the `CouncilService` entry point to exist.
5. Set the secrets with `npx wrangler secret put <NAME>` in `apps/cold-emails`.
6. Check that `https://coldemails.hotmetalapp.com/` is this app and not a publication. `publications-web` owns `*.hotmetalapp.com/*`; the more specific route here has to win, which is why `wrangler.jsonc` has a zone route beside the custom domain.

## Decisions

- **One form, read from top to bottom:** the email, optional context, where the result goes, one button. Everyone reads and the Council always answers. Clicking a lamp leaves a reviewer out, and a link under the form switches to writing from scratch. Earlier versions had presets, three modes, three context cards and a Council checkbox around the email, and nobody could tell how they belonged together.
- **Testing always runs as `rewrite`**, so the result has a score and a better version. `review` is for testing an edited version again, and for the API. It costs less.
- **The landing is prerendered**, so it is there before its script. Until the script runs, the button is disabled (a plain form would put the email in the address bar), and text typed early is carried over (`src/main.tsx`).
- **Nothing is cut silently.** Text over a limit stays as it is, and the page says by how much.
- **Its own Worker and database**, not part of `apps/web`. Anonymous drafts stay apart from customers' data, and a traffic spike or a spent budget here can't touch the product, except for the Council's own API endpoints and MCP tools.
- **A Workflow instead of a streaming request.** A run takes about a minute and costs money, so it must survive a closed tab, and retry one reviewer without the rest. The price is polling.
- **Own CSS instead of shadcn/ui and Tailwind.** The page is one bespoke scene with few standard controls, and the native elements (`dialog`, `details`, `textarea`) cover those.
- **Email asked before the run.** It is what makes this a lead-gen tool, and it lets the visitor leave.
- **No CAPTCHA yet.** The limits and the budget cap the damage. If bots use up the daily budget, add Cloudflare Turnstile to `POST /api/sessions`.
- **No product analytics yet.** Visits that go on to Hot Metal carry UTM parameters, and sessions and leads are in D1.
- **Reviewers are independent adaptations** of published work. They are not endorsed by the people they are named after, and the page says so.

Built for later, not in this version: `email_versions` gives every version an ID that campaign outcomes can refer to, and `parent_token` links the versions of an email.
