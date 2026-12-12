# Web app architecture

The web app (`apps/web`, package `web`) is the product's client in a browser: a React single-page
app built with Vite, routed with React Router, calling the product API through an openapi-fetch
client typed by the contract (`openapi/api.json`). It is served under `/app/` on the same origin
as the API, so its session is an httpOnly refresh cookie the page's scripts never see, and CORS
stays off. Its screens cover the API: sign-in, sign-up, password recovery and change, change of
email and its undo, account deletion, the pages the emailed links open, and for administrators the
accounts and the invitations.

The API's side (its modules, the session routes, the public web image):
[architecture.md](architecture.md); the security controls: [security.md](security.md); errors:
[error-handling.md](error-handling.md); tests: [testing.md](testing.md).
<!-- prometeo:begin audit -->

Audit Hub's panel (`apps/audit-panel`) is built on the same stack and the same patterns (its client
typed by `openapi/audit-api.json`, `call()`, the session store, the monitoring chunks), with
Audit Hub's own pages ([audit/design/architecture.md](audit/design/architecture.md)).
<!-- prometeo:end audit -->

## Layers

```
src/
  main.tsx, App.tsx    mount; error tracking and Web Vitals started apart, never in the way of the
                       first render; one boot refresh per page load; the router
  router.tsx           every route, guarded as layout routes; pages few visits need load when
                       opened (lazy routes)
  api/                 client.ts (openapi-fetch), errors.ts (call, describeFailure, failedField),
                       schema.d.ts (generated from the contract, never edited)
  auth/                the session store (the access token in memory), the 401 middleware, the
                       guards, useAuth, capabilities (what the deployment offers), link tokens,
                       the return path after sign-in, form checks and the new-password rules
  hooks/               useLoader (load, retry, stale answers dropped), useFocusFirstInvalid
  components/          the layout and shared UI: Alert, TextField, PasswordField, LoadFailed,
                       FocusHeading, LoadingScreen
  pages/               one component per screen
  monitoring/          runtime config (/app/app-config.json), error tracking (Sentry, lazy),
                       Web Vitals (lazy)
  test/                setup, HTTP mocks, fixtures, render helper
```

The rules, most of them enforced by lint (`apps/web/eslint.config.mjs`, composed from
`@prometeo/eslint-config`: strict type-checked TypeScript, the rules of hooks, Fast Refresh):

- **Pages reach the API through `api` and `call()` only**, with paths, parameters and bodies typed
  by the contract: a call that does not match it does not compile.
- **The session lives in `auth/`.** Pages read it with `useAuth()` and act through its actions
  (`signIn`, `signOut`, `retrySignOut`, `changePassword`, `confirmSignUp`, `acceptInvitation`);
  nothing else touches the access token or the cookies.
- **Errors reach the tracker through `reportError()`** (`src/monitoring/errorTracking.ts`): only
  `src/monitoring/sentry*.ts` may import `@sentry/*`, so the SDK loads only when a deployment
  configures it.
- **No `process.env` in the browser code**: deployment settings come from the runtime
  configuration (`src/monitoring/runtimeConfig.ts`); only `vite.config.ts` and `scripts/` read the
  environment. `console` is for warnings and errors only.
- **Styling is plain CSS on purpose** (`src/index.css`): the design system is a product decision
  (OPCIONAL: Tailwind, CSS modules, a component library).

## Routing

The app is built for `/app/` (Vite's `base`, `vite.config.ts`) and its router uses the same path as
its basename (`BASENAME` in `router.tsx`, from the build's `BASE_URL`): routes, links and the Web
Vitals labels stay written from the app's root (`/sign-in`), and the API builds the links in its
emails with `APP_BASE_PATH` (`/app` by default). The three must change together.

Every route is a child of a guard, as a layout route (`src/auth/guards.tsx`):

| Guard                      | Routes                                                                                                       | Behaviour                                               |
| -------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| `GuestOnly`                | `/sign-in`, `/forgot-password`, `/sign-up`                                                                   | signed in: back where a guard stopped the user, or home |
| none                       | `/accept-invitation`, `/confirm-email-change`, `/revert-email-change`, `/confirm-sign-up`, `/reset-password` | an emailed link opens in any state, signed in or not    |
| `RequireAuth`              | `/` (home), `/account`, inside `AppLayout`                                                                   | anonymous: to sign-in, and back after it                |
| `RequireRole role="admin"` | `/admin/users`, `/admin/invitations`                                                                         | another role: home                                      |

While the boot refresh runs nothing is decided: the guards show a loading screen instead of
flashing the wrong page. They decide what to show; the API decides what is allowed, so every
protected screen calls routes the API guards too ([security.md](security.md#authorization)).
The way back after sign-in is a path a guard recorded in the navigation state, never a value from
the URL, and it is checked to be a path of the app (`src/auth/return-path.ts`): sign-in cannot
become an open redirect. After a sign-out, whoever signs in next starts at home.

The root route's `errorElement` (`RouteErrorPage`) catches anything thrown while rendering: it logs
it, reports it (not a 404, which is a wrong link), takes a link's token out of the address bar if
the page failed before it could, and offers a way home. `*` is the not-found page.

## The API client and `call()`

`src/api/client.ts` is the one client: openapi-fetch, typed by `schema.d.ts`, with the page's
origin as its base and same-origin credentials, so the refresh cookie rides along and nothing
crosses origins. `pnpm contract` regenerates `schema.d.ts` from `openapi/api.json`, and
`pnpm typecheck` fails when the committed file does not match the contract
([openapi/README.md](../openapi/README.md)).

`call(api.GET(...))` folds every outcome into one shape the screens switch on
(`src/api/errors.ts`):

```ts
type ApiResult<T> = { ok: true; data: T } | { ok: false; failure: ApiFailure };
// failure: { status, message, retryAfterSec? }
```

- A network failure, a timeout or no answer is `status: 0`.
- A success answer without the API's `{ data, message }` envelope (other than a bodyless 204) did
  not come from the API (a proxy, a captive portal): it fails with `status: 502`, and never reaches
  a screen as data.
- A 429 carries `retryAfterSec` from `Retry-After`.
- `failedField(failure)` names the field a 400 is about (the API's validation and password-policy
  messages start with it: `password: Use at least 15 characters.`), so a page shows it next to
  that field.

There is no `try`/`catch` around API calls. A screen maps the statuses it expects (sign-in maps 401
to "Invalid email or password."); everything else goes through `describeFailure(failure)`. The
server's `message` is for developers and logs, never shown as is.

## Session

The web app's session is the API's browser session
([ADR 0014](adr/0014-one-api-for-browser-and-mobile-sessions.md),
[architecture.md](architecture.md#sessions)): `POST /api/auth/sign-in` answers a `BrowserSession`
(`{ accessToken, expiresIn, sessionId, user }`) and sets the refresh token as an httpOnly cookie
(`__Host-refresh_token` on `Path=/` in production, `refresh_token` on `/api/auth` elsewhere) with
a readable `has_session` hint next to it. No response body ever carries the refresh token.

- **The access token lives in the session store's memory** (`src/auth/session.ts`) and nowhere
  else: never `localStorage` or `sessionStorage`, where any injected script could read it. A page
  load therefore starts with one refresh (`boot()`), only when the `has_session` hint says there is
  a session to renew; without it the visitor is anonymous at once.
- **401 handling** (`src/auth/middleware.ts`, registered on the client): every request outside
  `/api/auth` carries the bearer token. A 401 to a request that carried one triggers one refresh,
  shared by every concurrent caller, and one replay; a second 401 signs out. A request is never
  replayed for another user than the one who sent it, and one that went out without a token is
  left alone.
- **One cookie change at a time across tabs:** tabs share the cookie, and refresh (which rotates
  it), sign-in (which replaces it) and logout (which clears it) all write it, so they take turns
  through two Web Locks. A refresh gives up after 10 seconds, a sign-in or a logout after 20, so a
  stalled one cannot hold a lock for every tab. Without Web Locks, one retry tells a lost race
  (the API answers 401 and keeps the session) from a dead session.
- **A refresh survives the page** (`keepalive`): the server rotates the token before it answers, so
  a refresh abandoned by a reload would otherwise leave the old cookie in the jar.
- **Sign-out is immediate** in the tab and in the other open tabs (`BroadcastChannel`): the hint is
  dropped first, then the logout leaves at once, with `keepalive`. If the server cannot be reached,
  the sign-in page says so and offers a retry, which names the sessions it ends (`sessionIds`), so a
  newer sign-in made meanwhile in another tab stands.
- **A password change** (`POST /api/account/password`) ends every session of the account and
  answers a new one for this browser, cookie included: it is stored as a sign-in's.
- **Account deletion** (the account page): the password confirms the owner, a checkbox that it is
  meant; the API deletes the account and ends every session, this tab and the others end theirs as
  a sign-out does, and the sign-in page says the account is gone. 403 is a wrong password; 409 the
  only administrator, or a password changed meanwhile.
- **What the deployment offers** (`GET /api/auth/capabilities`, `useCapabilities()`): asked once
  per page load; without email, the links to password recovery, sign-up, change of email and
  invitations are not shown.
- **Emailed links** carry their one-time token after `#` (`/app/reset-password#token=...`), which
  a browser never sends to a server. `useLinkToken()` reads it and takes it out of the address bar
  and the history at once; it lives in the page's memory only, and opening the page changes
  nothing: only the page's form spends the token, so a mail scanner that fetches the link does no
  harm ([security.md](security.md#password-recovery)).

## Forms, errors and accessibility

- **Forms** are `noValidate`: client checks give quick feedback (`src/auth/validation.ts`, and the
  new-password rules of `src/auth/password-rules.ts`, which mirror the API's policy and load only
  with the pages that set a password); the server's answer is final.
- **Fields** (`TextField`, `PasswordField`): a label names the input, `aria-invalid` marks it, the
  error describes it (`aria-describedby`). After a submit that did not go through,
  `useFocusFirstInvalid()` moves the focus to the first invalid field, so a screen reader announces
  the problem with it. `PasswordField` has a real button that shows or hides what was typed.
- **Messages** that appear without navigation use `Alert` (`role="alert"` for errors, `status` for
  notices), announced as they appear. A view that replaces another after an action starts with
  `FocusHeading`, which takes the focus so a screen reader says where the person is now.
- **Loading and retry:** `useLoader(fetcher, key)` gives `loading | loaded | failed` and a
  `retry()`; only the latest request may set state, so an answer that lands after unmount, a key
  change or a retry is dropped. `LoadFailed` renders the message and a retry button that keeps its
  place and the focus while retrying.

## Monitoring

All of it is optional and none of it is in the bundle every visit downloads.

- **Runtime configuration:** `/app/app-config.json`, fetched once per page load
  (`src/monitoring/runtimeConfig.ts`): `environment`, `release`, `sentryDsn`, `sentrySampleRate`,
  `webVitalsSampleRate`. The public web image writes it from its environment when the container
  starts, the dev and preview servers from theirs (`vite.config.ts`), so one build runs in every
  environment. It is public, like the bundle: never a secret
  ([environment.md](environment.md#web-variables)).
- **Error tracking** (`WEB_SENTRY_DSN`): without a DSN nothing is loaded and errors only reach the
  console. With one, the Sentry SDK is fetched as a chunk of its own after the first render; it
  captures uncaught errors and unhandled rejections, keeps a few from before it loaded, and sends
  errors only (no tracing, no replay). What leaves the browser is scrubbed first: no query
  strings, no cookies or headers, no user beyond an id, and the values of DOM breadcrumbs'
  attributes dropped ([observability.md](observability.md#error-tracking)).
- **Web Vitals** (`WEB_VITALS_SAMPLE_RATE`, every page load by default, 0 is off): LCP, INP, CLS,
  FCP and TTFB of the page load, measured by the web-vitals library (a lazy chunk, fetched only for
  a sampled page load) and sent once per metric when the page is hidden, with `sendBeacon`, to
  `POST /api/telemetry/web-vitals`. What leaves the browser: the metric, its value, the navigation
  type and the route pattern of the page (`/admin/users`), never its URL, query string or anything
  about the user. The API records them as metrics with the rating computed on its side
  ([observability.md](observability.md#web-vitals)). A new
  route's pattern goes in the API's `WEB_VITALS_ROUTES` (`apps/api/src/telemetry/web-vitals.schemas.ts`):
  `webVitalsReporter.spec.ts` fails until it is there.

## Tests

- **Unit and component specs** (`pnpm --filter web test`, part of `pnpm test`): Vitest with jsdom
  and Testing Library, next to the code (`*.spec.ts(x)`), queried by role and label.
  `src/test/http.ts` replaces `fetch` with a router keyed on `"METHOD /path"` that answers the
  API's envelopes, so nothing leaves the process and an unexpected request fails the test;
  `src/test/fixtures.ts` follows the generated contract types, so a contract change that breaks a
  fixture fails the type check; `renderRoute(path)` renders the real route tree in a memory router.
- **Coverage** (`pnpm test:coverage`): thresholds in `vite.config.ts` (lines 95 %, functions 93 %,
  branches 87 %, statements 93 %), a ratchet: raise them as coverage grows, lower them only in a
  reviewed pull request that says why ([testing.md](testing.md#coverage)).
- **Browser suite** (`e2e/web`, `E2E_SUITES=web pnpm test:e2e`, which builds the API and the app first): Playwright in
  Chrome against the built app (`vite preview` on `http://localhost:4173/app/`, `/api` forwarded)
  and the built API on port 3100, on its own database (`<db>_e2e`, reseeded every run), its email
  read from Mailpit ([testing.md](testing.md)).

## Build and budget

`pnpm --filter web build` (part of `pnpm build`) type-checks and writes `apps/web/dist/`: an
`index.html`, hashed assets under `assets/`, no inline script. `pnpm perf:check` measures the
gzipped build against `apps/web/performance-budget.json`: the JavaScript every visit downloads
(111 kB), the error tracking chunk, the Web Vitals chunks, the account and admin pages (lazy),
the total and the CSS. A page few visits need is a lazy route, so it stays out of the initial
budget ([testing.md](testing.md#performance-budget)).

## How it is served

In development, `pnpm dev` (or `pnpm --filter web dev`) serves the app at
`http://localhost:5170/app/` and forwards `/api` to the API (`API_PROXY_TARGET`,
`http://127.0.0.1:3070` by default), keeping the `Host` the browser sent; `/` and `/app` redirect
to `/app/`.

In a deployment, the public web image (`deploy/web-image/`, [architecture.md](architecture.md))
serves the build under `/app/` on the site's origin, next to `/api`
(`deploy/web-image/nginx/routes/web.conf.template`):

| Path                           | Answer                                                                                             |
| ------------------------------ | -------------------------------------------------------------------------------------------------- |
| `/app`                         | 301 to `/app/`                                                                                     |
| `/app/app-config.json`         | the runtime configuration, from the container's environment, `no-store`                            |
| `/app/assets/*`                | the hashed build output, cached for a year (`immutable`); a missing one is 404, never `index.html` |
| `/app/*` like a file           | the file, or 404                                                                                   |
| any other `/app/*`             | `index.html`, revalidated on every load (`no-cache`), so a deployment is picked up at once         |
| `/sign-in`, `/reset-password`… | 301 to `/app/...`, the query kept: links emailed before the app moved under `/app/`                |

Every response of the app carries its own headers
(`deploy/web-image/nginx/spa-security-headers.conf`): a Content-Security-Policy that allows this
origin only (`default-src 'self'`, no inline script, no third party; `connect-src` adds the error
tracker's ingest origin when `WEB_SENTRY_DSN` is set), `X-Frame-Options: DENY`,
`Referrer-Policy: no-referrer` (pages are opened from one-time links), `nosniff`, a
`Permissions-Policy` and `Cross-Origin-Opener-Policy: same-origin`. HSTS belongs to the TLS proxy
in front ([security.md](security.md#https)). Widen the CSP per directive, in review, when the app
needs it.
<!-- prometeo:begin landing -->

The landing answers `/` and `/es/` on the same origin, under a stricter CSP of its own (no script
at all).
<!-- prometeo:end landing -->
<!-- prometeo:begin mobile -->

With the mobile app, `/app/*` addresses are its links too: a phone with the app installed opens
them in it (the link files under `/.well-known/`), any browser gets this app.
<!-- prometeo:end mobile -->

The image checks its runtime settings before nginx starts
(`deploy/web-image/nginx/18-validate-runtime-config.sh`): a bad value stops the container and names
the variable.

## Adding a page

1. **Page** in `apps/web/src/pages/` (here `NotesPage.tsx`, for an API module that serves
   `/api/notes`): data through `api` + `call()`, loading and retry through `useLoader`, user
   messages through `describeFailure`.

   ```tsx
   import { useState } from 'react';
   import { api } from '../api/client';
   import { call, describeFailure } from '../api/errors';
   import { Alert } from '../components/Alert';
   import { LoadFailed } from '../components/LoadFailed';
   import { useLoader } from '../hooks/useLoader';

   const fetchNotes = () => call(api.GET('/api/notes', { params: { query: { limit: 50 } } }));

   export function NotesPage() {
     // Bumping the version reloads the list after a change.
     const [version, setVersion] = useState(0);
     const { state, retry } = useLoader(fetchNotes, version);
     const [title, setTitle] = useState('');
     const [failure, setFailure] = useState<string | null>(null);
     const [saving, setSaving] = useState(false);

     async function create() {
       if (title.trim().length === 0) {
         setFailure('Write a title.');
         return;
       }
       setSaving(true);
       const result = await call(api.POST('/api/notes', { body: { title } }));
       setSaving(false);
       if (!result.ok) {
         setFailure(describeFailure(result.failure));
         return;
       }
       setFailure(null);
       setTitle('');
       setVersion((current) => current + 1);
     }

     return (
       <section className="stack" aria-labelledby="notes-heading">
         <h1 id="notes-heading">Notes</h1>
         <form
           className="stack"
           noValidate
           onSubmit={(event) => {
             event.preventDefault();
             void create();
           }}
         >
           {failure !== null && <Alert>{failure}</Alert>}
           <div className="field">
             <label htmlFor="note-title">Title</label>
             <input
               id="note-title"
               value={title}
               maxLength={200}
               onChange={(event) => {
                 setTitle(event.target.value);
               }}
             />
           </div>
           <button type="submit" disabled={saving}>
             {saving ? 'Saving…' : 'Add note'}
           </button>
         </form>
         {state.kind === 'loading' && <p role="status">Loading notes…</p>}
         {state.kind === 'failed' && (
           <LoadFailed
             failure={state.failure}
             retrying={state.retrying}
             onRetry={() => void retry()}
           />
         )}
         {state.kind === 'loaded' &&
           (state.data.items.length === 0 ? (
             <p>No notes yet.</p>
           ) : (
             <ul>
               {state.data.items.map((note) => (
                 <li key={note.id}>{note.title}</li>
               ))}
             </ul>
           ))}
       </section>
     );
   }
   ```

2. **Route** in `apps/web/src/router.tsx`, under the guard it needs (`RequireAuth`, or
   `RequireRole role="admin"`): `<Route path="notes" element={<NotesPage />} />`, or a `lazy` route
   when few visits need it. Its pattern (`/notes`) goes in the API's `WEB_VITALS_ROUTES`.
3. **Navigation** in `apps/web/src/components/AppLayout.tsx`: `<NavLink to="/notes">Notes</NavLink>`
   (wrapped in a role check if only some roles may see it; the API enforces access anyway).
4. **Spec** next to the page (`NotesPage.spec.tsx`): `stubFetch` the routes it calls,
   `renderRoute('/notes')`, and assert by role and label: the list, the empty state, the failure
   and its retry.
5. **Browser suite**, when the page is a critical journey: a spec in `e2e/web/`.
