# Definition of Ready

A story can start when all of these hold. The feature issue template
(`.github/ISSUE_TEMPLATE/feature_request.yml`) asks for each one.

- [ ] **Value:** who it is for and why it matters are written down (the user story).
- [ ] **Acceptance criteria:** observable and testable (Given / When / Then), including errors and
      empty states.
- [ ] **Scope:** which apps it touches, and what is out of scope.
- [ ] **Screens and states:** designs, and what the user sees while loading, when empty, on error
      and offline.
      <!-- prometeo:begin api,audit -->
- [ ] **Access:** which roles may do it, and on which records (ownership rules,
      [authorization.md](authorization.md)).
- [ ] **Contract and data:** API and data model changes are sketched (new routes, fields, tables,
      migrations), and every change is additive for the clients already deployed or installed.
      <!-- prometeo:end api,audit -->
      <!-- prometeo:begin site -->
- [ ] **Content:** the texts in both languages and, for a project, its cover (landscape, about
      2000 px wide) and its facts.
      <!-- prometeo:end site -->
- [ ] **Release impact:** what each app needs to ship it: a deployment of the API, a migration, a
      new variable, a feature flag; for the mobile app, whether it needs native code, a new
      permission or a native module (a store build, not an OTA update).
- [ ] **Non-functional needs:** performance, offline behavior, personal data involved,
      accessibility, compliance, if any.
- [ ] **Dependencies:** designs, external services, credentials and other stories are available
      or scheduled.
- [ ] **Size:** small enough to finish, review and merge in a few days; otherwise split.

A story that is not ready goes back for refinement instead of starting with open questions.

Done is defined in [definition-of-done.md](definition-of-done.md).
