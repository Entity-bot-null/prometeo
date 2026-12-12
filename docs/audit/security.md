# Audit Hub security

What Audit Hub (`apps/audit-api`, `apps/audit-panel`) does beyond Prometeo's generic controls, and
where. It complements [docs/security.md](../security.md): the controls there (tokens and sessions,
passwords, CSRF, CORS and XSS, security headers, HTTPS, rate limiting, validation, secrets,
logging, error tracking data, Redis, email, dependencies, container images, delivery and analysis)
apply to Audit Hub's API and panel too. Reporting a vulnerability:
[SECURITY.md](../../SECURITY.md).

Audit Hub's API keeps the web template's account flows (links opened in a browser, under
`APP_ORIGIN`), with what this page adds: a second factor for every account, panel roles, closed
sign-up and the audit log's own guarantees. Its variables:
[operations.md](operations.md#environment-variables).

## Authentication

### Second factor and recent authentication

Every account (`member`, `viewer`, `auditor`, `admin`) signs in with a password and a code from
an authenticator app (TOTP, RFC 6238), as decided in
[ADR 0012](adr/0012-require-totp-and-recent-authentication.md):

- **The password step** answers `{ mfa: 'verify' | 'enroll', challengeToken, expiresIn: 300 }`.
  The challenge is 32 random bytes; the database keeps its SHA-256 only. It lasts 5 minutes and 5
  attempts, works once, and dies with a password change (it carries the account's
  `security_version`). A confirmed sign-up or an accepted invitation answers an `enroll` challenge
  too: no account gets a session before its second factor.
- **The second step** (`POST /api/auth/mfa/verify`, or `enroll` then `enroll/confirm`) starts the
  session. A code works once: the factor keeps the last 30-second step it accepted, and a code of
  that step or an older one is refused (replay), with one step of tolerance either side. The
  secret is 20 random bytes, sealed with `AUDIT_SECRETS_KEY` (`mfa_factors`).
- **Recovery codes:** 10, shown once at enrollment, each works once; stored as
  HMAC-SHA-256 with a pepper derived from `AUDIT_SECRETS_KEY` (the previous key's too, during a
  rotation). Using one, regenerating them (`POST /api/account/mfa/recovery-codes`, after a
  step-up) or an administrator's reset sends the `mfa_changed` notice.
- **Lost phone and no codes:** an administrator resets the factor (`POST /api/users/:id/mfa-reset`,
  with a reason, after a step-up; never their own), or an operator runs
  `pnpm --filter audit-api user:reset-mfa` on the server. Either ends the person's sessions; the
  next sign-in sets a new factor up.
- **Tokens:** `mfa: true` and `amr` (`pwd`, `otp`, `rcv`, `mfa` after a refresh) say how the
  session started. The payload requires `mfa: true`; refresh refuses a family without
  `sessions.mfa_verified_at`.
- **Recent authentication (step-up):** exports, application keys and webhook secrets, response
  actions, legal holds, retention policies, roles and application assignments, erasure and MFA
  resets need a step-up within 5 minutes: `POST /api/account/step-up` with the password and a
  fresh code answers an access token with `ra` (its time). Without it they answer **403** with
  `Audit-Error: reauthentication_required`, which the admin pages turn into the step-up dialog. It
  does not survive a refresh: at most one access token.
- **Limits:** 10 a minute per IP on every second-factor route, like sign-in. Every refused code is
  a security event of Audit Hub's own (`hub.session.sign_in_failed`, stage `second_factor`), which
  the detection rules read like any application's.

### Who may sign in

Audit Hub's panel is for the people who read the audit log
(`apps/audit-api/src/auth/panel-access.ts`): administrators, and auditors and viewers who see at
least one application still in service. A member, or an auditor or a viewer without one, keeps the
account but starts no session:

- **Sign-in** answers 403 "Your account does not have administrative access to this panel" once
  the password is right, before any second factor, and records `hub.session.sign_in_failed` with
  outcome `denied` and `noPanelAccess` (the brute-force rules count it, like any failed
  sign-in). A wrong password answers 401 as for anyone, so the 403 tells nothing to someone
  without the password; a disabled account is refused first, as a wrong password.
- **Every start of a session** (a code, a recovery code, the set-up after an invitation, a new
  password while signed in) checks again, under the account's row lock: 403, and the set-up of a
  second factor is not confirmed (no recovery codes the person would never see).
- **A refresh** of an account that lost its way in (its role changed to member, its last
  application unassigned or retired) ends its session family instead of renewing it. The access
  token in hand lasts at most its 15 minutes; a role change stops it at once
  (`security_version`).
- It is read from the database each time: the access token carries the role, not the
  applications.

Nothing else creates a way in: public sign-up stays closed ([Sign-up](#sign-up)), and invitations
and `user:create` give panel roles only. The panel says the same sentence on a 403 at sign-in.

### Sign-up

**Audit Hub keeps it closed.** Its accounts come from an administrator's invitation or
`user:create`, and a member could not sign in anyway ([Who may sign in](#who-may-sign-in)), so
`SIGN_UP_ENABLED=true` stops the boot (`env/env.schema.ts`). The routes stay, answering 403
("Sign-up is closed"); the sign-in page offers no link, and `/sign-up` says how accounts are made.
The mechanism, where a project opens it: [docs/security.md](../security.md#sign-up).

### Invitations

Administrators invite people from the Invitations page (`/api/admin/invitations`, `@Auth('admin')`:
the role is checked by the API on every route, whatever the panel shows):

- **Access to the panel comes with it.** The role is admin, auditor or viewer (a member could not
  sign in), and an auditor's or a viewer's invitation names the applications they will see
  (`invitation_apps`: at least one, not Audit Hub's own, not retired; an admin's, none). They are
  assigned on acceptance in the same transaction, as by whoever invited, so the new account signs
  in at once. An invitation whose applications were all retired since, or a member's from
  before, answers 404 like any dead link: the administrator sees it pending and invites again.
- **No account until it is accepted.** An invitation lives in `invitations` (address, role, who
  invited) until its link is accepted; sign-in, recovery and the user list never see it. Inviting
  an address that has an account answers 409 (administrators see every account anyway); inviting
  one again replaces its invitation and link; revoking deletes it and its link at once.
- **The person chooses their own name and password** (`POST /api/auth/invitations/accept`, the
  password policy applies, a refused one keeps the link): the administrator never knows it. The
  **role is fixed by the administrator** and read from the invitation under its row lock when the
  account is created: nothing in the request can change it. An invitation works only while
  **whoever sent it is still an administrator**: a demotion or a deletion voids the invitations
  they sent, with the role they grant. Accepting takes the address's lock, as inviting does, so a
  new invitation cannot be created alongside an acceptance. The acceptance signs the new account
  in, ending any session the browser had, like a sign-in.
- **The token:** 256 bits minted when the message is sent, only its SHA-256 stored on the
  invitation, 7 days, once (the invitation row is deleted in the transaction that creates the
  account: two acceptances, one account; an address that got an account meanwhile answers 409).
  The link is `APP_ORIGIN/accept-invitation#token=...`, handled like every emailed link.
- **Limits:** 30 invitations per 15 minutes per IP; per address, one message a minute and
  `MAIL_DAILY_LIMIT_PER_ADDRESS` a day (an administrator who resends too soon gets 429, and the
  earlier invitation stands); 10 acceptances per 15 minutes per IP. Expired invitations are swept.
- **Logs** name invitations and accounts by id (who invited, who revoked, which account was
  created with which role), never the address.

### Password recovery and change

- **Asking for a link** (`POST /api/auth/password-resets`, `auth/password-reset.service.ts`):
  answers 204 at once, the same for any address, before looking it up; the lookup and the queueing
  run after the answer, so neither the body, the status nor the timing tells whether an account
  exists. Limits: 5 requests per 15 minutes per IP, and per address one message a minute and
  `MAIL_DAILY_LIMIT_PER_ADDRESS` a day (shared by every instance,
  [Email](../security.md#email)); an address differing only in letter case or spaces is the same
  address. 503 when email is off, and
  `GET /api/auth/capabilities` tells the panel not to offer it.
- **The token** (`auth/account-tokens.ts`): 256 random bits, minted when the message is sent; the
  database keeps only its SHA-256, with its purpose, account, the address it was sent to and the
  account's `security_version`. Valid for 30 minutes and once; a new link replaces the earlier
  unused ones; a credential change ends every outstanding one. Expired and used tokens are swept
  after a day.
- **The link** is `APP_ORIGIN/reset-password#token=...` (never built from a request's Host). The
  token travels after `#`, which browsers never send to a server or in a `Referer`; the page reads
  it, removes it from the address bar and the history at once (`replace`), keeps it in memory only
  (never browser storage) and drops it once used. Opening the link changes nothing: only the
  form's submit spends it, so a mail scanner or a preview that fetches it does no harm. The
  panel's web server sends `Referrer-Policy: no-referrer` and a CSP without third parties on every
  page.
- **Using it** (`POST /api/auth/password-resets/confirm`): the new password is checked first (a
  refused one keeps the link working); then one transaction, under the account's row lock, locks
  the token row (`FOR UPDATE`), requires it unused, unexpired, for the same account, address and
  `security_version`, marks it used, replaces the hash, increments `security_version`, ends every
  refresh session and other reset link, and queues a notice to the owner. Two simultaneous uses:
  one 204, the other 404. Any failure rolls all of it back. An unusable link answers one 404
  ("invalid or expired"), whatever the reason.
- **Changing it while signed in** (`POST /api/account/password`, the Account page): requires the
  current password (403 otherwise, 5 attempts per 15 minutes per IP), applies the same policy, and
  in one transaction under the row lock refuses a change if the password changed meanwhile (409),
  increments `security_version`, ends every session and reset link, and queues the notice. The
  browser that asked carries on in a new session the answer brings (new cookie); every other
  device is signed out at once.
- **The notice** ("your password was changed", never held back by the per-address limits) says
  when and how, and links to password recovery in case it was not the owner. It carries no token.
- **Logs** name the account by id, never its address; tokens, passwords and links are never logged
  (the logger also redacts credential shapes).

## Authorization

The two layers of [docs/security.md](../security.md#authorization) (role, then ownership in the
query) apply to Audit Hub's API.

In Audit Hub a third layer applies to audit data: the **application** ([access by
application](#audit-hubs-own-log-exports-and-the-query-api)). Roles are `member` (who cannot sign
in: [Who may sign in](#who-may-sign-in)), `viewer`, `auditor` and `admin`; an administrator changes
them (`PATCH /api/users/:id/role`, after a step-up), which increments the account's
`security_version` in the same transaction, so its access tokens stop at once. The last
administrator who may sign in cannot be demoted (409).

### Disabling and removing Audit Hub's accounts

Administrators only, after a step-up, each recorded in Audit Hub's own log:

- **Disable** (`PATCH /api/users/:id/status`, `{ "disabled": true }`; `hub.user.disabled`):
  sets `users.disabled_at`, ends every session and raises `security_version` in one transaction,
  so the person is signed out everywhere at once. While it is set:
  - sign-in answers exactly as for a wrong password (the record says the password was right:
    `accountDisabled`, a signal of a former member's attempt);
  - refresh, the access-token guard, the second factor's step, a password reset, a change of
    email and its undo link refuse the account, also when the column was set by hand;
  - it gets no alert email, cannot be assigned an alert, and an invitation it sent cannot be
    accepted.

  Enabling it again (`{ "disabled": false }`; `hub.user.enabled`) restores the sign-in.

- **Remove** (`DELETE /api/users/:id`; `hub.user.removed`): for someone who left or asked to be
  removed. The account keeps its id, so the records that name it (Audit Hub's own log, alerts,
  holds, exports, erasures) still resolve, but nothing of the person stays:
  - its address becomes `removed+<id>@users.invalid` (never deliverable, RFC 2606), its name
    "Removed user", its password one nobody knows, its role `member`;
  - its second factor, recovery codes, sessions, one-time links, unsent messages, assignments
    and the invitations it sent are deleted;
  - the open alerts assigned to it go back to nobody, with the change in their history.

  It stays disabled for good (a CHECK constraint), and nothing changes it any more (409). Audit
  Hub's own log keeps what the person did, by id, under its own retention (its personal fields,
  network and device, expire first): a removal never erases security evidence.

- Nobody disables or removes their own account, nor the last administrator who may sign in. Every
  change that could leave no administrator takes the same database lock, so two administrators
  acting on each other at once cannot both succeed.

Role changes apply at the next refresh. `SessionsService.revokeAll(userId)` ends every refresh
session at once; an access token already issued stays valid until it expires (at most 15
minutes) unless the account's `security_version` changes: a password change or reset increments
it, and `JwtAuthGuard` then refuses every older access token at once. Increment it in the same
transaction for any other change that must end access at once (a role removed, an account
disabled or removed, as above).

### Route protection

`RequireAuth`, `RequireRole` and `GuestOnly` are layout routes. They decide what to **show**; the
API decides what is **allowed**. Never rely on a hidden link or a client guard alone.

## Secret rotation

`JWT_ACCESS_SECRET` and the other secrets rotate as
[docs/security.md](../security.md#secret-rotation) says.

Audit Hub's two keys ([operations.md](operations.md#environment-variables)) rotate with a previous
value too, and never live in the database:

- **`AUDIT_SECRETS_KEY`** encrypts the connected applications' signing secrets, pseudonymization
  keys and webhook secrets (AES-256-GCM, each ciphertext bound to its row and naming its key).
  Deploy the new key with the old one as `AUDIT_SECRETS_KEY_PREVIOUS`, run
  `pnpm --filter audit-api audit secrets:reencrypt` (in a deployment,
  `node dist/integrity/audit.cli.js secrets:reencrypt` with the API image), then remove the previous
  key. A leaked key: the same, then rotate every application's signing key and webhook secret, which
  it exposed.
- **`AUDIT_INTEGRITY_KEY`** signs the seals and checkpoints. Deploy the new key with the old one as
  `AUDIT_INTEGRITY_KEY_PREVIOUS` and keep the previous one as long as you keep seals it signed: a
  seal signed with a key no longer configured is accepted only when a later seal, chained to it,
  verifies with a current key. A leaked key: rotate it and take a checkpoint
  (`audit checkpoint`) to keep outside Audit Hub at once; seals signed before then are as good as
  the checkpoints kept elsewhere.

## Audit log: integrity, retention and erasure

What Audit Hub promises about the records it keeps, and how each promise is enforced:

- **Nobody changes a record unnoticed.** Every event carries a SHA-256 content hash over its
  canonical form ([contract.md](design/contract.md)); every minute, each stream
  (application, category) is sealed in time windows: the window's leaves (event id and content
  hash), chained to the previous seal and signed with `AUDIT_INTEGRITY_KEY`
  ([ADR 0008](adr/0008-seal-the-audit-log-in-time-windows.md)). A daily verification
  recomputes everything, the content hashes from the stored columns included, and names by id
  whatever was changed, added or deleted; a daily checkpoint signs every stream's head. Keep the
  checkpoint digests outside Audit Hub (`audit checkpoint` prints them): with the key and the
  database together, someone could rebuild the chain, but not one that matches a digest kept
  elsewhere. Failures page (`AuditHubIntegrityCheckFailed`,
  [runbook 20](incident-response.md#20-audit-log-integrity-verification-failed)).
- **Nobody deletes a record but retention, an erasure of scope events, or the end of an
  application's service.** See [Audit Hub's audit tables](#audit-hubs-audit-tables): the triggers
  and the API's rights; each deletion runs inside a database function, the only way past the
  triggers. Retention runs daily (`audit_purge`), per application and class, never below the
  minimums, never before a record is sealed, never what a legal hold matches. Every deletion
  records how many events of each seal it deleted (`retention_runs`, `retention_run_seals`), so
  the verification tells it apart from tampering. A job that stops running alerts
  (`AuditHubRetentionSweepMissing`).
- **Personal data goes first.** Network and device data (IP address, user agent and client
  hints, device id, labels such as a person's name, a phone masked at the origin, place) live in
  `event_personal`, coordinates in `event_locations`, kept 90 and 30 days by default, each row
  bound to its event by a salted digest: the event stays verifiable without them. Emails are never
  stored, only their keyed pseudonym (HMAC-SHA-256 with the application's pseudonymization key);
  phones never in clear: a phone that is not masked (`•••• 1234`, its last four digits) is
  dropped at ingest. Coordinates are approximate (0.01°) unless the person allowed the precise
  position, and then only when a session starts (five decimals): each row keeps its decimals
  (`coordinate_decimals`) and its digest is read at them, so rows written before precise ones
  existed still verify. Columns added to `event_personal` after its first rows (the masked phone,
  the client hints) are in its digest only when present, for the same reason.
- **Right to erasure** (LFPDPPP's cancellation, GDPR's erasure): `audit_erase_subject` deletes the
  personal rows of every event where the subject is the actor or the resource, and what the rules
  derived of them (devices, countries, last sign-in and place), except what a legal hold keeps, and
  records the request. It is requested by the application's connector
  (`AuditErasureService.erase`, `POST /api/connector/subjects/:subject/erasure`, signed), by an
  account deletion event, or by an
  administrator from the admin pages (`POST /api/connected-apps/:appId/subjects/:subject/erasure`,
  after a step-up). Each is recorded in `erasure_runs` and in Audit Hub's own log. Its body
  chooses the scope (none: `personal`):
  - `personal`: the events remain, pseudonymous, until their retention;
  - `events`: once the controller cancels the person's data, their events go too
    (`audit_delete_events`): the sealed ones at once, the rest by the daily sweep once sealed,
    never what a hold keeps; the seals keep their digests and counts, so the chain still
    verifies.
- **Blocking** (LFPDPPP art. 24): once a subject has an erasure in an application, what is kept of
  the events that occurred up to their last erasure is never processed for that person:
  - the subject's view, a search by their id or their email (and its export), the same person
    found across applications, and the query API's `activity` and `export` leave those events out;
  - the rules do not process them for that person, and one that arrives after the erasure (it
    waited in the application's queue) loses its personal rows when the rules read it
    (`audit_erase_late`), unless a hold keeps it;
  - a search by anything else still finds them, pseudonymous, so the log stays whole for security
    investigations, and an event's detail says its user is blocked.

  What the subject does after the erasure (an account that stays) is new data, shown and
  processed as usual. An active legal hold that names them lifts the block (the legal exception
  the data is kept for). Only the applications a caller searched and may see are considered:
  nobody learns of an erasure elsewhere (`explorer/blocked.ts`).

- **End of an application's service** (administrators, after a step-up and typing its slug:
  `POST /api/connected-apps/:id/deletion`; on the server, the CLI's `app:delete`,
  [operations.md](operations.md#privacy-requests-accounts-and-the-end-of-an-application)): only a
  suspended application. Its events are deleted in
  batches (`audit_delete_events`, 10 seconds a call; one deletion of an application at a time,
  a second one waits up to 5 seconds, then answers `deleting`), never what a hold keeps; once none
  is left, what Audit Hub derived from them (alerts, response actions, what the rules remember,
  its keys and assignments) goes too (`audit_finish_application_deletion`), and the application
  is retired for good: no keys, no webhook, a new pseudonymization key nobody holds. Its seals,
  its catalog and the records of the deletion stay, so the verification still passes. Recorded as
  `hub.app.deleted`.
- **Legal holds** (administrators: `POST /api/legal-holds`) keep what they match (a subject, a
  pseudonymized email, a resource, a period) from retention and erasure until released, with the
  case reference and the reason; neither is ever deleted.

## Audit Hub's audit tables

The audit log is append-only in the database itself, whoever writes to it
([ADR 0007](adr/0007-make-audit-tables-append-only-with-retention-in-the-database.md)):

- **No update, ever; no delete but retention, erasure and the end of a service.** A trigger
  (`audit_forbid_mutation`) on `audit_events`, its satellite tables (`event_personal`,
  `event_locations`), the catalogs, the seals and leaves, checkpoints, verifications, retention
  and erasure runs, legal holds and their releases, `ingest_exceptions` and `alert_activities`
  refuses every `UPDATE` and `DELETE`, the tables' owner included. The only deletes are inside
  `SECURITY DEFINER` functions:
  - `audit_purge` (retention, per application and class) and `audit_purge_ingest_exceptions`
    (90 days);
  - `audit_erase_subject` (a subject's personal rows, and what the rules derived of them) and
    `audit_erase_late` (the personal rows of one of their events that arrived after it);
  - `audit_delete_events` (a subject's events, on an erasure of scope `events`; or a suspended
    application's whole log) and `audit_finish_application_deletion` (what was derived from that
    log, once it is empty).
- **The API's role cannot change them either.** `audit_apply_runtime_privileges('app_runtime')`
  takes `UPDATE`, `DELETE` and `TRUNCATE` on those tables away from the API's role, takes
  `EXECUTE` on those functions away from `PUBLIC` and grants them to the API's role. The migration
  calls it; call it again, as the migrator, after any `GRANT … ON ALL TABLES` (in Audit Hub's
  deployment, under `deploy/`) and after every restore
  ([disaster-recovery.md](../disaster-recovery.md#restore-procedure)): the nightly backup is
  dumped with `--no-privileges`, so a restore brings the functions back with PostgreSQL's default,
  `EXECUTE` for every role, and they delete audit records as their owner. The API checks its own
  rights at boot: append-only tables it can change, or a `SECURITY DEFINER` function every role
  may run (`app_database_privileges_ok`, alert `AuditHubDatabasePrivilegesTooBroad`); in
  development it connects as the owner and says so in its log.
- **`recorded_at` belongs to the database:** a trigger sets it to the transaction's start, to the
  millisecond, whatever the insert says, and refuses a transaction without a `transaction_timeout`
  between 1 ms and 15 s: write events in a transaction that starts with
  `SET LOCAL transaction_timeout = '10s'` (ingestion does). No event can then commit more than 15
  seconds after its `recorded_at`, so a time window that ended 2 minutes ago is final and can be
  sealed ([ADR 0008](adr/0008-seal-the-audit-log-in-time-windows.md)).
- **Retention minimums are in the database too:** `audit_retention_min_days()` (security 730 days,
  audit 365, access 180, system 30, audit access 730, personal data 90, coordinates 30) bounds
  `retention_policies` (a `CHECK`) and `audit_purge`, which also refuses anything inside the
  application's longer policy, any event not yet sealed and anything a legal hold matches.
- **The test suites** empty these tables with `TRUNCATE` (not blocked: the API's role has no
  `TRUNCATE` right), and play the attacker with `SET LOCAL session_replication_role = replica`,
  which only a superuser can set.

Integrity (seals, verification, checkpoints) and its commands: `pnpm --filter audit-api audit …`
([operations.md](operations.md#commands)).

## Audit Hub's own log, exports and the query API

- **Audit Hub audits itself.** Sign-ins and their failures, second-factor changes, roles and
  application assignments, application keys, alerts, response actions, legal holds, retention
  policies and erasures are events of Audit Hub's own application (`audit-hub`), and so is every
  **read** of audit data (`audit_access`): a search (the names of its filters, never their
  values), an event, a subject, a resource or a security view, the list of alerts or one alert
  (they name the people they are about), an export (with its digest), and each request of the
  query API. They are sealed, verified and kept like any application's, and
  the detection rules read them (`apps/audit-api/src/hub-audit/hub-actions.ts`).
- **Access by application.** Administrators see every application; auditors and viewers only the
  ones assigned to them (`PUT /api/users/:id/apps`); members none. The filter is inside every
  query, so an event of another application answers **404**, exactly like a missing one. The
  admin pages list them from `GET /api/account/apps`.
- **What the explorer's rows carry.** A page of events is its summary only: the catalog's
  description of each action, the actor's label while the personal data is kept (never an email
  address: Audit Hub keeps only its pseudonym), or the name of Audit Hub's own account for its
  events. The rest of an event (network data, its change and details, its integrity) is read
  when its detail is opened (`GET /api/events/:id`), and that read is recorded. The detail reads
  the user agent and the client hints in full there (the browser's real brand and version, the
  system's version, a phone's model): the stored families stay what the rules compare.
- **What the panel's browser says of itself.** Audit Hub's own pages ask for client hints
  (`Accept-CH`, `apps/audit-panel/nginx/security-headers.conf`), and its own events keep them with
  the user agent: an administrator's or an auditor's browser and system, exactly, in its own log.
- **Exports** (administrators and auditors, after a step-up): CSV or JSON Lines, streamed in
  batches, at most 100,000 rows (status `truncated` past it). No personal data (no IP, user agent
  or label), the explorer's filters, and the cells a spreadsheet would run as a formula (starting
  with `=`, `+`, `-`, `@`, a tab or a carriage return) prefixed with `'` (OWASP CSV injection).
  The body's SHA-256 is the `Content-Digest` trailer (RFC 9530) and is kept with the export
  (`GET /api/exports/:id`, and the list `GET /api/exports`: each person's own, an
  administrator's everyone's): a copy can be checked later. The filters are kept with it, an email or
  an IP only as `(given)`.
- **Query API for applications** (`/api/connector/subjects/:subject/...`, signed with the
  application's key like ingestion, its own data only): `activity`, the actions the catalog marks
  user-visible with minimal fields and no IP, for "my account's security"; `export`, every event
  of the user with what is still kept of it (right of access, 100 a page); `erasure` (above).

## Detection rules

### Risk score

Every event gets a risk score (0–100) when it arrives (`apps/audit-api/src/ingest/risk.ts`), from
what is known then: its severity's weight (info 0, low 10, medium 30, high 60, critical 80), 10 more
for a failure, 15 for a denial, 5 when the client declared something the server did not see, and
the points of enrichment signals; at most 100. It is stored with the event and never changes
(history-based rules raise alerts instead). The overview counts an event of 60 or more (a high
severity's weight) as high risk, and the explorer filters by it (`minRisk`).

### The rules

Audit Hub reads every event twice (`apps/audit-api/src/rules`), and the sources' state every minute.
The catalog (`apps/audit-api/src/alerts/rule-catalog.ts`, served by `GET /api/detection-rules` and
shown under Detection rules) says what each rule looks for in words that claim no more than it does,
its severity, how its detections group into one alert, its window and whether it resolves by itself.
The thresholds below are its defaults (`rules/rules.constants.ts`): an administrator tunes them
within bounds ([below](#tuning-floods-and-silences)).

- **On every event** (`realtime-rules.service.ts`), in order behind a cursor, 20 s after the event
  (an ingest transaction may still commit until then), one instance at a time:
  - a successful sign-in (catalog tag `auth.sign_in`): a device the account never used (by its
    installation id, else its user agent's family), a country it never signed in from, travel
    faster than 900 km/h (accuracy radii taken off, events less than 60 s apart ignored), an IP of
    a hosting or VPN network (the operator's ASN list), a device more than 500 km from its IP. A
    first sign-in is never suspicious. Any of them raises `suspicious_sign_in` and sends the
    application `security.sign_in_suspicious` ("Was it you?"). An account back after 90 days
    without activity raises `dormant_account`;
  - `auth.session_reuse` (a replaced token presented again) raises `session_reuse`;
    `iam.privilege_changed` raises `privilege_change`;
  - `privacy.erasure_requested` (an account deleted in the application) erases the subject's
    personal data at once (`audit_erase_subject`, via `event`);
  - `response.executed` settles the response action it reports.
- **Every 5 minutes, on the last 15** (`periodic-rules.service.ts`): failed sign-ins of one account
  (10, `brute_force_account`) or from one IP (20, `brute_force_ip`); one IP failing for 10
  accounts (`credential_stuffing`, critical); 5 bulk exports, 3 bulk deletions or 50 reads of
  other users' data by one actor (`mass_export`, `mass_delete`, `mass_read`); one session reference
  used by two accounts within an hour (`token_reuse`, critical); one IP failing against two
  applications that have correlation on (`multi_app_attack`). A group alerts again only with
  events newer than the previous run.
- **Every minute, over the sources** (`source-health-rules.service.ts`, `sources/`), one
  instance at a time: no heartbeat from the application's connector within its heartbeat timeout
  after one was seen (`source_silent`, high); its oldest queued event older than 15 minutes, as
  its heartbeat reports (`source_backlog`, medium); 20 events refused by validation within 15
  minutes (`ingest_rejections`, medium, its reasons counted); events the connector numbered and
  Audit Hub has not received after 10 minutes (`coverage_gap`, high: inferred from the sequence
  numbers, never from silence alone). Each is one alert while it lasts and is resolved by Audit
  Hub once it clears, with a note in its history. A source with heartbeats and no events is
  idle, never an alert: no events is not a loss. A failed integrity verification, whatever ran it
  (the daily job, the CLI), raises one critical `integrity_failure` per application it names,
  never resolved by itself.

Alerts are grouped (one open alert per rule and subject or source: a repeat adds an occurrence)
and carry ids, counts, countries and signals, never an email or an IP: an address is named by an
HMAC keyed from `AUDIT_SECRETS_KEY`. A suspicious sign-in's also carries the device's families or
model and the figures behind its signals (the distance, minutes and speed of an impossible
travel; how far a device was from its address), never a place.

**Reading an alert** (`GET /api/alerts/:id`) says why it fired in words
(`apps/audit-api/src/alerts/alert-explanation.ts`: what its rule looks for as configured now, what
it saw at its latest occurrence), counts what the events behind it have in common (how they ended
and their reasons, the actions, the accounts, countries and devices), lists them as the explorer
does, and names the person it is about (their application's label, from those events, while the
personal data is kept) and the accounts working on it. All of it is looked up when read: the
alert itself keeps ids. The list names each alert's person too, one query per page; both reads
are recorded (`hub.alerts.searched`, `hub.alert.viewed`). A new alert notifies the application (webhook
`alert.created`), the chat channels from medium severity, and by email the administrators and the
application's auditors from high, unless a silence covers it (below): the application's webhook is
its integration and always goes. Rules never act on a person: every action is a human's request
([ADR 0013](adr/0013-deliver-webhooks-and-response-actions-through-an-outbox.md)), which keeps
automated decisions out of reach of the data subject (LFPDPPP and GDPR opposition to automated
processing). Alerts, their notes and assignments are visible per application: administrators see
every one, auditors and viewers those assigned to them (`user_app_assignments`); viewers only
read; any other answers 404, as one that does not exist.

Closing an alert (resolved, false positive) takes a reason of 10 to 500 characters, kept in its
history; reopening one starts its escalation over. Acknowledging it (`POST
/api/alerts/:id/acknowledge`, or moving it to In review) records who took it on and when, makes
them its assignee when nobody is, and stops its escalation.

### Tuning, floods and silences

- **Settings per rule** (`detection_rule_settings`, `PUT /api/detection-rules/:rule`): on or off
  (off, it raises nothing: what it would detect goes unnoticed, and a suspicious sign-in sends no
  "Was it you?"); a severity in place of its own, for rules that have one fixed; each parameter
  a whole number within the catalog's bounds. Administrators only, after a step-up; recorded
  (`hub.detection_rule.changed`). The rules read them from a 30-second snapshot: every instance
  applies a change within that time. Settings are global, not per application.
- **Floods:** a rule opens at most 20 new alerts per application within an hour; past that, its
  new detections fold into one alert of that rule and application, so a flood never buries the
  rest nor floods the channels. Repeats of an open alert are occurrences, never new alerts (the
  unique index `alerts_open_group_key`, under concurrency too).
- **Silences** (`alert_mutes`, `POST /api/alert-mutes`): of one rule or every rule of an
  application, from 5 minutes to a week, with a reason of 10 to 500 characters; administrators
  and the auditors assigned to the application; lifted early from the alert's page
  (`POST /api/alert-mutes/:id/end`), kept as ended. Covered alerts are raised, counted, kept and
  shown as always; email, chat, escalation and the panel's sounds and browser notices stay
  quiet. Each change is recorded (`hub.alert_mute.changed`).

### Escalation

An open alert nobody acknowledged, without a silence in force, is sent again
(`alert-escalation.service.ts`, every minute, one instance at a time) as its severity's policy
says (`escalation_policies`, `PUT /api/escalation-policies/:severity`, administrators after a
step-up, `hub.escalation_policy.changed`): after a first delay, then at an interval, a number of
times at most, by email to the administrators and the application's auditors and to the chat
channels, through the same durable outboxes as its first notification (retried, never twice).
By default critical alerts escalate after 15 minutes, then every 30, 3 times; high after 60,
then every 120, twice; the others do not. Each escalation is in the alert's history, also when
no channel could carry it; an email is dropped if the alert was acknowledged meanwhile. Alerts
already open when the policies arrived count from then: deploying them escalates nothing at once.

### The live stream and the panel's notices

`GET /api/alerts/stream` (Server-Sent Events, `alert-stream.service.ts`) sends every change of
an alert the caller may see, as the list does (ids, counts, titles, never an email or an
address), so the panel updates its counters and lists and announces what is new without
reloading:

- **Authenticated like any request:** the access token in the `Authorization` header (the
  panel reads the stream with `fetch`: an `EventSource` would put it in the URL); the caller's
  access is checked again every minute and the stream ends when it is lost; it ends after 10
  minutes anyway (the browser reconnects, authenticated again). Opening one is recorded
  (`hub.alerts.streamed`) and rate limited.
- **Bounded:** 5 streams per person, 500 per instance; 2 s between reads of the changes (one
  indexed query for all of an instance's listeners); a keep-alive every 25 s; a slow reader
  over 1 MB behind is dropped.
- **The database is the source of truth:** no broker, safe with several instances. Each event
  carries a cursor (`updatedAt|id`); a reconnection sends it back (`Last-Event-ID`) and gets what
  changed since, up to 200 changes, else a `resync` (the panel reloads what it shows).
- **Proxies:** the stream answers `Cache-Control: no-store, no-transform` and
  `X-Accel-Buffering: no`, so nginx (the panel's image) passes each event at once; Caddy (the server
  deployments' proxy, [deploy-vps.md](../deploy-vps.md#how-it-works)) flushes `text/event-stream`
  immediately and does not compress it (checked with Caddy 2.11 and `encode zstd gzip`). Another
  proxy must neither buffer nor compress it, and must allow an idle read of at least 30 s.

In the browser (`apps/audit-panel/src/audit/live`), one tab holds the connection (a Web Lock) and
shares what it hears with the others (a BroadcastChannel); that tab alone plays sounds and shows the
browser's notices, so a person hears each alert once. News is an open alert just opened, one
whose severity rose or one escalated again; replays, updates and closings only refresh the
lists. Each person's preferences (`notification_preferences`, their own only:
`/api/account/notification-preferences`) choose the severities that sound (Web Audio patterns,
played after a gesture of the person, as browsers require), the volume, a critical alert's sound
again while nobody acknowledges it (a few times at most), the browser's notices (the
Notification API, asked for from a click only, while a tab is open: no push service), a quiet
time of at most a week and applications never heard about. A browser notice carries the alert's
severity, application and title only. Silencing sounds never acknowledges, resolves nor hides
an alert.

## Webhooks and response actions

- **Signed:** every webhook to an application carries `Audit-Webhook-Id`, `Audit-Timestamp`,
  `Audit-Body-Digest` and `Audit-Signature` (HMAC-SHA256 with the application's webhook secret,
  both secrets for 7 days after a rotation;
  [contract](design/contract.md#webhooks-audit-hub--application)).
  The application refuses anything older than 5 minutes and deduplicates by id.
- **Outbound safety (SSRF):** the destination is checked when the connection opens, after DNS
  resolution: a URL that resolves to a private, loopback, link-local or reserved address is
  refused (so is one that starts resolving to one: DNS rebinding), unless
  `AUDIT_WEBHOOKS_ALLOW_PRIVATE_NETWORKS=true`; redirects are never followed; https only in
  production; 5 s per attempt; at most 64 KiB of the answer is read and none of it is stored.
  Webhook URLs take no query string, fragment or credentials.
- **Delivery:** at least once, through an outbox in the transaction that calls for it (the mail
  outbox's pattern): 12 attempts over 24 hours, a 401 given up on at once (a secret out of step is
  not transient). Slack and Teams URLs carry their secret in the path: they are never logged.
- **Response actions** (`revoke_sessions`, `require_password_change`, `disable_account`): only
  administrators, only when Audit Hub's setting for the application, its catalog's
  `responseActions` and the application's own `AUDIT_HUB_RESPONSE_ACTIONS` all allow it (each
  starts off), with a reason of 10 to 500 characters, and a second administrator's approval when
  the application requires it (the default; the database refuses the requester as approver).
  Unapproved requests expire after an hour, unanswered ones after a day. Recent authentication
  (step-up) before requesting or approving arrives with MFA (F5).

## IP geolocation data

Optional ([ADR 0011](adr/0011-geolocate-ips-with-an-optional-local-database.md)): lookups are
local, on `.mmdb` files mounted read-only; no IP leaves Audit Hub for them. The recommended data is
DB-IP Lite (City and ASN), CC BY 4.0: wherever a location derived from it is shown, "IP
Geolocation by DB-IP" links to https://db-ip.com. A deployment that uses another database records
its name and license with the deployment. The country and the network are kept with the event;
the subdivision, city and coordinates are personal data and go to `event_personal` (90 days).

## Web Vitals

`POST /api/telemetry/web-vitals` is public: the panel sends the Web Vitals of its page loads there
with `navigator.sendBeacon`, signed in or not ([operations.md](operations.md#web-vitals)). What
protects it:

- **The rules of every route:** the Fetch Metadata guard refuses what another site made a browser
  send, only JSON bodies are accepted (a beacon of a JSON `Blob` is), bodies are capped at 100 kB,
  and the global rate limit applies, with a limit of the route's own on top: 60 a minute.
- **A strict schema, bounded values:** known metric names, values within what a page load can
  measure (two minutes, a layout shift of 50), at most 10 per batch, no field but those of the
  contract; anything else is a 400 and nothing is recorded.
- **Bounded labels, no personal data:** the page is a route pattern from a closed list (the panel's
  routes), never a URL, a path value or a query string, so ids, emails and tokens in a URL never
  leave the browser; the rating is computed by the API. The metrics identify no visitor: no user
  id, no session, no user agent in them. The browser attaches its cookies to a same-origin beacon,
  but the route reads none. Like every request, a beacon is in the access log with the client's IP
  (and, with tracing on, in a server span with the IP and the user agent): it serves the rate limit
  and the logs, never the metrics.
- **Nothing stored but metrics:** the values become histogram samples, aggregated per label set. A
  client can at worst skew the distribution of the pages it reports, within the rate limit.
