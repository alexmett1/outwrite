# Outwrite

**Live demo:** https://outwrite-rho.vercel.app (turn on demo mode in Settings to try it without AI)

Outwrite is a local-first outbound workspace. It helps salespeople write personalized outreach in their **own** writing style, learned from samples they provide, instead of generic AI copy.

Features: prospects, writing samples, AI writing-profile analysis, a Composer for cold emails, follow-ups and LinkedIn messages with local quality feedback, a draft library, JSON backup and import, CSV export, a no-key demo mode and workspace reset. Outwrite never sends email for you: you copy the draft and send it yourself.

## Try it without an API key

Turn on **demo mode** (Settings, or the prompt shown wherever generation is unavailable), then select **Load example data** on Overview or in Settings. Demo mode runs entirely in the browser:
- Writing profiles come from a statistical analysis of your samples: sentence length, contractions, greetings, sign-offs, recurring phrases and closing questions.
- Drafts are assembled from templates, using only your prospect notes, samples and offer.

Demo output is labelled as such everywhere and is never presented as AI. The example records are fictional, and Settings can remove them without touching your own data.

## Stack

- Next.js 16 (App Router), React 19, TypeScript (strict)
- Tailwind CSS 4
- Lucide React icons
- Browser `localStorage` for all workspace data
- OpenAI Chat Completions with Structured Outputs, called from server-side route handlers with `fetch` (no SDK)

There is no authentication, no database and no payment code.

## Getting started

```bash
npm install
cp .env.example .env.local   # add OPENAI_API_KEY for live generation
npm run dev                  # http://localhost:3000
```

| Script | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate route types, then `tsc --noEmit` |
| `npm test` | Unit and API-route tests (Vitest) |
| `npm run check` | Everything CI runs: typecheck, lint, test, build |

Requires Node.js 22.12 or later.

## Environment variables

| Name | Required | Description |
| --- | --- | --- |
| `OPENAI_API_KEY` | For live generation | Read only on the server. Never sent to the browser. Without it, AI actions are disabled and the UI explains why. |
| `OPENAI_MODEL` | No | Defaults to `gpt-4.1-mini`. The model must support Structured Outputs (`json_schema`). |
| `OPENAI_BASE_URL` | No | Defaults to `https://api.openai.com/v1`. Useful for compatible endpoints or a local mock. |
| `AI_RATE_LIMIT_PER_MINUTE` | No | Requests per client per minute. Default 5. |
| `AI_RATE_LIMIT_PER_DAY` | No | Requests per client per day. Default 40. |
| `AI_GLOBAL_DAILY_LIMIT` | No | Requests across all clients per day. Default 500. |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Recommended for public deployments | Upstash Redis credentials, used to share rate limits across server instances. `KV_REST_API_URL` and `KV_REST_API_TOKEN`, which Vercel's Upstash integration sets, also work. Without them, limits are counted per instance. |

## Architecture

```
src/
  app/                    Routes: / (Overview), /voice, /prospects, /composer, /library, /settings
  components/shell/       Sidebar, mobile drawer, storage notice
  components/ui/          Small primitives (Button, Card, PageHeader, EmptyState, Skeleton)
  components/overview/    Overview dashboard (client)
  components/prospects/   Prospect list, filters and form dialog
  components/voice/       Writing samples, profile analysis, review and approval
  components/composer/    Composer form, draft editor, feedback
  components/library/     Saved drafts: search, filters, edit, copy, delete
  components/settings/    Details, demo mode, example data, backup/import/export, reset
  app/api/ai/             status (GET), analyze (POST), compose (POST)
  lib/types.ts            Domain model: Prospect, WritingSample, WritingProfile, Draft, Settings, Workspace
  lib/workspace-schema.ts Runtime validation: parseWorkspace(unknown) → Workspace | null
  lib/storage.ts          Failure-tolerant localStorage load/save
  lib/workspace-actions.ts All mutations (prospects, samples, profile, drafts, settings)
  lib/ai-contract.ts      Request/response types shared by the browser and the API
  lib/ai-client.ts        fetch wrapper, sample selection, live-status hook
  lib/quality.ts          Deterministic writing-quality checks
  lib/backup.ts           JSON backup/restore and CSV export (with formula-injection escaping)
  lib/demo/               Demo mode: local heuristic analysis, template drafter, example data
  lib/server/             Server-only: config, OpenAI client, prompts, request validation, rate limiting
  lib/validation.ts       Form validation and URL normalisation
  lib/limits.ts           Field limits shared by the forms and the API
  lib/workspace-store.ts  useSyncExternalStore hooks: useWorkspace, updateWorkspace, useHydrated
  lib/composer-session.ts Per-tab sessionStorage for the Composer's unsaved work
tests/                    Vitest suites (storage, validation, backup, quality, demo mode, AI routes)
```

**Errors.** A route-level error boundary keeps the sidebar usable, with a global boundary as a fallback. Storage failures appear as a banner instead of failing silently, and AI failures show a readable message while keeping the current draft.

**Persistence and SSR.** The whole workspace is one versioned JSON document under `outwrite:workspace:v1`. Components read it with `useSyncExternalStore`. The server and the hydration pass use an empty snapshot, then React re-renders with browser data, so there are no hydration mismatches. Pages show a neutral skeleton until data is available. Stored data is validated on load: malformed records are dropped, and unreadable data is copied to `outwrite:workspace:corrupt` instead of being discarded. Other tabs stay in sync through the `storage` event. The Composer's in-progress inputs and unsaved draft are kept in `sessionStorage` for the current tab, so moving to another page and back loses nothing; reset and import clear it.

## AI design

**Voice.** The user's samples are analysed into an editable profile covering tone, sentence structure, vocabulary, formatting, greetings, calls to action, preferred expressions and expressions to avoid. A profile starts as "Needs review" and must be approved before the Composer can use it. Generation always sends the samples as well, because concrete examples carry style better than descriptions alone.

**Truthfulness.** The prompts forbid invented facts about the prospect, invented claims about the sender's offer, and generic AI phrasing. Pain points are framed as hypotheses. The model also returns the prospect facts it relied on, which are shown under the draft for the user to verify.

**Prompt-injection handling.** Samples, notes and every other user field are serialised as JSON inside a `<reference_data>` block. The system prompt says that block is untrusted data and that instructions inside it must never be followed. Model output is validated and length-capped again on the server.

**Quality feedback.** Draft feedback is computed locally in [`quality.ts`](src/lib/quality.ts), not by the model, so it stays accurate as the user edits. It checks:
- length against a target for the message type
- the LinkedIn 500-character limit
- generic AI phrases, hype adjectives and the profile's expressions to avoid
- self-introductions in the opening line
- the number of questions or calls to action
- exclamation marks and long sentences
- unfilled placeholders
- whether the message mentions the prospect
- subject line presence and length

**Usage safeguards** (in [`guard.ts`](src/lib/server/guard.ts)):
1. Live generation is off unless `OPENAI_API_KEY` is set.
2. Cross-origin browser requests are rejected.
3. Request bodies must be JSON and at most 100 KB.
4. Every field is type-checked and length-capped (shared limits in [`limits.ts`](src/lib/limits.ts)).
5. Requests are rate-limited per client per minute and per day, plus a global daily cap. Only requests that pass validation are counted, and the model is never called for a limited request.
6. Model calls have a 45-second timeout and a `max_tokens` cap.
7. Provider errors reach the user as safe messages, and request bodies are never logged.

**Rate-limit storage** ([`shared-rate-limit.ts`](src/lib/server/shared-rate-limit.ts)):
- With Upstash configured, counts live in Redis and hold across every serverless instance and cold start.
- Each request runs one Lua script over Upstash's REST API. The script checks the minute, day and global windows and increments them only if all three have room, so concurrent requests can't overshoot. It uses `fetch`, with no SDK.
- Visitors are keyed by a SHA-256 hash of their IP address, so raw IPs are never stored. Keys expire with their window.
- If Upstash is not configured, or fails or times out (2 seconds), the in-memory limiter takes over. It applies per instance and resets on cold start, but limiting never switches off.

## Data privacy

- Workspace data lives only in this browser. Clearing site data removes it, so export a JSON backup from Settings. Imported backups are read in the browser and never uploaded, and they are validated before they replace anything.
- During live AI generation, the information that request needs is sent through the app's server to OpenAI. For analysis, that is your writing samples. For drafting, it is the selected prospect's details, your samples and approved profile, your sender details and offer, and the objective. The server doesn't store or log it. OpenAI's own data policies apply.
- Demo mode sends nothing anywhere.

## Testing

`npm test` runs 57 Vitest tests in a Node environment, with no browser and no network:

- **Storage and schema:** round trips, malformed and duplicate records, corrupt-data recovery, throwing storage and a full quota, Composer session parsing.
- **Data:** website normalisation, `javascript:` link blocking, form validation, backup parse and serialise, CSV quoting and formula-injection escaping.
- **Writing:** every quality check, and the demo composer and analyser. Includes a check that nothing is invented when research notes are empty.
- **AI server:** the rate limiter's windows, global cap and "rejected requests are not counted" rule; request validation; prompt construction, which asserts that injected text only appears inside `<reference_data>`. Also the route handlers end to end with a mocked `fetch`: 503 without a key, 403 cross-origin, 400 and 413 for bad input, 429 with `Retry-After`, LinkedIn's null subject, provider failures, and clamping of model output.
- **Shared rate limiter:** the request sent to Upstash (one atomic EVAL, hashed keys, no raw IP), mapping a full window to a 429 with the right `Retry-After`, and falling back to per-instance limits when Upstash errors.

The UI was tested by hand in Chrome against the production build:
- keyboard-only use of every page, dialog focus and focus return
- widths of 390 px, 768 px and desktop, with no horizontal overflow
- demo-mode flows end to end, export, import and reset

## Accessibility

- Semantic landmarks, a skip link, one `<h1>` per page, ordered headings and labelled controls. Errors are linked with `aria-describedby` and announced with `role="alert"`.
- Dialogs use the native `<dialog>` element (focus trap, Escape) and return focus to the control that opened them.
- Buttons doing async work stay focusable while busy (`aria-disabled`) rather than being disabled, so keyboard focus isn't lost mid-task. Generation progress, results and clipboard copies are announced through polite status regions.
- Text colours meet WCAG AA contrast (4.5:1) on every surface. `prefers-reduced-motion` turns off animation.

## Security

- The OpenAI key is read only in server code (no `NEXT_PUBLIC_` prefix) and is sent only in the `Authorization` header to the provider. The tests check this.
- Response headers are set in [`next.config.ts`](next.config.ts):
  - a Content Security Policy that only allows this origin (`connect-src 'self'`; the browser never calls OpenAI)
  - `frame-ancestors 'self'`, `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy`
  - The CSP has no nonces, so pages stay statically rendered. That means `'unsafe-inline'` scripts are allowed. The app renders no user HTML: all user content is rendered as React text.
- Links from user data are only rendered if they are `http(s)` URLs.

## Deployment (Vercel)

1. Push the repository to GitHub and import it in Vercel. The framework preset is detected automatically and no build settings need changing.
2. Optional: under **Settings → Environment Variables**, add `OPENAI_API_KEY`, plus any of the optional variables above. Without a key the deployment still works: live AI is disabled and visitors can use demo mode.
3. Deploy. The AI routes run as Node.js functions with `maxDuration = 60`. Every page is static.

Before sharing a public URL with live AI turned on:
- Set a monthly **usage limit** on the OpenAI project that owns the key. This is the hard cost ceiling.
- Add an Upstash Redis database. In Vercel, go to **Storage** (Marketplace) → **Upstash for Redis**, create a database on the free tier and connect it to the project. This sets the `KV_REST_API_*` variables, and redeploying turns on shared rate limits.
- Tune `AI_RATE_LIMIT_PER_MINUTE`, `AI_RATE_LIMIT_PER_DAY` and `AI_GLOBAL_DAILY_LIMIT` for the traffic you expect. The global daily cap is your main cost control after the OpenAI usage limit.

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs typecheck, lint, tests and a production build on every push to `main` and on every pull request, without an API key.

## Known limitations

- **Single device.** Data lives in one browser. Moving between devices means exporting and importing a backup, and import replaces the workspace rather than merging.
- **Rate limits are per instance unless Upstash is configured.** See Rate-limit storage above. Visitors are identified by IP address, so people behind a shared IP share a quota, and someone rotating IPs is held back mainly by the global daily cap.
- **Prompt quality depends on the model.** The prompts were tuned against `gpt-4.1-mini` over several rounds of live tests: cold, follow-up, LinkedIn, regenerate, a prospect with no notes, and a prompt-injection attempt in research notes, which the model ignored. That is a small sample, not an evaluation set, so check drafts before sending.
- **"Details used" can under-report.** The panel only lists passages the model quoted exactly, and the server verifies each one against the draft. A fact the model paraphrased won't be listed.
- **Demo mode is a stand-in.** Template drafts follow the rules, never invent facts and pick up your greeting and sign-off, but they read more mechanically than AI drafts.
- **No end-to-end browser test suite.** UI behaviour was checked by hand (see Testing). The pure logic and API routes are covered by unit tests.
