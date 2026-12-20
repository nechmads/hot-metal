# Authentication — Clerk, API keys and OAuth MCP

## Overview

Hot Metal uses [Clerk](https://clerk.com) for dashboard identity and MCP consent. The Agents REST API uses account API keys; the MCP resource uses provider-issued OAuth access tokens bound to a live application connection. [MCP configuration, scopes and lifecycle](mcp.md) describe the complete connector contract.

For dashboard authentication, Hot Metal uses Clerk. The web backend (Cloudflare Worker) validates Clerk JWTs using JWKS, and the React frontend uses `@clerk/clerk-react` for the auth UI and session management.

## Architecture

```
Browser (Clerk JWT)
  |
  v
Web Backend (Hono on CF Worker)
  |-- clerkAuth middleware: validates JWT via JWKS (jose library)
  |-- ensureUser middleware: syncs user to D1 on first login
  |-- Extracts userId, passes as X-User-Id header to downstream
  |
  |---> Writer-Agent (API key + X-User-Id header)
  |---> Content-Scout (API key, system process)
  |---> Publisher (API key + X-User-Id header)
```

## Backend Auth (web Worker)

### Middleware Stack

1. **`clerkAuth`** (`src/middleware/clerk-auth.ts`) — Verifies Clerk JWTs using JWKS endpoint
   - Extracts token from `Authorization: Bearer <token>` header (API calls) or `?token=<token>` query param (WebSocket)
   - Verifies against `CLERK_ISSUER` using RS256 algorithm
   - Sets `userId`, `userEmail`, `userName` on Hono context

2. **`ensureUser`** (`src/middleware/ensure-user.ts`) — Syncs user to D1 via DAL
   - Creates user on first login (INSERT OR IGNORE for race-safety)
   - Updates user profile if email/name changed in Clerk
   - Non-blocking: errors are logged but don't fail the request

3. **`verifyPublicationOwnership`** (`src/middleware/ownership.ts`) — Checks resource ownership
   - Used in route handlers for publication-scoped resources
   - Returns 404 (not 403) to prevent resource enumeration

### Route Protection

- `/api/*` — requires auth + user sync (`clerkAuth` + `ensureUser`)
- `/agents/*` — requires auth only (`clerkAuth`)
- `/health` — public (no auth)

### Downstream Services

The web proxy:
- Sets `X-API-Key` for service-to-service auth
- Sets `X-User-Id` with the authenticated user's Clerk ID
- Strips the `Authorization` header (don't leak end-user JWT to internal services)

## Frontend Auth

### Provider Hierarchy

```
<AuthProvider>           -- ClerkProvider with appearance config
  <BrowserRouter>
    <Routes>
      /              -- LandingPage (public, redirects signed-in users)
      /sign-in/*     -- Clerk <SignIn /> component
      /sign-up/*     -- Clerk <SignUp /> component
      /waitlist/*    -- redirects to /sign-up
      /connect/mcp   -- <ProtectedRoute> MCP consent page
      /dashboard/*   -- <ProtectedRoute> (SignedIn guard + TokenSync)
        <DashboardV2Route>  -- the dashboard (src/v2), one lazy chunk
    </Routes>
  </BrowserRouter>
</AuthProvider>
```

### AuthProvider (`src/providers/AuthProvider.tsx`)

Wraps the entire app with `ClerkProvider`. Configures:
- **Appearance**: Amber-themed Clerk components matching Hot Metal's design tokens
- **Dark mode**: Reactive detection via `useSyncExternalStore` + `MutationObserver` on `<html>` class
- **Routing**: `signInUrl`, `signUpUrl`, `waitlistUrl`, `afterSignOutUrl` for Clerk's internal navigation

### ProtectedRoute (`src/components/auth/ProtectedRoute.tsx`)

Wraps authenticated routes. When signed in, `TokenSync` fetches the first Clerk token before rendering children (loading gate prevents 401s on initial API calls). When signed out, redirects to sign-in.

### Clerk UI Components

- **`<SignIn />`** at `/sign-in/*` — handles sign-in, MFA, verification flows
- **`<SignUp />`** at `/sign-up/*` — handles registration flow
- **`<UserButton />`** in the dashboard rail (`src/v2/shell/Rail.tsx`) — avatar, account management, sign-out

`/waitlist/*` redirects to `/sign-up`.

### Sign-up methods (set in the Clerk Dashboard, not in code)

`<SignUp />` and `<SignIn />` render whatever sign-in methods the Clerk instance
has switched on; the app passes no strategy list. Adding or removing a method is
a Clerk Dashboard change, made on each instance (development
`trusted-whale-96.clerk.accounts.dev` and production `clerk.hotmetalapp.com`).
You can confirm what an instance offers from its public environment endpoint,
for example `curl https://clerk.hotmetalapp.com/v1/environment` and read
`user_settings.attributes` and `user_settings.social`.

Supported methods: **Google** and **email address + password**. The required
Clerk settings for email + password are:

| Setting (User & authentication) | Value | Why |
|---|---|---|
| Email address → sign-up with email | On | Collects the address |
| Email address → verify at sign-up | On, **verification code** | A code keeps the visitor in the same tab. An email *link* opens a new tab, which loses the homepage idea saved in session storage (see [marketing-site.md](marketing-site.md)) and is the safest way to keep the pricing page's `/sign-up?redirect_url=…` checkout return |
| Password → sign-in with password | On | The password itself |
| First name | Required | Without it the JWT `name` claim is empty, so the user is stored as "User" and emails greet "Hi User" |

Status: applied to the **development** instance on 2026-12-20 (sign-in also
accepts an emailed code). Production is still Google only until it gets the
same settings.

These settings can be changed without the dashboard through the Clerk MCP
plugin: `get_instance_config` to read, then `patch_instance_config` with
`dry_run: true` before applying. The development change was:

```json
{
  "auth_email": { "used_for_sign_up": true, "required_for_sign_up": true,
    "verify_at_sign_up": true, "verification_strategies": ["email_code"],
    "used_for_sign_in": true, "sign_in_strategies": ["email_code"] },
  "auth_password": { "enabled": true, "required": true },
  "user_model": { "first_name": { "enabled": true, "required": true } }
}
```

To try the form on the development instance, sign up with an address that
contains `+clerk_test` (for example `you+clerk_test@example.com`) and enter
code `424242`; Clerk sends no email to these addresses.

Clerk stores and checks passwords (including breached-password checks); Hot
Metal never sees them. The session token already carries the primary email
(`email` claim), so `clerkAuth`/`ensureUser` need no change for password
accounts.

Both auth routes show a loading state until the Clerk widget mounts. A failed
Clerk asset request from the configured Clerk frontend shows an error with
**Try again** immediately, even if the asset failed before the visitor opened
the auth page. The initial
sign-in or sign-up page also reloads once per route in a 60-second window to
recover from a transient failure. Callback and verification paths offer manual
retry to avoid automatically replaying an in-progress flow. A silent failure
shows the manual retry after 15 seconds. Retrying reloads the current URL.

FAR-76 recorded a failed request for Clerk UI's versioned `framework_ui` chunk.
Clerk mounts its form in a separate React root, so that failure can leave the
app's route visible with an empty form host. The original failed response was
unavailable, so the cause of the asset request failure remains undetermined.

### Token Flow

1. User signs in via Clerk UI
2. `TokenSync` calls `getToken()` and sets it on the API client (blocks rendering until first token)
3. All `fetch()` calls include `Authorization: Bearer <token>`
4. Token is refreshed every 50s (before Clerk's 60s default expiry)
5. WebSocket connections pass the token as a `?token=` query parameter

### API Client (`src/lib/api.ts`)

The `request()` helper automatically injects the Bearer token on every API call. On 401 responses, it throws an `Unauthorized` error which the UI can handle.

## Environment Variables

### Backend (wrangler.jsonc vars)

| Variable | Description |
|----------|-------------|
| `CLERK_PUBLISHABLE_KEY` | Public key for Clerk (also used client-side) |
| `CLERK_ISSUER` | JWT issuer URL (e.g., `https://xxx.clerk.accounts.dev`) |

### Frontend (.env)

| Variable | Description |
|----------|-------------|
| `VITE_CLERK_PUBLISHABLE_KEY` | Same as above, available at build time via Vite |

## User Sync Strategy

- **Primary**: On first authenticated API call, if JWT is valid but user not in D1, create them
- **Profile updates**: On subsequent requests, if email/name changed in Clerk, update D1
- Clerk `user.created` can notify Vision of new accounts; it does not sync user profiles. See the Clerk webhook receiver in [API_GUIDE.md](API_GUIDE.md).
- **Data model**: User ID is Clerk's `sub` claim (e.g., `user_2x...`)

## Dev Seed Script

For local development, run `pnpm dal:seed:dev` (or `pnpm dal:reset:local` which includes it) to seed the local D1 database with a real Clerk user.

The script (`scripts/seed-dev-user.sh`):
1. Reads `CLERK_SECRET_KEY` from the root `.dev.vars` file
2. Calls the Clerk Backend API to fetch the first user in your instance
3. Inserts (or replaces) that user into the local D1 database via `wrangler d1 execute`

Setup: copy `.dev.vars.example` to `.dev.vars` at the repo root and fill in your Clerk secret key.

## OAuth MCP trust boundary

`/mcp` and `/oauth/*` run before the dashboard router, through cohosted Cloudflare `OAuthAuthorizationServer`/`OAuthResourceServer`. Discovery is public when enabled; authorization requires PKCE S256 and exact provider-validated redirects. `/connect/mcp` presents Clerk-backed publication/action/outlet consent. Its API uses a signed account/request-bound form proof and same-origin mutation checks. Tokens last one hour; refresh credentials last 30 days under the provider's rotation lifecycle.

D1 connection state is separate from provider KV. Tokens bind user, client, grant, connection and policy version. BL reloads live policy with authoritative reads, current ownership and token scope intersection. Narrowing invalidates old policy versions; refresh adopts narrower permissions. Revocation denies D1 authority first, with recoverable provider cleanup. Multiple grants for the same client remain independently revocable. All-publication access includes future owned publications; selected access never expands. Queued generation/scout retain origin references and recheck policy; no bearer token enters a job payload.

`MCP_ENABLED=false` blocks consent/issuance, resource access and MCP-attributed BL work. Clerk/API-key flows and independently scheduled scout work retain their existing authentication. MCP does not authenticate as an API-key or Clerk caller. Raw internal `X-MCP-Origin` headers are accepted only behind internal key authentication and matching `X-User-Id`; public headers/tool arguments cannot create origin authority.

Connection HTTP contracts and errors are in [mcp.md](mcp.md#http-endpoints), [OpenAPI](mcp-openapi.json), and the [Postman collection](../postman/Hot_Metal_MCP.postman_collection.json). Production MCP was enabled on 2026-10-29. Hosted discovery/challenges, public registration, S256 authorization startup/cookie binding and unauthenticated consent boundaries passed. No hosted signed-in grant/token flow or consumer ChatGPT/Claude workflow is claimed; those remain verification gates.
