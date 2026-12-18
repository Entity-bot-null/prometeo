# Step by step: from nothing to production

Versión en español: [step-by-step.es.md](step-by-step.es.md). Both versions have the same steps; a
change to one goes to the other in the same pull request.

This is the **instructivo**: what to do, in order, from the decisions and accounts you need before
starting to this project running in production, and then the daily loop. Every step says what to
do, the exact command, what you should see when it worked and what to do when it did not. The
[manual](manual.md) explains how things work; this page tells you what to do next. It follows this
project's profile (`pnpm prometeo status` prints it). At the end:

  <!-- prometeo:begin api,audit -->

- every change reaches production the same way: a pull request, CI, review, a release, staging,
  then production;
  <!-- prometeo:end api,audit -->
  <!-- prometeo:begin site -->
- every change reaches the published site the same way: a pull request, CI, review, a release,
  then a deployment someone starts;
- the portfolio is published on GitHub Pages, or served by its own image on your server;
  <!-- prometeo:end site -->
  <!-- prometeo:begin api -->
- the product's API and public site run on their own server, one for staging and one for
  production;
  <!-- prometeo:end api -->
  <!-- prometeo:begin mobile -->
- the mobile app is in Google Play and the App Store, updated over the air;
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- Audit Hub runs on its own server, one for staging and one for production, with an application
  connected;
  <!-- prometeo:end audit -->
- someone watches it all and gets the alerts.

How to use it:

- Follow the phases in order and do every **Check**: each one proves the steps before it worked,
  so a problem shows up where it starts.
- Commands run in a terminal at the project's root. On Windows use **Git Bash**.
- `<angle brackets>` are values you replace; write yours in the [worksheet](#the-worksheet).
  `OWNER/REPO` is your GitHub repository.
- **REQUIERE CONFIGURACIÓN** marks what only your project can decide;
  `git grep -n "REQUIERE CONFIGURACIÓN"` lists what is still open.
  <!-- prometeo:begin mobile -->
- Some accounts take days to be approved (Apple, Google): request them first, then work on the
  other phases while you wait.
  <!-- prometeo:end mobile -->

## The timeline

- [Decisions and accounts](#decisions-and-accounts): the worksheet filled in, the accounts
  requested. 1–2 h, plus the accounts' approval.
- [Your computer](#your-computer): every tool installed and checked. 30 min to 2 h.
- [Create the project](#create-the-project): your repository, shaped to its profile, with your
  names. 20 min.
- [Run it locally](#run-it-locally): every app running on your machine. 30–60 min.
- [Prove every gate passes](#prove-every-gate-passes): the same checks as CI, green locally.
  30–60 min.
- [Put it on GitHub](#put-it-on-github): the repository protected, CI green on a pull request. 1 h.
- [Make each app yours](#make-each-app-yours): your features, brand and texts. Days to weeks.
  <!-- prometeo:begin api,audit -->
- [The servers](#the-servers): staging and production servers ready. 2–3 h per server and
  environment.
- [First deployment](#first-deployment): staging live, the first administrator, a rollback
  rehearsed. 1–2 h.
- [First release](#first-release): a version tagged and running in production. 1 h.
  <!-- prometeo:end api,audit -->
  <!-- prometeo:begin site -->
- [First release](#first-release): a version tagged. 15 min.
- [Publish the site](#publish-the-site): the portfolio live at its address, watched. 30–60 min.
  <!-- prometeo:end site -->
  <!-- prometeo:begin mobile -->
- [The mobile app: EAS and services](#the-mobile-app-eas-and-services): the EAS project, its
  configuration and signing credentials. 1–2 h.
- [First builds on real devices](#first-builds-on-real-devices): development and preview builds on
  phones. 1–2 h.
- [The store records](#the-store-records): the app in Play Console and App Store Connect. Half a
  day.
- [The first store release](#the-first-store-release): version 1 in internal testing, then
  public. 1–2 days, plus review.
- [Over-the-air updates](#over-the-air-updates): a JavaScript fix shipped without the stores; a
  rollback rehearsed. 1 h.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- [Connect an application to Audit Hub](#connect-an-application-to-audit-hub): a project sending
  events, its heartbeat seen. 1–2 h.
  <!-- prometeo:end audit -->
  <!-- prometeo:begin api,audit -->
- [Monitoring and alerts](#monitoring-and-alerts): errors reported, uptime watched, someone gets
  the alerts. 1–2 h.
- [Before real users](#before-real-users): the final checklist signed off. Half a day.
  <!-- prometeo:end api,audit -->
- [The daily loop](#the-daily-loop) and [the maintenance calendar](#the-maintenance-calendar):
  how every change reaches production, and what recurs.

---

## Decisions and accounts <a id="phase-0-information-decisions-and-accounts"></a>

Nothing to install yet. Most delays come from an account or a decision nobody had when it was
needed: gather this first.

### Decide

- [ ] **The names**: the project's (shown to people) and the repository's (lowercase, dashes:
      `acme-portal`).
- [ ] **The profile** ([monorepo.md](monorepo.md#profiles)): which apps the project keeps. A
      product is `web`, `app` or `platform` (the web app, the mobile app or both, always with the
      API and the landing); `web-audit`, `app-audit` and `platform-audit` add its own Audit Hub,
      whose connectors audit the product's apps; `audit` is an Audit Hub alone, for applications
      elsewhere; `site` is a portfolio site alone, unrelated to both.
      <!-- prometeo:begin api,audit -->
- [ ] **Domains**, one per server and environment, with access to their DNS settings. This guide
      writes the examples of [The servers](#the-servers); use yours.
- [ ] **Where it runs.** The ready-made target is one Linux server per environment with Docker,
      running PostgreSQL with its nightly backup (or a managed PostgreSQL) and Redis
      ([deploy-vps.md](deploy-vps.md#1-what-you-need)). For a container platform the phases up to
      the servers are the same, and the servers are replaced by yours
      ([ci-cd.md](ci-cd.md#deployment)).
      <!-- prometeo:end api,audit -->
      <!-- prometeo:begin site -->
- [ ] **Where the site is published**: GitHub Pages, ready-made, or a server of your own running
      the site's image ([site.md](site.md#publish-it)); and its **address**, the one Pages gives the
      repository or a domain of yours, with access to its DNS settings.
- [ ] **What the site says**: the person or studio, the selected projects with their pictures,
      the texts in English and Spanish, the contact address ([site.md](site.md#make-it-yours)).
      <!-- prometeo:end site -->
- [ ] **Who** approves production deployments (someone besides the author), who reviews code
      (CODEOWNERS), who receives security reports and alerts.
      <!-- prometeo:begin api,audit -->
- [ ] **An email provider** (SMTP), with SPF, DKIM and DMARC on the sending domain: invitations,
      password recovery and notices need it.
      <!-- prometeo:end api,audit -->
      <!-- prometeo:begin api -->
- [ ] **How people get an account** in the product: open sign-up (`SIGN_UP_ENABLED`) or only
      invitations by an administrator; the roles beyond `member` and `admin`; the language and
      design.
      <!-- prometeo:end api -->
      <!-- prometeo:begin mobile -->
- [ ] **The app's identifier**: reverse DNS of a domain you own, lowercase (`com.acme.portal`). It
      is the Android package and the iOS bundle id and **cannot change after the first store
      release**. Its **URL scheme** (`acmeportal`, for `acmeportal://settings`).
- [ ] **What data the app collects** (for the stores' privacy forms), whether it uses analytics
      and push notifications; the **support contact**, the **privacy policy URL** and the **age
      rating** answers.
      <!-- prometeo:end mobile -->
      <!-- prometeo:begin audit -->
- [ ] **Audit Hub's people**: at least two administrators (nobody resets their own second factor,
      and a response action needs a second administrator's approval), the auditors and viewers
      and the applications each one sees. Each sets up an authenticator app (TOTP).
- [ ] **The applications to connect**, one per backend and environment
      ([audit/connection-guide.md](audit/connection-guide.md#which-applications-to-register)), and
      the first one: a test application or a staging environment.
- [ ] **Retention**, alert channels (Slack or Teams), IP geolocation, where the integrity
      checkpoint digests are kept outside Audit Hub, and the legal role
      ([audit/privacy/README.md](audit/privacy/README.md)).
      <!-- prometeo:end audit -->

### Request the accounts

Start today: some take days.

- **GitHub**, an organization rather than a personal account. A **private** repository needs
  **Team** (organization) or **Pro** (personal): environments with required reviewers, rulesets
  and branch protection depend on it.
  <!-- prometeo:begin api,audit -->
- **A cloud or VPS provider**: one server per API and environment (2 vCPU, 4 GB RAM, Ubuntu
  24.04, a public IPv4); a managed PostgreSQL (16 or newer, with automated backups and
  point-in-time recovery) if you chose one; storage for a copy of the backups away from the
  server.
- **The domain's DNS**: `A` records to the servers.
- **An email provider** (Amazon SES, Postmark, Resend, Brevo…).
- **Sentry** (optional, free tier to start): error reports.
  <!-- prometeo:end api,audit -->
  <!-- prometeo:begin site -->
- **The domain's DNS** (optional): for a domain of your own, the records GitHub Pages documents,
  or an `A` record to your server.
  <!-- prometeo:end site -->
- **An uptime monitor** (optional, recommended): an alert when a site is down.
- **A password manager**: a shared vault for the secrets of this guide.
  <!-- prometeo:begin mobile -->
- **Apple Developer Program**, about USD 99 a year: an individual takes about a day, an
  **organization days to weeks** and needs a **D-U-N-S number**.
- **Google Play Console**, about USD 25 once: identity verification takes days. Personal accounts
  created after November 2023 must run a **closed test with at least 12 testers for 14 days**
  before publishing (check the current rule in Play Console).
- **Expo** (expo.dev): free tier to start; an **organization** if a team shares the project.
- **Firebase** (free): a project for Android push credentials. A **Mac** (optional): the iOS
  simulator and local iOS builds; EAS builds for iOS without one.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- **Slack or Microsoft Teams** (optional): an incoming webhook or a Teams workflow for Audit Hub's
  alerts. **An authenticator app** for each person who signs in to Audit Hub.
  <!-- prometeo:end audit -->

### The worksheet

Copy it into your notes and fill it in as you go; secrets go only in the password manager.

- GitHub `OWNER/REPO`, the profile, the people who approve and review.
  <!-- prometeo:begin api,audit -->
- Per server and environment: the domain, the server's IP, the database host if managed, the
  deploy SSH key (password manager).
- The email provider's `MAIL_SMTP_URL` and `MAIL_FROM` (password manager).
- Sentry DSNs, one per app (password manager for the auth tokens).
  <!-- prometeo:end api,audit -->
- `RELEASE_PLEASE_TOKEN` (optional, password manager) and its expiration date.
  <!-- prometeo:begin api,audit -->
- The first administrator's email.
  <!-- prometeo:end api,audit -->
  <!-- prometeo:begin site -->
- The site's address (the one Pages gives the repository, or your domain) and, on a server of
  your own, its `SITE_ORIGIN`; the contact address the site shows.
  <!-- prometeo:end site -->
  <!-- prometeo:begin mobile -->
- The app's name (store and home screen), identifier, URL scheme; the Expo account or
  organization; the Apple Team ID; the EAS project id; `EXPO_TOKEN` (password manager).
- The Google service account key (JSON) and the App Store Connect API key (Key ID, Issuer ID,
  `.p8`), all in the password manager; the App Store Connect app id; the reviewers' test account;
  the privacy policy and support URLs.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- Audit Hub's administrators, auditors and viewers with their applications; the applications to
  connect (name, slug, environment); each one's `AUDIT_HUB_*` variables (password manager, shown
  once); the Slack or Teams webhook; where the checkpoint digests go.
  <!-- prometeo:end audit -->

**Check:** the decisions above have an answer, and every account exists or is at least requested.

---

## Your computer <a id="phase-1-your-computer"></a>

### The basic tools

| Tool                | Install                                                                                         | Check                    | Expected                                      |
| ------------------- | ----------------------------------------------------------------------------------------------- | ------------------------ | --------------------------------------------- |
| Git                 | Windows: Git for Windows (Git Bash and `openssl` included); macOS: `xcode-select --install`     | `git --version`          | any current                                   |
| Node.js 24          | nvm (`nvm install 24`), fnm or the official installer (24 LTS)                                  | `node --version`         | `v24.15.0` or later                           |
| pnpm                | `corepack enable` (Node.js 25 and later ship without Corepack: `npm install -g corepack` first) | `pnpm --version`         | `12.5.1` (inside the project)                 |
| Docker              | Docker Desktop (Windows, macOS) or Docker Engine with the Compose plugin (Linux)                | `docker compose version` | `Docker Compose version v2…`                  |
| GitHub CLI          | cli.github.com                                                                                  | `gh --version`           | any current                                   |
| VS Code (suggested) | code.visualstudio.com                                                                           |                          | it offers the recommended extensions on start |

**Check:** each command prints the expected value, and Docker Desktop says it is running.

**If it fails:** `node` prints an older version: `nvm use 24` (or `fnm use 24`) and a new terminal.
`pnpm` is not found: `corepack enable` again, as administrator (Windows) or with `sudo`; without
Corepack, `npm install -g pnpm@12.5.1`.

### Sign in to GitHub and configure Git

```
gh auth login
git config --global user.name "<Your Name>"
git config --global user.email "<you@acme.com>"
git config --global init.defaultBranch main
```

**Check:** `gh auth status` says `Logged in to github.com`; `git config --global --list` shows the
three values.
<!-- prometeo:begin mobile -->

### Android Studio, the SDK and an emulator

1. Install **Android Studio** (developer.android.com/studio). On first start, accept the standard
   setup: it installs the Android SDK, platform tools and an emulator.
1. **SDK Manager** (More Actions → SDK Manager): in **SDK Platforms**, the latest Android version;
   in **SDK Tools**, _Android SDK Build-Tools_, _Android SDK Platform-Tools_, _Android Emulator_,
   _NDK (Side by side)_, _CMake_.
1. **Device Manager** (More Actions → Virtual Device Manager): **Create device** → a Pixel phone →
   a recent system image with Google APIs → Finish. Start it once with ▶.
1. **JDK 17** (React Native's supported version; Android Studio's own JDK is newer): install
   Temurin 17 (adoptium.net).
1. Environment variables (Windows: System → Advanced → Environment Variables; macOS/Linux:
   `~/.zshrc` or `~/.bashrc`): `ANDROID_HOME` (Windows `C:\Users\<you>\AppData\Local\Android\Sdk`,
   macOS `~/Library/Android/sdk`, Linux `~/Android/Sdk`), `JAVA_HOME` (the JDK 17 folder), and
   `$ANDROID_HOME/platform-tools` and `$ANDROID_HOME/emulator` in `PATH`.
1. **Windows only**, for native Android builds on your machine: projects in a short folder
   (`C:\dev`); long paths enabled (an administrator PowerShell:
   `New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name LongPathsEnabled -Value 1 -PropertyType DWORD -Force`);
   the user environment variable `pnpm_config_node_linker` = `hoisted`
   ([testing.md](testing.md#end-to-end) says why). WSL 2 or EAS builds avoid all three.

**Check** (a new terminal): `adb --version` prints a version; `emulator -list-avds` lists your
virtual device; `java -version` prints `17`.

### Xcode (macOS only)

1. Install **Xcode** from the App Store, open it once, accept the license, install the iOS
   simulator it offers.
1. `xcode-select --install`, then `sudo xcode-select -s /Applications/Xcode.app`.
1. CocoaPods: `brew install cocoapods`.

**Check:** `xcrun simctl list devices available` lists iPhones; `pod --version` prints a version.

### Maestro and EAS CLI

- Maestro, for the end-to-end flows. macOS/Linux: `curl -Ls "https://get.maestro.mobile.dev" | bash`.
  Windows: `maestro.zip` from the Maestro releases on GitHub, unzipped to `C:\dev\maestro`, with
  `C:\dev\maestro\bin` in `PATH` (it uses the JDK 17 above).
- EAS CLI: `npm install -g eas-cli`. It runs in `apps/mobile`, where `eas.json` is.

**Check:** `maestro --version` prints a version; `eas --version` prints `eas-cli/…`.
<!-- prometeo:end mobile -->

---

## Create the project <a id="phase-2-create-the-project"></a>

### Your repository from the template

On GitHub: the Prometeo repository → **Use this template → Create a new repository**, owner
`OWNER`, name `REPO`, private or public. Then (Windows: inside `C:\dev`):

```
gh repo clone OWNER/REPO
cd REPO
corepack enable        # Node.js 25 or later: npm install -g corepack first
pnpm install
```

**Check:** `ls apps` shows `api`, `audit-api`, `audit-panel`, `landing`, `mobile`, `site` and `web`;
`pnpm install` ends with `Done in …`.

### Shape it to its profile

```
pnpm prometeo init
```

A menu asks what the project will have: **Mobile app**, **Web app**, **Landing page**, **Audit
Hub**, **Portfolio**. Arrow keys to move, space to select, Enter to confirm. Each choice brings what
it needs (the mobile app brings the API and the landing's pages the stores require; the web app, the
API), and the line under the choices shows the targets kept and the profile. Then it asks the
project's name (type `<repo>`), prints a summary of what goes with the same command without the
menu, and asks before it changes anything; then it runs `pnpm install` to update the lockfile and
formats the files it changed.
Without the menu: `pnpm prometeo init --profile <profile> --name <repo>`, with `--dry-run` first to
list every path.

**Check:** it ends with ``The project is consistent. Next: `pnpm verify`, then commit the result.``;
`pnpm prometeo status` prints your profile and `Check:    consistent`; `ls apps` lists only the
profile's apps. Commit: `git add -A && git commit -m "chore: shape the project to the <profile> profile"`.

**If it fails:** `the working tree has uncommitted changes`: commit or stash them first. A list of
`refers to apps/<app>, which was dropped`: those files still name a dropped app; mark the lines for
their target or remove them ([monorepo.md](monorepo.md#rules-every-change-follows)), then
`pnpm prometeo check`.

### Your project's identity

Change what carries the template's name or a placeholder:

- `README.md`: the title and the first paragraph. The root `package.json`: `description`.
- `SECURITY.md`: the security contact and the response times.
- `.github/CODEOWNERS`: real users or teams, uncommented.
- `LICENSE`: your project's license instead of Prometeo's MIT.
  <!-- prometeo:begin api -->
- `apps/api/src/openapi/openapi.ts`: the API's title; then `pnpm contract`.
  <!-- prometeo:end api -->
  <!-- prometeo:begin web -->
- `apps/web/index.html`: the `<title>`, the meta description and `lang`.
  <!-- prometeo:end web -->
  <!-- prometeo:begin landing -->
- `apps/landing/src/lib/site.ts`: `SITE_NAME`, `PRIVACY_EMAIL` and `CONTACT_EMAIL` (someone must
  read them).
- `apps/landing/src/i18n/en.ts` and `es.ts`: the sample product's texts (the first screen and,
  with the presentation, what it does, how it works and the closing call), both languages in the
  same change.
  <!-- prometeo:end landing -->
  <!-- prometeo:begin mobile -->
- `apps/mobile/.maestro/flows/*.yaml` and `apps/mobile/.maestro/stack/**/*.yaml`:
  `APP_ID: <identifier>.e2e` and `SCHEME: <scheme>-e2e`.
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- Audit Hub keeps its own names (packages, titles, the version); only the contacts above change.
  <!-- prometeo:end audit -->
  <!-- prometeo:begin site -->
- The site's own name, texts and projects come later, in
  [Your portfolio site](#your-portfolio-site).
  <!-- prometeo:end site -->
  <!-- prometeo:begin mobile -->

The app's identity, in the `APP` block of `apps/mobile/app.config.ts`:

| Field                   | Set to                                                         |
| ----------------------- | -------------------------------------------------------------- |
| `name`                  | the home-screen name (the same as `SITE_NAME`)                 |
| `slug`                  | a short lowercase id (`acme-portal`)                           |
| `identifier`            | your identifier (`com.acme.portal`)                            |
| `scheme`                | your URL scheme (`acmeportal`)                                 |
| `easProjectId`, `owner` | leave for [The EAS project](#the-eas-project)                  |
| `linkDomain`            | leave empty until the servers exist                            |
| `colors`                | leave until [Your mobile app's brand](#your-mobile-apps-brand) |

`git grep -n "com.example.templateapp"` then lists only documentation and test fixtures.
<!-- prometeo:end mobile -->

**Check:** `git grep -n "REQUIERE CONFIGURACIÓN"` lists what later phases settle; `git status`
shows your edits. Commit them.

---

## Run it locally <a id="phase-3-run-it-on-an-emulator"></a>

<!-- prometeo:begin api,audit -->

### Local configuration

```
cp .env.example .env
```

The root `.env` holds the ports Docker Compose publishes; the defaults are fine. Then each app's
file.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin site -->

The portfolio site needs no configuration to run: no `.env`, no services.

<!-- prometeo:end site -->
<!-- prometeo:begin api -->

The product API, with its signing secret:

```
cp apps/api/.env.example apps/api/.env
openssl rand -hex 32          # paste it after JWT_ACCESS_SECRET= in apps/api/.env
```

**Check:** `grep -cE '^JWT_ACCESS_SECRET=[0-9a-f]{64}$' apps/api/.env` prints `1`.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub's API, with its token signing secret:

```
cp apps/audit-api/.env.example apps/audit-api/.env
openssl rand -hex 32          # paste it after JWT_ACCESS_SECRET= in apps/audit-api/.env
```

**Check:** `grep -cE '^JWT_ACCESS_SECRET=[0-9a-f]{64}$' apps/audit-api/.env` prints `1`.
<!-- prometeo:end audit -->
<!-- prometeo:begin mobile -->

The mobile app, pointed at the local API (`http://localhost:3070`):

```
cp apps/mobile/.env.example apps/mobile/.env
```

**Check:** `grep EXPO_PUBLIC_API_URL apps/mobile/.env` prints `EXPO_PUBLIC_API_URL=http://localhost:3070`.
<!-- prometeo:end mobile -->
<!-- prometeo:begin api,audit -->

**Check:** `git status` lists no `.env` file: they are ignored, never committed.

<!-- prometeo:end api,audit -->

<!-- prometeo:begin api,audit -->

### Start the services and create the databases

Docker running:

```
pnpm services:up              # PostgreSQL, Mailpit and Redis, as the APIs need them
```

**Check:** it ends with each container `Healthy`.

**If it fails:** `port is already allocated` (another project holds the port, or Windows reserved
it): another port in the root `.env` (`DB_PORT=5471`, for example) and the same port in each API's
`DATABASE_URL`.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

The product API's database:

```
pnpm db:migrate --app api
pnpm db:seed --app api
```

**Check:** the migrations are applied, and the seed prints:

```
Seeded:
  admin   admin@example.com
  member  member@example.com
Their passwords: docs/manual.md#51-first-time.
```

The passwords are `admin-password` and `member-password`: public, for this machine only.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub's database:

```
pnpm db:migrate --app audit-api
pnpm db:seed --app audit-api
```

**Check:** the seed prints the development accounts, one per role, and their second factor:

```
Seeded:
  admin   admin@example.com / admin-password
  auditor auditor@example.com / auditor-password
  viewer  viewer@example.com / viewer-password
  member  member@example.com / member-password
Second factor of every account (authenticator app, "enter a key"): JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP
```

Add that key to an authenticator app on your phone ("enter a key", time-based); without a phone,
`pnpm dev:totp` in another terminal prints the current code.
<!-- prometeo:end audit -->

### Start the dev servers

```
pnpm dev
```

Leave it running (terminal 1). It prints a box with the addresses under the logs.
<!-- prometeo:begin api -->

**Check, the product API:** the box lists `API http://127.0.0.1:3070/api`;
`http://127.0.0.1:3070/api/health/ready` answers `"status":"ok"`; `http://127.0.0.1:3070/api/docs`
shows the API's documentation; Mailpit opens at `http://localhost:8070`.
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

**Check, the web app**, at `http://localhost:5170/app/`:

| Do                                                    | You should see                                                  |
| ----------------------------------------------------- | --------------------------------------------------------------- |
| open it                                               | the sign-in page                                                |
| sign in with `member@example.com` / `member-password` | **Welcome, Member**, and the links **Account** and **Sign out** |
| sign out, sign in with `admin@example.com`            | **Users** and **Invitations** too                               |
| **Forgot your password?** with the member's address   | the reset message arrives in Mailpit                            |

The link in that message points at `APP_ORIGIN`; open its path and fragment on
`http://localhost:5170` to use it.
<!-- prometeo:end web -->
<!-- prometeo:begin landing -->

**Check, the landing:** `http://localhost:4370` opens the home page, and `http://localhost:4370/es/`
the Spanish one.
<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

**Check, Audit Hub**, at `http://localhost:5171`:

| Do                                                               | You should see                                                   |
| ---------------------------------------------------------------- | ---------------------------------------------------------------- |
| sign in as `admin@example.com` / `admin-password`, then the code | the Overview of the admin pages                                  |
| sign out, sign in as `member@example.com`, then a new code       | "Your account does not have administrative access to this panel" |
| `http://127.0.0.1:3071/api/health/ready`                         | a JSON answer with `"status":"ok"`                               |

The pages stay empty until an application sends events. To see them full, run `pnpm dev:demo` once
in another terminal while `pnpm dev` runs: three demo applications, three weeks of their activity,
and alerts within five minutes.
<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

**Check, the portfolio site:** `http://localhost:4371` opens the home page with the sample person
and projects, and `http://localhost:4371/es/` the Spanish one.

**If it fails:** the port is taken: stop what uses it. More in
[troubleshooting.md](troubleshooting.md).

<!-- prometeo:end site -->
<!-- prometeo:begin api,audit -->

**If it fails:** the API stops at boot naming a variable: set it in that API's `.env`
([environment.md](environment.md)); the box warns about a port that does not match the root `.env`:
make them the same. More in [troubleshooting.md](troubleshooting.md).

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

### Build and run the mobile app

Terminal 2. Start the emulator from Android Studio's Device Manager (or `emulator -avd <name>`),
then:

```
adb reverse tcp:3070 tcp:3070
pnpm android
```

The first build takes 10–20 minutes (it compiles the native code); later ones are much faster.

**Check**, on the emulator:

| Do                                                    | You should see                                 |
| ----------------------------------------------------- | ---------------------------------------------- |
| the app opens                                         | the **Welcome** screen                         |
| tap **Get started**                                   | the **Sign in** screen                         |
| sign in with `member@example.com` / `member-password` | the home screen: **Hello, Member**             |
| **Settings** tab                                      | your profile, theme options, version and build |
| switch the theme to Dark                              | the whole app turns dark                       |
| **Sign out** and confirm                              | the Sign in screen                             |

**iOS (on a Mac):** `pnpm ios` instead of `pnpm android` (the simulator reaches the API directly;
no `adb reverse`).

**If it fails:** "You seem to be offline" when signing in: `pnpm dev` running, and
`adb reverse tcp:3070 tcp:3070` again (after every emulator restart). `SDK location not found`:
`ANDROID_HOME` not set, open a new terminal. "A restricted method in java.lang.System has been
called": `JAVA_HOME` must be JDK 17. Windows, `CMAKE_OBJECT_PATH_MAX` or "build.ninja still
dirty": the Windows step of Android Studio's setup, then
`rm -rf node_modules apps/mobile/node_modules apps/mobile/android` and `pnpm install`.

From now on: `pnpm dev` (terminal 1) and `pnpm start` (terminal 2), then open the installed app.
After a native change, `pnpm prebuild`, then `pnpm android`: it generates `apps/mobile/android/`
only when it is missing.
<!-- prometeo:end mobile -->

Stop with `Ctrl+C`; tomorrow, `pnpm dev` is enough.

---

## Prove every gate passes <a id="phase-4-prove-every-gate-passes"></a>

Run them once now: if your machine passes what CI runs, a red CI later means a real problem in a
change, not a setup problem.

### The main gate

```
pnpm verify
```

It runs formatting, lint, types, the tests with coverage, the build, the budgets and the security
checks (vulnerabilities, licenses, secrets). A few minutes.

**Check:** it ends without errors; each package's coverage summary appears and the budget lines
say `ok`.
<!-- prometeo:begin mobile -->

expo-doctor ends with `checks passed`.
<!-- prometeo:end mobile -->

<!-- prometeo:begin api,audit -->

### The integration suites

With the services up:

```
pnpm test:integration
```

**Check:** every file passes; each API runs on its test database (`<db>_test`), never your
development data.

<!-- prometeo:end api,audit -->

### The browser suites

```
pnpm exec playwright install chromium   # once per machine
pnpm test:e2e
```

It runs every browser suite of the project on the built apps (`pnpm verify` built them), starting
the servers each one needs; `E2E_SUITES=<suite>` runs one. Stop `pnpm dev` first: the suites use
ports of their own, and the suites with an API need the services up.

**Check:** `passed`, no `failed`.
<!-- prometeo:begin mobile -->

The `app-links` suite builds the public web image the first time: a few minutes.
<!-- prometeo:end mobile -->

### The Docker-based checks

```
pnpm sast
pnpm lint:workflows
```

**Check:** Semgrep ends with `0 findings`; the workflow check prints `No findings to report`. The
first runs pull their images.
<!-- prometeo:begin api,audit -->

The servers' configuration:

```
pnpm observability:check
pnpm iac:check
```

**Check:** the observability check prints a line starting with `ok`, then promtool's `SUCCESS` for
each step; the infrastructure check ends without errors.

<!-- prometeo:end api,audit -->

<!-- prometeo:begin api,audit -->

### The production-like stacks

The production images, built and run on your machine, with secrets of their own in the root
`.env`.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

The product: paste a new `openssl rand -hex 32` after `JWT_ACCESS_SECRET=` in the root `.env`,
then:

```
docker compose --profile stack up --build
pnpm smoke --url http://localhost:8090       # in a second terminal
```

**Check:** the smoke test ends with `Smoke test passed (public URL only).`, and
`http://localhost:8090` shows the product as production serves it.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub: three new `openssl rand -hex 32`, after `AUDIT_JWT_ACCESS_SECRET=`,
`AUDIT_SECRETS_KEY=` and `AUDIT_INTEGRITY_KEY=` in the root `.env`, then:

```
docker compose --profile audit-stack up --build
pnpm smoke --platform audit --url http://localhost:8091    # in a second terminal
```

**Check:** the smoke test ends with `Smoke test passed (public URL only).`, and
`http://localhost:8091` shows the sign-in page; the development accounts sign in there too.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

Stop with `Ctrl+C`, then `docker compose --profile <profile> down`.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

### The end-to-end flows on an emulator

Optional now, recommended. With the emulator running and `pnpm dev` in terminal 1. The `e2e`
build talks to the e2e proxy on `localhost:4010`, which `pnpm test:e2e:mobile` starts in front of
the API and stops at the end; it passes every request through and fails on demand only what the
flows need (a 429, a 500, a dropped connection, a session ended):

```
APP_VARIANT=e2e EXPO_PUBLIC_APP_ENV=development EXPO_PUBLIC_API_URL=http://localhost:4010 pnpm --filter mobile exec expo prebuild --platform android --clean --no-install
cd apps/mobile/android
APP_VARIANT=e2e EXPO_PUBLIC_APP_ENV=development EXPO_PUBLIC_API_URL=http://localhost:4010 ./gradlew assembleRelease -PreactNativeArchitectures=x86_64
cd ../../..
adb reverse tcp:4010 tcp:4010
adb shell settings put secure stylus_handwriting_enabled 0
adb shell settings put global hide_error_dialogs 1
adb shell 'am force-stop "$(cmd package resolve-activity --brief -c android.intent.category.HOME -a android.intent.action.MAIN | tail -n 1 | cut -d/ -f1)"'
adb install -r apps/mobile/android/app/build/outputs/apk/release/app-release.apk
pnpm db:seed --app api        # the development accounts reset
pnpm test:e2e:mobile
```

**Check:** `7/7 Flows Passed`. CI runs the same on every pull request. The proxy's log is in
`apps/mobile/.maestro/results/e2e-proxy.log`.

Then the flows that need email, read from Mailpit, on the same build and setup:
`pnpm test:e2e:mobile:stack`.

**Check:** `1/1 Flow Passed`: the account journeys (sign-up, change of email, password recovery,
account deletion). `apps/mobile/android/` now holds the `e2e` variant: run `pnpm prebuild` before
going back to `pnpm android`.
<!-- prometeo:end mobile -->

<!-- prometeo:begin api,audit -->

---

<!-- prometeo:end api,audit -->

## Put it on GitHub <a id="phase-5-put-it-on-github"></a>

### First push

```
git push --no-verify -u origin main
```

`--no-verify` only this once, before the rules exist: from now on the hook refuses pushes to
`main`.

**Check:** GitHub → **Actions** shows **CI** running on `main` and ending green.

### Repository settings

GitHub → **Settings**:

1. **General → Pull Requests**: only **squash merging**, default message **Pull request title**,
   **Automatically delete head branches**.
1. **Actions → General → Workflow permissions**: **Read repository contents and packages
   permissions**, and tick **Allow GitHub Actions to create and approve pull requests** (the
   **Release** workflow opens the release pull request with the workflow's token).
1. **Environments → New environment**, each with deployment branches **Selected branches** →
   `main`, the production ones with **Required reviewers** (tick **Prevent self-review**).
   <!-- prometeo:begin api -->
   The product's server: `staging` and `production`.
   <!-- prometeo:end api -->
   <!-- prometeo:begin mobile -->
   The mobile app's EAS workflows: `preview` and `production` (the same `production`).
   <!-- prometeo:end mobile -->
   <!-- prometeo:begin audit -->
   Audit Hub's server: `audit-staging` and `audit-production`.
   <!-- prometeo:end audit -->
   <!-- prometeo:begin site -->
   The site: `github-pages`, which GitHub creates in [Publish the site](#publish-the-site).
   <!-- prometeo:end site -->
1. **Code security**: Dependabot alerts and security updates, secret scanning with push
   protection (if your plan has it), private vulnerability reporting.
1. **Rules → Rulesets** (a public repository or GitHub Team):

   ```
   gh api repos/OWNER/REPO/rulesets --method POST --input .github/rulesets/main.json
   gh api repos/OWNER/REPO/rulesets --method POST --input .github/rulesets/tags.json
   ```

   With GitHub Pro instead: a branch protection rule on `main` (a pull request, one approval, the
   checks **CI passed** and **Conventions**). On the Free plan with a private repository neither
   exists, nor the environments' reviewers: `main-guard.yml` then reports a push to `main` that is
   not a merged pull request, and `dependabot-auto-merge.yml` checks the approval and CI itself,
   but nothing replaces the reviewers ([ci-cd.md](ci-cd.md#required-check)).

   The ruleset asks for one approval from someone other than the last person who pushed. Working
   alone, set `required_approving_review_count` to `0` and `require_code_owner_review` and
   `require_last_push_approval` to `false` in `main.json` before importing it; pull requests,
   **CI passed**, **Conventions**, linear history and squash merges stay required.

1. **CodeQL and dependency review** (a public repository, or GitHub Advanced Security):
   `gh variable set ENABLE_CODEQL --body true` and
   `gh variable set ENABLE_DEPENDENCY_REVIEW --body true`. A private repository without Advanced
   Security leaves them unset; Semgrep runs in CI either way.
   <!-- prometeo:begin api,audit -->
1. **Images**: `gh variable set IMAGE_PREFIX --body ghcr.io/<owner>/<repo>` (lowercase).

**Check:** Settings → Environments lists every environment above, limited to `main`; the rule for
`main` exists; `gh variable list` shows `IMAGE_PREFIX`.
<!-- prometeo:end api,audit -->
<!-- prometeo:begin site -->

**Check:** the rule for `main` exists.
<!-- prometeo:end site -->

### The token for release pull requests

Optional. Without it, the **Release** workflow starts **CI** and **Conventions** on the release
pull request itself. With a GitHub App token or a **fine-grained personal access token** (your
avatar → Settings → Developer settings → Fine-grained tokens) limited to `REPO`, with **Contents**,
**Pull requests** and **Issues** read and write, the release pull request runs every pull request
workflow, like a person's ([ci-cd.md](ci-cd.md#release-pull-requests)):

```
gh secret set RELEASE_PLEASE_TOKEN
```

**Check:** `gh secret list` shows `RELEASE_PLEASE_TOKEN`; its expiration date is in the worksheet.

### Prove the pull request flow

```
git switch -c chore/check-pipeline
printf '\nBuilt from Prometeo.\n' >> README.md
git commit -am "docs: check the pipeline"
git push -u origin HEAD
gh pr create --fill
gh pr checks --watch
```

**Check:** **CI passed** and **Conventions** green; a second person approves; merge with **Squash
and merge**. A `docs` or `chore` change releases nothing: the **Release** workflow opens a release
pull request once `main` has a `feat` or `fix` no release includes, and starts CI and
**Conventions** on it. Leave it open until [First release](#first-release).

---

## Make each app yours <a id="phase-6-make-it-yours"></a>

Every change from here goes through [the daily loop](#the-daily-loop): a branch, a pull request,
CI, review, merge. The first ones usually are these.
<!-- prometeo:begin api -->

### Your features <a id="63-your-features"></a>

The product API ships identity only: your domain adds tables and modules to it, following the
recipes of [how-to.md](how-to.md) (a table, an API module, an endpoint, a role, an environment
variable), and the contract follows (`pnpm contract`). How accounts are created: sign-in,
sessions, the roles `member` and `admin`, password recovery and change, change of email,
invitations by administrators (with email), and an optional public sign-up confirmed by email
(`SIGN_UP_ENABLED`): adjust it to what you decided. The first administrator, and every account
while email is off, are created with the `create-user` command
([Create the first administrator](#create-the-first-administrator)).

**Check, for each change:** `pnpm verify` and `pnpm test:integration` pass locally, and **CI
passed** is green on its pull request.
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

### Your web app

`apps/web/src/index.css` holds placeholder styles and the pages' texts are in `apps/web/src`:
replace them with the product's design and language. A page for each feature, its data through
the typed client ([how-to.md](how-to.md)). Error reports and Web Vitals turn on per deployment
([Monitoring and alerts](#monitoring-and-alerts)).

**Check:** the web app shows your design at `http://localhost:5170/app/`; `pnpm verify` passes.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

### Your mobile app's brand

1. Replace the five images in `apps/mobile/assets/images/` with your designer's, at the sizes of
   [README.md](../README.md#branding) (iOS icon without transparency; Android adaptive icon with the
   logo inside the central 66 %; notification icon white on transparent).
1. Colors: `apps/mobile/src/ui/theme/tokens.ts` (palette, light and dark) and `APP.colors` in
   `apps/mobile/app.config.ts`. `pnpm test` checks the contrast of text in both themes.
1. The texts of the screens (`apps/mobile/src/features/*`), the onboarding points, the app name.
1. A screen for each feature: [how-to.md](how-to.md#add-a-screen-to-the-mobile-app). The Maestro flows
   wait for `Hello, Member` on the home screen after sign-in: point them at yours when you
   replace it.
1. Icons and splash are native: `pnpm prebuild`, then `pnpm android` / `pnpm ios`, to see them.

**Check:** the icon, splash and colors on the emulator are yours; `pnpm test` passes (contrast).

### Optional pieces of the mobile app

- **Links from your domain:** `APP.linkDomain` (the domain of the API's `APP_ORIGIN`), the paths
  in `apps/mobile/src/lib/links.ts`, and the app's identity on the web image (`APPLE_TEAM_ID`,
  `IOS_BUNDLE_ID`, `ANDROID_PACKAGE`, `ANDROID_SHA256_CERT_FINGERPRINTS`,
  [environment.md](environment.md#web-variables)), which then serves the files that claim
  `/app/*` ([mobile-architecture.md](mobile-architecture.md#deep-links)). Check them with
  `pnpm smoke --url https://<domain> --require-app-links`.
- **The update screen's store links:** once the store pages exist, `EXPO_PUBLIC_STORE_URL_IOS` and
  `EXPO_PUBLIC_STORE_URL_ANDROID` in each EAS environment; the API's `MOBILE_MIN_VERSION_*` decide
  who sees it ([releases.md](releases.md#minimum-supported-version)).
- **Push notifications:** the app registers each phone with the API by itself; the API sends them
  once `PUSH_ENABLED` and `EXPO_ACCESS_TOKEN` are set on the server, and the phones need the
  credentials of [Push and error reporting services](#push-and-error-reporting-services). A
  notification of your own: [how-to.md](how-to.md#send-a-push-notification).
- **Analytics:** a provider in `apps/mobile/src/lib/analytics/providers.ts`.

**Check:** whatever you turned on works against the API on your machine; `pnpm verify` passes.
<!-- prometeo:end mobile -->
<!-- prometeo:begin landing -->

### Your landing

The name, the privacy address, the texts in both languages, the privacy policy's legal text, the
colors, the icon and the share picture ([manual.md](manual.md#the-landing),
[how-to.md](how-to.md#change-the-landing)).

**Check:** `http://localhost:4370` and `/es/` show your site; `pnpm --filter landing build` passes.
<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

### Prepare your Audit Hub instance

1. **The legal documents.** [audit/privacy/](audit/privacy/README.md) holds templates, not legal
   advice: the processor contract, the paragraphs each connected application adds to its privacy
   notice, an impact assessment and the ARCO procedure. Fill in every placeholder with the role
   you decided and hand them to counsel ([Before using them](audit/privacy/README.md#before-using-them)).
   Audit Hub's own users need a privacy notice of yours too.
1. **How accounts are created.** Sign-in with a second factor for every account, the roles
   `member` (who cannot sign in), `viewer`, `auditor` and `admin`, invitations by administrators,
   password recovery and change, change of email. There is no public sign-up
   (`SIGN_UP_ENABLED=true` stops the boot).
1. **Changes to Audit Hub** (optional; most instances run it as it is). The detection rules'
   thresholds are starting points, tuned with real traffic
   ([audit/security.md](audit/security.md#detection-rules)).

**Check:** the documents are with counsel; for each change of yours, `pnpm verify` passes and
**CI passed** is green on its pull request.
<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

### Your portfolio site

The sample person, Ada Ferrer, and her four projects are there so the design can be seen with real
content. Replace all of it; every file to change has a `REQUIERE CONFIGURACIÓN` comment, and
[site.md](site.md#make-it-yours) says what each one holds:

- `apps/site/src/lib/site.ts`: the name, the email address, the profiles elsewhere.
- `apps/site/src/i18n/en.ts` and `es.ts`: every text, both languages in the same change.
- `apps/site/src/content/work/en/` and `es/`: one file per project, with the same name in both
  languages; its cover in `apps/site/src/assets/work/`, already compressed (WebP or AVIF, about
  2000 px wide).
- `apps/site/public/og.png` and `favicon.svg`: the share picture and the tab icon.
- The look: the tokens at the top of `apps/site/src/styles/global.css`.

Then set `SAMPLE` to `false` in `apps/site/src/lib/site.ts`: while it is `true`, search engines are
asked to leave the site out.

**Check:** `pnpm --filter site dev` shows your name and your projects in both languages;
`git grep -n "REQUIERE CONFIGURACIÓN" apps/site/src` lists nothing; `pnpm verify` passes.

<!-- prometeo:end site -->
<!-- prometeo:begin api,audit -->

Do the servers and the first deployment early: every merged change can then be tried on a real
server.

<!-- prometeo:end api,audit -->

---

<!-- prometeo:begin api,audit -->

## The servers <a id="phase-7-the-server-the-api-and-the-public-site"></a>

Each API of the project runs with its images on a Linux server of its own per environment,
deployed by its own workflow ([deploy-vps.md](deploy-vps.md) explains every piece). Do this phase once per server and
environment: staging first, then production. The values that differ between servers:

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

**The product's server**: the domain `app.acme.com` (production) or `staging.acme.com`; the files
in `deploy/vps`, on the server in `/srv/app`; the database `app`; the GitHub environments `staging`
and `production`; the workflow `deploy.yml`.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

**Audit Hub's server**: the domain `audit.acme.com` (production) or `audit-staging.acme.com`; the
files in `deploy/audit-vps`, on the server in `/srv/audit-hub`; the database `audit`; the GitHub
environments `audit-staging` and `audit-production`; the workflow `deploy-audit.yml`.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

Below, `<domain>`, `<folder>` and `<database>` are those of the server and environment you are
setting up, and `<env>` is `staging` or `production`. Steps from
[Create the server](#create-the-server) to [Create the database](#create-the-database) build the
server and the database by hand, with any provider; on DigitalOcean, Terraform can do it instead.

### On DigitalOcean, with Terraform (optional)

What Terraform creates, what it costs and why:
[deploy-vps.md](deploy-vps.md#provision-with-terraform-digitalocean). You need Terraform 1.17
(`terraform version` prints `Terraform v1.17.`) and a DigitalOcean API token that can write (**API
→ Tokens**). On your computer, this server's deploy key, then its settings file:

```
ssh-keygen -t ed25519 -N "" -C "github-deploy-<env>" -f deploy_<env>
cd infra/terraform/digitalocean
cp terraform.tfvars.example <env>.tfvars
```

Edit `<env>.tfvars`: `project_name`, `environment`, `domain`, your SSH public key
(`admin_ssh_public_key`, the content of `~/.ssh/id_ed25519.pub`), the content of
`deploy_<env>.pub` (`deploy_ssh_public_key`) and `alert_emails` (verified members of your
DigitalOcean team). Keep `admin_cidrs = ["0.0.0.0/0"]`: GitHub's runners connect over SSH from
addresses that change. One Terraform state per server: a project with two servers keeps them
apart ([deploy-vps.md](deploy-vps.md#state)).

<!-- prometeo:end api,audit -->
<!-- prometeo:begin audit -->

For Audit Hub's server also `deploy_path = "/srv/audit-hub"` and `database_name = "audit"`.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

Then create it (paste the token when `read` waits, then Enter):

```
read -rs DIGITALOCEAN_TOKEN && export DIGITALOCEAN_TOKEN
terraform init
terraform workspace new <env>
terraform plan -var-file=<env>.tfvars -out=<env>.tfplan
terraform apply <env>.tfplan
rm <env>.tfplan
ssh "$(terraform output -raw ssh_admin)" cloud-init status --wait
```

The first SSH connection asks whether to trust the server's key: compare its fingerprint with the
one the server shows in DigitalOcean's **Droplet Console** (log in as `ops`, run
`ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`). Then point the domain at the server, unless
`manage_dns = true` did it: the record `terraform output dns_record` shows, at your DNS provider.
Last, the database roles and the server's key for GitHub:

```
cd ../../..
pnpm iac:database
ssh-keyscan -t ed25519 <domain> > known_hosts_<env>
```

**Check:** `cloud-init status --wait` ends with `status: done`; `pnpm iac:database` ends with
`Done: the database <database> (owner app_migrator) and the role app_runtime.`;
`ssh -i deploy_<env> deploy@<domain> 'docker ps'` prints an empty table (headers only);
`ssh-keygen -lf known_hosts_<env>` shows the fingerprint you compared. Go on at
[Put the deployment files on the server](#put-the-deployment-files-on-the-server).

**If it fails:** `401` or `Unable to authenticate you`: `DIGITALOCEAN_TOKEN` is not exported in
this terminal, or the token cannot write. `Invalid value for variable`: the value it names
(`variables.tf` says what each accepts). `SSH Key is already in use on your account`: one deploy
key per server and environment, or remove the old one (**Settings → Security**).
`Provider produced inconsistent result after apply`: the reserved IP showed late;
`terraform import -var-file=<env>.tfvars digitalocean_reserved_ip.app <address>`, then plan and
apply again. `The workspace (...) is not the environment (...)`: `terraform workspace select <env>`.
`status: error`: `/var/log/cloud-init-output.log` on the server names the failed command.
`pnpm iac:database`: `Permission denied (publickey)`: your SSH key is not `admin_ssh_public_key`.

### Create the server

In your provider's console: a server with **Ubuntu 24.04 LTS**, 2 vCPU and 4 GB RAM or more, a
public IPv4, your personal SSH public key for the first login. If the provider has a firewall,
allow TCP 22, 80 and 443, and UDP 443.

**Check:** `ssh root@<server IP>` (or the user the provider names) opens a shell on the server.

### Point the domain at it

At your DNS provider: an **A** record `<domain>` → the server's IPv4. No **AAAA** record: the
deployment serves IPv4 only ([deploy-vps.md](deploy-vps.md#2-create-the-server) says why).

**Check**, after a few minutes: `nslookup <domain>` answers the server's address.

### Install Docker and close the firewall

Connected to the server, one block at a time:

```
sudo apt-get update
sudo apt-get install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

```
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 443/udp
sudo ufw --force enable
sudo apt-get install -y unattended-upgrades
sudo dpkg-reconfigure --priority=low unattended-upgrades
```

**Check:** `docker compose version` prints `Docker Compose version v2` or later; `sudo ufw status`
lists OpenSSH, 80 and 443 as `ALLOW`.

### Create the deploy user

On the server:

```
sudo adduser --disabled-password --gecos "" deploy
sudo usermod -aG docker deploy
sudo install -d -m 755 -o deploy -g deploy <folder>
sudo install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
```

On **your computer**, a key for GitHub to connect with (one per server and environment; no
passphrase):

```
ssh-keygen -t ed25519 -N "" -C "github-deploy-<env>" -f deploy_<env>
scp deploy_<env>.pub <your user>@<domain>:/tmp/deploy.pub
ssh <your user>@<domain> 'sudo install -m 600 -o deploy -g deploy /tmp/deploy.pub /home/deploy/.ssh/authorized_keys && rm /tmp/deploy.pub'
ssh-keyscan -t ed25519 <domain> > known_hosts_<env>
```

**Check:** `ssh -i deploy_<env> deploy@<domain> 'docker ps'` prints an empty table (headers
only). `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` on the server and
`ssh-keygen -lf known_hosts_<env>` on your computer print the same fingerprint.

### Create the database

**On the server** (the default): nothing to do here. The deployment files keep
`COMPOSE_PROFILES=db` in `server.env`, and the first deployment starts PostgreSQL there and creates
the database and its roles, with the passwords generated in the next step
([deploy-vps.md](deploy-vps.md#on-this-server)).

**A managed database:** in your provider's console, a managed **PostgreSQL 16 or newer**: the
server's region, **automated backups** and **point-in-time recovery** on, **deletion protection**
on, access only from the server's IP (or a private network). Generate two passwords
(`openssl rand -hex 24`, twice) and keep them in the password manager. Then, connected as the
provider's administrator (`psql "<admin connection string>"`):

```sql
CREATE ROLE app_migrator LOGIN PASSWORD '<migrator password>';
GRANT app_migrator TO CURRENT_USER;
CREATE DATABASE <database> OWNER app_migrator;
CREATE ROLE app_runtime LOGIN PASSWORD '<runtime password>' CONNECTION LIMIT 50;
```

Then connected **as `app_migrator`** to that database
(`psql "postgresql://app_migrator:<migrator password>@<host>:5432/<database>?sslmode=require"`):

```sql
GRANT CONNECT ON DATABASE <database> TO app_runtime;
GRANT USAGE ON SCHEMA public TO app_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_runtime;
```

**Check:** each statement answers `CREATE ROLE`, `GRANT ROLE`, `CREATE DATABASE`, `GRANT` or
`ALTER DEFAULT PRIVILEGES`, without errors. Without `GRANT app_migrator TO CURRENT_USER`,
PostgreSQL 16 and later refuse `CREATE DATABASE` (`must be able to SET ROLE "app_migrator"`). The
migrator owns and changes the schema; the API connects as `app_runtime`, which reads and writes
data only.

### Put the deployment files on the server

From the project folder on your computer, then on the server as `deploy`
(`ssh -i deploy_<env> deploy@<domain>`), each file from its example. With a managed database, skip
`db.env` and `backup.env` and their lines below. The secrets are generated on the server and
written into every file that needs them; they never show on the screen.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

**The product's server:**

```
scp deploy/vps/* deploy@<domain>:/srv/app/
```

```
cd /srv/app
chmod 755 deploy.sh rollback.sh db-init.sh backup.sh
for f in server api migrate web redis db backup; do cp "$f.env.example" "$f.env"; done
chmod 600 *.env
migrator=$(openssl rand -hex 24) runtime=$(openssl rand -hex 24) backup=$(openssl rand -hex 24) redis=$(openssl rand -hex 24)
sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(openssl rand -hex 24)|; s|^APP_MIGRATOR_PASSWORD=.*|APP_MIGRATOR_PASSWORD=$migrator|; s|^APP_RUNTIME_PASSWORD=.*|APP_RUNTIME_PASSWORD=$runtime|; s|^APP_BACKUP_PASSWORD=.*|APP_BACKUP_PASSWORD=$backup|" db.env
sed -i "s|^PGPASSWORD=.*|PGPASSWORD=$backup|" backup.env
sed -i "s|^REDIS_PASSWORD=.*|REDIS_PASSWORD=$redis|" redis.env
sed -i "s|<APP_RUNTIME_PASSWORD>|$runtime|; s|<REDIS_PASSWORD>|$redis|; s|^JWT_ACCESS_SECRET=.*|JWT_ACCESS_SECRET=$(openssl rand -hex 32)|" api.env
sed -i "s|<APP_MIGRATOR_PASSWORD>|$migrator|" migrate.env
unset migrator runtime backup redis
```

Then edit each file (`nano <file>`, save with `Ctrl+O`, exit with `Ctrl+X`):

| File          | Set                                                                                                                                                                                |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `server.env`  | `APP_DOMAIN=<domain>`; keep `COMPOSE_PROFILES=db` (the database on the server), or delete that line (a managed database)                                                           |
| `api.env`     | `APP_ENVIRONMENT=<env>`, `APP_ORIGIN=https://<domain>`; with a managed database also `DATABASE_URL=postgresql://app_runtime:<runtime password>@<db host>:5432/app?sslmode=require` |
| `migrate.env` | nothing with the database on the server; with a managed one, `DATABASE_URL=postgresql://app_migrator:<migrator password>@<db host>:5432/app?sslmode=require`                       |
| `web.env`     | the public web image's settings: below                                                                                                                                             |

**Email** (sign-up, password recovery, invitations and changes of email need it): in `api.env`,
`MAIL_SMTP_URL=smtps://<user>:<password, percent-encoded>@<provider host>:465` and
`MAIL_FROM="Acme <no-reply@acme.com>"`, with SPF, DKIM and DMARC at the provider
([manual.md](manual.md#email)).
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

**The web app** (`web.env`): `APP_ENVIRONMENT=<env>`; its Sentry DSN comes in
[Monitoring and alerts](#monitoring-and-alerts).
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

**Push notifications** (optional): in `api.env`, `PUSH_ENABLED=true` and
`EXPO_ACCESS_TOKEN=<token>`, an access token of your Expo account (expo.dev → **Settings → Access
tokens**), with enhanced push security turned on on that page
([manual.md](manual.md#push-notifications)). **The app's identity** (`web.env`), once you have
it: the Apple Team ID and the bundle identifier (when EAS registers the app, in
[Signing credentials](#signing-credentials)), the Android application id and the SHA-256
fingerprint of Google's app signing key (once Play App Signing holds it, in
[The store records](#the-store-records)): uncomment the four lines and fill them in, then recreate
the web container (`docker compose --env-file server.env --env-file release.env up -d --wait web`).
Until then the emailed links open in the browser.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

**Audit Hub's server:**

```
scp deploy/audit-vps/* deploy@<domain>:/srv/audit-hub/
```

```
cd /srv/audit-hub
chmod 755 deploy.sh rollback.sh db-init.sh backup.sh
for f in server api migrate panel redis db backup; do cp "$f.env.example" "$f.env"; done
chmod 600 *.env
migrator=$(openssl rand -hex 24) runtime=$(openssl rand -hex 24) backup=$(openssl rand -hex 24) redis=$(openssl rand -hex 24)
sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(openssl rand -hex 24)|; s|^APP_MIGRATOR_PASSWORD=.*|APP_MIGRATOR_PASSWORD=$migrator|; s|^APP_RUNTIME_PASSWORD=.*|APP_RUNTIME_PASSWORD=$runtime|; s|^APP_BACKUP_PASSWORD=.*|APP_BACKUP_PASSWORD=$backup|" db.env
sed -i "s|^PGPASSWORD=.*|PGPASSWORD=$backup|" backup.env
sed -i "s|^REDIS_PASSWORD=.*|REDIS_PASSWORD=$redis|" redis.env
sed -i "s|<APP_RUNTIME_PASSWORD>|$runtime|; s|<REDIS_PASSWORD>|$redis|; s|^JWT_ACCESS_SECRET=.*|JWT_ACCESS_SECRET=$(openssl rand -hex 32)|; s|^AUDIT_SECRETS_KEY=.*|AUDIT_SECRETS_KEY=$(openssl rand -hex 32)|; s|^AUDIT_INTEGRITY_KEY=.*|AUDIT_INTEGRITY_KEY=$(openssl rand -hex 32)|" api.env
sed -i "s|<APP_MIGRATOR_PASSWORD>|$migrator|" migrate.env
unset migrator runtime backup redis
```

Keep `AUDIT_SECRETS_KEY` and `AUDIT_INTEGRITY_KEY` in the password manager too
(`grep -E '^AUDIT_(SECRETS|INTEGRITY)_KEY=' api.env`): losing the first loses the secrets Audit Hub
stores, the second signs the audit log's seals. Then edit each file (`nano <file>`):

| File          | Set                                                                                                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `server.env`  | `APP_DOMAIN=<domain>`; keep `COMPOSE_PROFILES=db`, or delete that line (a managed database)                                                                                          |
| `api.env`     | `APP_ENVIRONMENT=<env>`, `APP_ORIGIN=https://<domain>`; with a managed database also `DATABASE_URL=postgresql://app_runtime:<runtime password>@<db host>:5432/audit?sslmode=require` |
| `migrate.env` | with a managed database, `DATABASE_URL=postgresql://app_migrator:<migrator password>@<db host>:5432/audit?sslmode=require`                                                           |
| `panel.env`   | `APP_ENVIRONMENT=<env>`                                                                                                                                                              |

**Email** (invitations, password recovery and alert emails need it): `MAIL_SMTP_URL` and
`MAIL_FROM` in `api.env`, as for any API ([audit/operations.md](audit/operations.md#email)).
**Alert channels** (optional): `AUDIT_SLACK_WEBHOOK_URL` or `AUDIT_TEAMS_WEBHOOK_URL`
([audit/operations.md](audit/operations.md#alert-notifications)). **IP geolocation** (optional):
the files and the `GEOIP_*` variables of [audit/operations.md](audit/operations.md#ip-geolocation).
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

With Terraform, the two `DATABASE_URL` values are complete already: in
`infra/terraform/digitalocean`, `terraform output -raw database_runtime_url` (`api.env`) and
`terraform output -raw database_migrator_url` (`migrate.env`). With a managed database on
DigitalOcean or Amazon RDS, end both URLs with `?sslmode=require&uselibpqcompat=true` instead (the
Terraform outputs already do), or the API refuses the provider's certificate
([deploy-vps.md](deploy-vps.md#6-the-files-on-the-server)). If an email test after the first
deployment ends in a timeout, the server may not be allowed to send SMTP (DigitalOcean blocks ports
25, 465 and 587 on many accounts): use the provider's port 2525 or ask the provider's support.

Later, when a release changes one of these files (Dependabot updates the Caddy, PostgreSQL and
Redis images), the deployment stops at **Check the server's deploy files** until you copy them
again ([deploy-vps.md](deploy-vps.md#update-the-server-files)).

**Check:** `ls -l <folder>` shows every `.env` file as `-rw-------`, and
`grep -nE '^[^#].*(<|example\.com)|^[A-Z_]+=$' *.env` prints nothing (no placeholder, example
domain or empty value left).

### Tell GitHub about the server

For the environment you are setting up. Save `deploy_<env>` in the password manager, then delete it
and `known_hosts_<env>` from your computer.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

**The product's server** (`<env>` is `staging` or `production`):

```
gh variable set DEPLOY_TARGET --body vps
gh variable set DEPLOY_HOST --env <env> --body <domain>
gh variable set PUBLIC_URL --env <env> --body https://<domain>
gh secret set DEPLOY_SSH_KEY --env <env> < deploy_<env>
gh secret set DEPLOY_KNOWN_HOSTS --env <env> < known_hosts_<env>
```

**Check:** **Settings → Environments → `<env>`** lists `DEPLOY_HOST`, `PUBLIC_URL`,
`DEPLOY_SSH_KEY` and `DEPLOY_KNOWN_HOSTS`; the repository's variables list `DEPLOY_TARGET`.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

**Audit Hub's server** (the environments `audit-staging` and `audit-production`):

```
gh variable set AUDIT_DEPLOY_TARGET --body vps
gh variable set DEPLOY_HOST --env audit-<env> --body <domain>
gh variable set PUBLIC_URL --env audit-<env> --body https://<domain>
gh secret set DEPLOY_SSH_KEY --env audit-<env> < deploy_<env>
gh secret set DEPLOY_KNOWN_HOSTS --env audit-<env> < known_hosts_<env>
```

**Check:** **Settings → Environments → `audit-<env>`** lists the same four; the repository's
variables list `AUDIT_DEPLOY_TARGET`.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

Now repeat the phase for the other environment, and for the other server if the project has one.

---

## First deployment

### Deploy to staging

```
gh workflow run <workflow> --ref main -f environment=staging -f ref=main
gh run watch
```

`<workflow>` is the server's ([The servers](#the-servers) names it). It takes 15–25 minutes the first time. The jobs, in order: Resolve the commit → Gates → Publish each
image → Release to the environment (server).

**Check:** the run ends green; its summary lists the three image digests; the last step prints
`Smoke test passed (public URL only).`; `https://<domain>` opens with a valid certificate (the
padlock).

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

On the product's server, `https://staging.acme.com/release.json` names the commit deployed.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

On Audit Hub's, `https://audit-staging.acme.com/app-config.json` shows it as `release`.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

**If it fails**, by the failing step:

- **Gates**: the same as a red CI; open the failing job's log.
- **Publish**, "The registry is ghcr.io": `IMAGE_PREFIX` must be `ghcr.io/<owner>/<repo>` in
  lowercase. "Scan the pushed image": a fixable HIGH or CRITICAL advisory; update the base image or
  the dependency ([security.md](security.md#container-images)).
- **Environment settings**: a variable or secret of the environment is missing.
- **Deploy on the server**, `Permission denied (publickey)`: the public key is not in
  `/home/deploy/.ssh/authorized_keys`, or the wrong private key in `DEPLOY_SSH_KEY`.
  `Host key verification failed`: `DEPLOY_KNOWN_HOSTS` does not match the server.
- **Check the server's deploy files**, "Server files out of date": copy the files again.
- `server.env is missing` (or another `.env`): the deployment files are not all on that server.
- `the data services did not start`: PostgreSQL or Redis did not start; their logs on the server
  (`docker compose --env-file server.env ps`, then `docker logs <container>`) name the cause,
  usually a password ([troubleshooting.md](troubleshooting.md#deployment-and-operations)).
- **The migration failed**: `migrate.env` (password, host), or the database is not reachable.
- **The rollout failed**: the step's log ends with the new containers' last lines, and the
  previous release starts again; usually `api.env`.
- **Smoke test**, certificate errors: DNS does not point at the server yet, or ports 80 and 443
  are closed.

<!-- prometeo:end api,audit -->

<!-- prometeo:begin api -->

The runbook of a failed deployment: [incident-response.md](incident-response.md#9-failed-deployment).

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub's runbook of a failed deployment:
[audit/incident-response.md](audit/incident-response.md#9-failed-deployment).

<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

### Look at it

Open what staging serves. Nobody can sign in yet: a server's database has no accounts.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin landing -->

`https://staging.acme.com` opens the landing, and `/es/` the Spanish one.
<!-- prometeo:end landing -->
<!-- prometeo:begin web -->

`https://staging.acme.com/app/` opens the web app's sign-in page.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

`https://staging.acme.com/app/reset-password` shows the page the app's links open in a browser.
Point your local `apps/mobile/.env` at staging (`EXPO_PUBLIC_API_URL=https://staging.acme.com`:
the web image forwards `/api` to the API), then `pnpm start`.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

`https://audit-staging.acme.com` opens Audit Hub's sign-in page.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

### Create the first administrator

On the server, as `deploy`, in the server's folder (`cd <folder>`):

```
read -rs PASSWORD
```

Type the password (15 characters or more; a few words work well; nothing is shown), press Enter,
then:

```
printf '%s' "$PASSWORD" | docker compose --env-file server.env --env-file release.env \
  run --rm -T api node dist/users/create-user.cli.js \
  --email <first admin email> --name "<Name>" --role admin
unset PASSWORD
```

**Check:** it prints `Created the admin account <email> (<id>).`

<!-- prometeo:end api,audit -->
<!-- prometeo:begin web -->

On the product, sign in to the web app with that email and password: **Users** and
**Invitations** appear, from where the rest of the team is invited by email.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

On the product, sign in from the mobile app (pointed at staging): Settings shows
**Administration**, from where the rest of the team is invited by email.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

On Audit Hub, the first sign-in sets up the second factor: scan the QR code with your
authenticator app (or type the key under "Can't scan it?"), enter its code, and keep the 10
recovery codes it shows once somewhere only you can open; each signs in once without the phone.

**Check:** the Overview opens (empty until an application is connected); the menu shows
Applications, Retention, Integrity, Users and Invitations; the header says **Live** within a few
seconds. Invite the others from **Invitations** (address and role; auditors and viewers as Member,
then their role and applications under **Users**), and a second administrator. Without email,
each account is created with the same command (`--role admin`, `auditor`, `viewer` or `member`)
([audit/operations.md](audit/operations.md#create-the-first-administrator)).
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

### Rehearse a rollback (staging)

Deploy staging once more with a later commit of `main` (after the next merge): the build of the
first deployment becomes the release before it, the one a rollback puts back. On the staging
server, in its folder:

```
./rollback.sh
```

**Check:** it prints `rollback: running <commit of the first deployment>`, and the release file of
[Deploy to staging](#deploy-to-staging) names that commit; the site still works. After a deployment
that only redeployed the release already running, `rollback.sh` refuses (exit 2) and names the
release before it: `./rollback.sh --previous` starts that one. If the release it puts back does not
start, it says so, puts the running release back up and exits 1: nothing is left half changed.

Then bring staging back through the workflow, as for any deployment
(`gh workflow run <workflow> --ref main -f environment=staging -f ref=main`).

**Check:** the run ends green and the release file names the newest commit again. Rolling back is
now something you have done, not something you read about.

---

<!-- prometeo:end api,audit -->

## First release

### Cut the version

Merge the release pull request, "chore(main): release <version>". The version continues from
`.github/.release-please-manifest.json` (`0.1.0` in a new project): before 1.0.0, a `fix` makes the
next patch and a `feat` the next minor. To choose the first version, first merge a pull request
with the footer `Release-As: 1.0.0` added to its commit message in the **Squash and merge**
dialog. If the release pull request offers **Update branch**, press it first. The **Release**
workflow tags `v<version>` and publishes the GitHub release with the SBOM.

**Check:** `git fetch --tags && git tag` lists `v<version>`; the release page has the SBOM.

<!-- prometeo:begin site -->

---

## Publish the site

### On GitHub Pages

1. GitHub → **Settings → Pages → Build and deployment**: **Source** set to **GitHub Actions**. It
   creates the `github-pages` environment: under **Settings → Environments** give it **Required
   reviewers** if someone besides the author approves what goes live.
1. A domain of your own (optional): **Custom domain** on the same page, with the DNS records GitHub
   gives, then **Enforce HTTPS**.
1. Publish the release:

   ```
   gh workflow run deploy-site.yml --ref main -f ref=v<version>
   gh run watch
   ```

**Check:** the run ends green, and the address of its **Publish** job opens your home page; its
`/es/` the Spanish one; an unknown address the not-found page. A project site lives in a folder of
its host (`https://<owner>.github.io/<repository>/`), and every link stays inside it.

### On a server of your own

Instead of Pages, the site's image (`apps/site/Dockerfile`, nginx) behind your TLS proxy, with
`SITE_ORIGIN` set to its address ([site.md](site.md#the-image)). After each deployment:

```
pnpm smoke --url <address> --platform site --release <commit SHA>
```

**Check:** every line of the smoke test says `ok`.

### Watch it

An uptime monitor on the home page, every 5 minutes, alerting someone who will act.

**Check:** pause the site (or point the monitor at a wrong address) and the alert arrives.

<!-- prometeo:end site -->
<!-- prometeo:begin api,audit -->

### Deploy the release to production

The same tag to staging, then to production, on each server:

```
gh workflow run <workflow> --ref main -f environment=staging -f ref=v<version>
gh run watch
gh workflow run <workflow> --ref main -f environment=production -f ref=v<version>
```

The production run stops at **Release to …production (server)** waiting for approval: a reviewer
opens it on GitHub → **Review deployments** → **Approve and deploy**. Then create the first
administrator on production too ([Create the first administrator](#create-the-first-administrator)).

**Check:** both runs end green; production builds nothing (its summary lists the digests of the
staging run, "built and scanned by run <its id>"); the production release file names the tag's
commit. From now on, every release is deployed this way, staging first.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

---

## The mobile app: EAS and services <a id="phase-8-eas-and-services"></a>

Every `eas` command from here runs in `apps/mobile`, where `eas.json` and the app config are: keep
a terminal open there.

### The EAS project <a id="81-the-eas-project"></a>

```
cd apps/mobile
eas login
eas init
```

`eas init` creates the project in your Expo account (or organization) and prints its id; it cannot
edit `apps/mobile/app.config.ts` itself. Copy the values into `APP`:
`easProjectId: '<the id eas init printed>'` and `owner: '<your Expo account or organization>'`.

**Check:** `node scripts/check-eas-project.mjs` (in `apps/mobile`) prints `EAS project <id>`.
Commit through a pull request (`chore: link the EAS project`).

### The EAS environment variables

For each EAS environment, the public API URL: the product's servers (the web image forwards `/api`
to the API, so the URL is the site's origin), staging for `development` and `preview`:

```
eas env:create --environment production --name EXPO_PUBLIC_API_URL --value https://app.acme.com --visibility plaintext
eas env:create --environment preview --name EXPO_PUBLIC_API_URL --value https://staging.acme.com --visibility plaintext
eas env:create --environment development --name EXPO_PUBLIC_API_URL --value https://staging.acme.com --visibility plaintext
```

With Sentry, also per environment: `EXPO_PUBLIC_SENTRY_DSN` (plaintext), `SENTRY_ORG` and
`SENTRY_PROJECT` (plaintext), `SENTRY_AUTH_TOKEN` (`--visibility secret`).

**Check:** `eas env:list --environment production` lists the variables.

### Signing credentials

EAS creates and stores them; nothing goes into the repository. `eas credentials -p android` →
the `production` build profile → **Keystore → Set up a new keystore**; again for `preview`.
`eas credentials -p ios`: sign in with your Apple ID when asked (it registers the bundle ids and
creates the certificate and profiles); for each of `production`, `preview` and `development`,
**Build Credentials → Set up all the required credentials**. Internal iOS builds install only on
registered iPhones: `eas device:create` prints a link to open on each tester's iPhone.

**Check:** `eas credentials -p android` and `-p ios` show credentials for each profile;
`eas device:list` lists the registered iPhones. The Apple Team ID and the bundle identifier now go
into the product server's `web.env` ([Put the deployment files on the server](#put-the-deployment-files-on-the-server)).

### Push and error reporting services <a id="84-push-and-error-reporting-services-optional"></a>

Optional.

- **Android push:** Firebase console → your project → add an Android app with your identifier →
  download `google-services.json` (never commit it) and store it as a file-type EAS variable, per
  environment:
  `eas env:create --environment production --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --visibility secret`.
  Then Project settings → Service accounts → generate a private key (JSON);
  `eas credentials -p android` → `production` → **Google Service Account → Manage your Google
  Service Account Key for Push Notifications (FCM V1)** → upload it.
- **iOS push:** `eas credentials -p ios` → `production` → **Push Notifications** → set up a key.
- **The `preview` builds**, whose identifier ends in `.preview`: a second Android app in the same
  Firebase project (one `google-services.json` serves both; store it in the `preview` environment
  too) and its FCM V1 key; on iOS, your team's APNs key selected for `preview`. With
  `PUSH_ENABLED` and `EXPO_ACCESS_TOKEN` on staging, on a phone with a preview build: allow
  notifications in Settings, then change the password. The notice arrives ("Your password was
  changed") and tapping it opens Settings.
- **Sentry:** a **React Native** project; its DSN, your org slug, the project slug and an auth
  token (scopes for releases and source maps) go into the EAS variables above. For the source maps
  of OTA updates also: `gh variable set SENTRY_ORG --body <org>`,
  `gh variable set SENTRY_PROJECT --body <project>`, and
  `gh secret set SENTRY_AUTH_TOKEN --env production` (and `--env preview`).

**Check:** on the server,
`docker compose --env-file server.env --env-file release.env run --rm -T api node dist/infrastructure/push/push.cli.js status`
prints `Push is on.`, and the test notification shows `delivered` in it.

### The token for GitHub

expo.dev → your account or organization → **Settings → Access tokens**: create a token (for an
organization, a **robot user** with the Developer role; once the production channel is protected,
the `production` one needs the Release Manager role). Then:

```
gh secret set EXPO_TOKEN --env preview
gh secret set EXPO_TOKEN --env production
```

**Check:** Settings → Environments → `production` lists `EXPO_TOKEN`.

---

## First builds on real devices

### A development build for your phone

```
eas build --profile development --platform android
eas build --profile development --platform ios
```

Each prints a link and a QR code when done (about 15–30 minutes): open it on the phone and install.
Then, on your computer, `pnpm start` and open the installed app: it connects to your computer's dev
server (same Wi-Fi network).

**Check:** the app opens on the phone, and the developer menu appears when you shake it.

### A preview build for testers

```
gh workflow run eas-build.yml --ref main -f profile=preview -f platform=all -f ref=main
gh run watch
```

The workflow runs every gate on that commit, then queues the builds on EAS; follow them on expo.dev
→ your project → Builds.

**Check:** the builds finish; testers install them from the build page (Android: the APK; iPhone:
registered devices only) and the app talks to staging. Test it with
[definition-of-done.md](definition-of-done.md#devices-and-platforms).

**If it fails:** `No EAS project`: [The EAS project](#the-eas-project) is not on `main` yet.
`Invalid app configuration: EXPO_PUBLIC_API_URL…`: the EAS variable of that environment.
Credentials errors: [Signing credentials](#signing-credentials) for that profile. `EXPO_TOKEN`
empty or unauthorized: [The token for GitHub](#the-token-for-github) for that environment.

---

## The store records

### Google Play

1. Play Console → **Create app**: name, default language, App, Free or Paid, the declarations.
1. **Dashboard → Set up your app**, every task: privacy policy URL, **app access** (a test account
   for the review team), ads, content rating, target audience, **data safety** (what the app
   collects), the other declarations.
1. **Store listing**: short and full description, the 512×512 icon, the 1024×500 feature graphic,
   at least two phone screenshots.
1. **A service account for automatic submissions:** Google Cloud console → the project linked to
   Play Console → IAM → **Service accounts → Create** → **Keys → Add key → JSON**. In Play Console →
   **Users and permissions → Invite new users** → the service account's email → permissions to
   manage releases for this app. Then `eas credentials -p android` → `production` → **Google
   Service Account → Upload a Google Service Account Key** for submissions.

**Check:** the dashboard shows the setup tasks done; `eas credentials -p android` shows the
submission key. Once Play App Signing holds the app signing key (after the first upload), its
SHA-256 fingerprint and the application id go into the product server's `web.env`.

### App Store

1. App Store Connect → **Apps → + → New App**: iOS, name, primary language, the bundle id EAS
   registered (your identifier, without suffix), a SKU.
1. **App Information**: category, content rights, age rating. **Pricing and Availability**. **App
   Privacy**: the data types and the privacy policy URL.
1. **App Store Connect API key**: Users and Access → **Integrations → App Store Connect API →
   Generate API Key** (role **App Manager**); download the `.p8` (only once), note the Key ID and
   Issuer ID. Then `eas credentials -p ios` → `production` → **App Store Connect: Manage your API
   Key**.
1. The app's numeric **Apple ID** (App Information) in `apps/mobile/eas.json`, under
   `submit.production.ios.ascAppId`, so automatic submissions know the app (it is not a secret).
   Commit it through a pull request.

**Check:** the app record exists; `eas credentials -p ios` shows the API key;
`apps/mobile/eas.json` has the `ascAppId`.

---

## The first store release

The release is tagged and its server side is in production already
([First release](#first-release)): the production build talks to the production API, which serves
that release's contract.

### The first Android upload

Google requires the first upload by hand. Build without submitting:

```
gh workflow run eas-build.yml --ref main -f profile=production -f platform=android -f ref=v<version>
```

A reviewer approves the run (**Review deployments**). When the build finishes on expo.dev, download
the `.aab`. Play Console → **Testing → Internal testing → Create new release** → upload it, release
notes → **Save → Review release → Start rollout to Internal testing**. Add your testers in the
**Testers** tab and share the opt-in link.

**Check:** testers install it from the opt-in link, and it works against the production API.

### Every later build: automatic submission

```
gh workflow run eas-build.yml --ref main -f profile=production -f platform=all -f ref=<tag> -f submit=true
```

After approval and the build, EAS submits: Android to the internal track **as a draft** (Play
Console → Internal testing → the draft → **Start rollout**), iOS to **TestFlight** (internal testers
get it after Apple's processing, 10–30 minutes). For the first version, run it for iOS:
`-f platform=ios -f submit=true`.

**Check:** the build appears in Play Console's internal testing and in TestFlight; testers install
it and it works against the production API.

### Protect the production update channel

The first production build created the `production` channel. Where the account has protected
channels (a private beta of Expo's Enterprise plan; without them, skip this step: the `production`
environment's reviewer stays the gate), allow only a Release Manager or above to publish to it:
`eas channel:protect` (choose `production`).

**Check:** `eas channel:view production` shows it protected. From now on the `production`
environment's `EXPO_TOKEN` must belong to a Release Manager.

### Go public

- **Google Play:** from internal testing, **promote** the release to closed testing (personal
  accounts: the 12 testers for 14 days), then to **Production** with a **staged rollout** (10 %,
  for example), raising it while the crash-free rate holds (Android vitals).
- **App Store:** the version page → the TestFlight build, **What's New**, screenshots, the review
  notes with the test account → **Add for Review → Submit**. Choose **phased release**. Review
  usually takes one or two days.

**Check:** the app downloads from both stores; Settings → About on a store install shows your
version and build. Then fill in the store pages in the landing (`apps/landing/src/lib/stores.ts`)
and the update screen's store links (EAS variables).

---

## Over-the-air updates

### Ship a JavaScript change

1. A small visible JavaScript change (a text) through a pull request, merged.
1. To preview first:
   `gh workflow run eas-update.yml --ref main -f channel=preview -f ref=main -f message="Fix the settings text" -f rollout=100`.
1. On a preview build: open the app, close it completely, open it again (the update downloads in
   the background and applies on the next start). Settings → About shows the new **Update** id.
1. Then production, starting small:
   `gh workflow run eas-update.yml --ref main -f channel=production -f ref=main -f message="Fix the settings text" -f rollout=10`.
   After a day without new errors: `eas update:edit` → raise it to 100 %.

Only JavaScript and assets ship this way; a native change needs a new build
([releases.md](releases.md#what-can-ship-as-an-ota-update)).

### Rehearse an update rollback (preview)

`eas update:list --branch preview`: note the group id of the update before the last one, then:

```
gh workflow run eas-rollback.yml --ref main -f channel=preview -f target=earlier-update -f group=<group id> -f message="Rollback rehearsal"
```

**Check:** after two restarts the preview app shows the earlier update id in Settings → About.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

---

## Connect an application to Audit Hub

Audit Hub is running; now an application sends it its events. Start with the first one you chose
and Audit Hub's staging; then the same steps for production, as a new registration. The whole
procedure, with every variable and the flows to record:
[audit/connection-guide.md](audit/connection-guide.md).

### Register the application

Signed in to Audit Hub as an administrator: **Applications → Register an application**, with its
name, slug and environment, and its webhook URL (optional:
`https://<the project's host>/api/audit/webhooks`, for alerts, "Was it you?" and response actions).
It asks for your password and a fresh code. The next page shows the application's variables
**once** (`AUDIT_HUB_URL`, `AUDIT_HUB_APP`, `AUDIT_HUB_KEY_ID`, `AUDIT_HUB_KEY_SECRET`,
`AUDIT_HUB_PSEUDONYM_KEY`, `AUDIT_HUB_WEBHOOK_SECRET`): copy them to the password manager before you
leave it. Then, if you decided so, **Retention** → the days of each class, and **Users** → the
applications each auditor or viewer sees.

**Check:** **Applications** lists it; `AUDIT_HUB_URL` is Audit Hub's own address.

### Install the connector

From this checkout, at a release tag, with the project's dependencies installed. `--target` is the
project's root: another checkout (`--target ../my-project`), or this repository itself when it
holds the product too (`--target .`):

```
pnpm connector add --target <project>
```

Then, in the project: its database migration (`pnpm db:migrate`), `pnpm contract`, and the flows to
record ([Integration points](audit/connection-guide.md#integration-points)). Its web app and its
mobile app get their own connectors with `--kind spa` and `--kind expo`
([audit/connection-guide.md](audit/connection-guide.md#the-mobile-app)). Commit
`audit-connector.json` and `.audit-connector/` with the rest, through the project's pull request.

**Check:** the project's `pnpm verify` passes; `pnpm connector status --target <project>` shows the
installed version.

### Turn it on

Set the variables of the registration in the project's environment (its secret store, or the
`api.env` of its server) and redeploy the project.

**Check**, in Audit Hub: within a minute the **Overview** shows the application with its last
heartbeat; a sign-in to the project (a wrong password counts too) shows in **Events**; with a
webhook URL, the application's page → **Webhooks** → **Send a test** shows `delivered`; the **SOC
view** shows the source **Active**. Stop the project: after its heartbeat timeout the source turns
**Disconnected** and a `source_silent` alert opens; start it again and the alert resolves by
itself.

**If it fails:** no heartbeat after a few minutes means the project cannot reach Audit Hub or is
refused. Check that every variable is set, with nothing cut off; with the project's metrics on,
`app_audit_hub_requests_total` says how its requests end
([Observability](audit/connection-guide.md#observability)).
<!-- prometeo:end audit -->

---

<!-- prometeo:begin api,audit -->

## Monitoring and alerts

### Error reports (Sentry)

One Sentry project per app; each DSN goes where its app reads it. After changing a server's
`.env` files, recreate its containers there:
`docker compose --env-file server.env --env-file release.env up -d --wait`.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

**The product API:** a **Node.js** project; `SENTRY_DSN=<DSN>` in `api.env` of each product
server. **Check:** the API's first log line says `error tracking on`
(`docker compose --env-file server.env --env-file release.env logs api | head`).
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

**The web app:** a **Browser JavaScript** project; `WEB_SENTRY_DSN=<DSN>` in `web.env`. **Check:**
`https://app.acme.com/app/app-config.json` shows the DSN.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

**The mobile app:** its React Native project is set in the EAS variables
([Push and error reporting services](#push-and-error-reporting-services)). **Check:** a test error
from a preview build reaches Sentry.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

**Audit Hub:** a **Node.js** project for its API (`SENTRY_DSN` in `api.env`) and a **Browser
JavaScript** one for its panel (`WEB_SENTRY_DSN` in `panel.env`). **Check:**
`https://audit.acme.com/app-config.json` shows the panel's DSN; the API's log says
`error tracking on`.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

In Sentry, alert rules for new issues and for a spike in errors ([alerting.md](alerting.md)).

### Uptime

In your uptime monitor, checks every minute from several regions, alerts to the people who watch
(email and a phone notification):

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

**The product:** `https://app.acme.com/healthz` (the web server) and
`https://app.acme.com/release.json` (the release is served); with Terraform, the first one exists
already.
<!-- prometeo:end api -->
<!-- prometeo:begin mobile -->

With the mobile app, also `https://app.acme.com/.well-known/assetlinks.json` once the app's identity
is set.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

**Audit Hub:** `https://audit.acme.com/healthz` and `https://audit.acme.com/app-config.json`.
<!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

**Check:** every check shows "up"; the monitor's test notification reaches everyone on the list.
Stop a staging API for a few minutes: the check fires.

### Dashboards, alerts and logs

The dashboards and alert rules of `observability/`, loaded into your backend
([observability.md](observability.md#use-them-with-your-backend)), their notifications routed by
severity ([alerting.md](alerting.md)), and the contacts table of
[incident-response.md](incident-response.md#roles-and-contacts) filled in. The containers' logs
stay on each server (`docker compose … logs`), rotated: five files of 10 MB per container; for
more than one server, or to search them, a log service ([observability.md](observability.md)).

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

**The mobile app:** Play Console → Android vitals and App Store Connect → TestFlight / Xcode
Organizer (crashes, ANRs, hangs per version); after each update, `eas update:insights`; who answers
store reviews.
<!-- prometeo:end mobile -->

<!-- prometeo:begin api,audit -->

**Check:** someone on the team receives Sentry's alerts and the servers'.

---

## Before real users <a id="phase-14-before-real-users"></a>

Go through [production-readiness.md](production-readiness.md) with the team and tick each line with
its evidence. The ones this guide has not covered yet:

- [ ] [definition-of-done.md](definition-of-done.md) holds for every shipped feature.
- [ ] **A restore drill** of each database: with the database on the server, the latest nightly
      backup into a new database there and the copy off the server in place
      ([disaster-recovery.md](disaster-recovery.md#the-servers-own-database)); a managed one, the
      latest backup into a new instance. Write down how long it took.
- [ ] **A rollback rehearsed** on staging ([Rehearse a rollback (staging)](#rehearse-a-rollback-staging)).
- [ ] **Alerts and SLOs** agreed ([alerting.md](alerting.md)); the contacts of
      [incident-response.md](incident-response.md) filled in.
- [ ] **Legal**: privacy policy, terms, cookie notice, as your market requires.
- [ ] **The production approval** in GitHub has at least one reviewer who is not the author.

<!-- prometeo:end api,audit -->

      <!-- prometeo:begin api -->

- [ ] `pnpm smoke --url https://app.acme.com` passes against production.
      <!-- prometeo:end api -->
      <!-- prometeo:begin mobile -->
- [ ] Tested on a small or old Android phone and a recent iPhone, the largest font size, dark mode,
      TalkBack and VoiceOver, airplane mode in the middle of a request
      ([accessibility.md](accessibility.md#manual-testing)).
- [ ] The store privacy forms (data safety, App Privacy) match what the app and its SDKs collect;
      [store-compliance.md](store-compliance.md) holds for both stores.
- [ ] Accounts can be deleted from the app (an App Store requirement); the reviewers' test account
      works in production.
- [ ] `pnpm smoke --url https://app.acme.com --require-app-links` passes; production builds and
      updates require a reviewer, and the production channel is protected where the account
      allows it.
- [ ] The crash-free target agreed (for example 99.5 % of sessions) and watched.
      <!-- prometeo:end mobile -->
      <!-- prometeo:begin audit -->
- [ ] Audit Hub: counsel has reviewed the documents of [audit/privacy/](audit/privacy/README.md)
      and the processor contract is signed with each client; the retention of each application
      set; a test application connected end to end; the alert channels tested with one real alert
      (ten wrong passwords for one account of the test application raise `brute_force_account`
      within five minutes).
- [ ] Audit Hub: the last integrity checkpoint digest is kept outside it: the **Integrity** page,
      or on the production server
      `docker compose --env-file server.env --env-file release.env run --rm -T api node dist/integrity/audit.cli.js checkpoint`,
      which prints `Checkpoint <id>: <digest>`.
      <!-- prometeo:end audit -->

<!-- prometeo:begin api,audit -->

**Check:** the sign-off block at the end of production-readiness.md is filled in.

---

<!-- prometeo:end api,audit -->

## The daily loop

Every change, the same way:

<!-- prometeo:begin api,audit -->

| Step                     | Do                                                                                                                                             | Check                            |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| 1. Start                 | `git switch main && git pull && pnpm install`, `pnpm db:migrate --app <api>` when a migration arrived, `pnpm dev`                              | the apps run locally             |
| 2. Branch                | `git switch -c feat/<short-description>` (or `fix/…`, `chore/…`)                                                                               | `git branch` shows it            |
| 3. Change                | code and tests together ([how-to.md](how-to.md)); a schema change: `pnpm db:migrate --app <api> --name <name>`; an API change: `pnpm contract` | it does what the issue asks      |
| 4. Verify                | `pnpm verify`; `pnpm test:integration` for API changes, `pnpm test:e2e` for user flows                                                         | all green                        |
| 5. Commit                | `git add -A && git commit -m "feat(<area>): <what>"`                                                                                           | the hooks pass                   |
| 6. Push and pull request | `git push -u origin HEAD && gh pr create --fill`; the release impact in the template                                                           | **CI passed** green              |
| 7. Review                | a teammate reviews; answer every comment                                                                                                       | approved                         |
| 8. Merge                 | **Squash and merge**                                                                                                                           | the release pull request updates |
| 9. Release               | merge the release pull request when you want a version                                                                                         | a tag `vX.Y.Z`                   |
| 10. Deploy               | the tag to staging, tried, then to production (approval), on each server                                                                       | the smoke test green on both     |
| 11. Watch                | Sentry and the uptime monitor during the next hour                                                                                             | no new errors                    |

If production misbehaves after a deployment: `./rollback.sh` on the server, then fix forward with a
new pull request ([deploy-vps.md](deploy-vps.md#roll-back)).

<!-- prometeo:end api,audit -->
<!-- prometeo:begin site -->

| Step                     | Do                                                                                            | Check                            |
| ------------------------ | --------------------------------------------------------------------------------------------- | -------------------------------- |
| 1. Start                 | `git switch main && git pull && pnpm install`, `pnpm dev`                                     | the site runs locally            |
| 2. Branch                | `git switch -c feat/<short-description>` (or `fix/…`, `chore/…`)                              | `git branch` shows it            |
| 3. Change                | texts in both languages, projects in both languages, code with its tests ([site.md](site.md)) | it does what the issue asks      |
| 4. Verify                | `pnpm verify`; `E2E_SUITES=site pnpm test:e2e` for the pages                                  | all green                        |
| 5. Commit                | `git add -A && git commit -m "feat(site): <what>"`                                            | the hooks pass                   |
| 6. Push and pull request | `git push -u origin HEAD && gh pr create --fill`; the release impact in the template          | **CI passed** green              |
| 7. Review                | a teammate reviews; answer every comment                                                      | approved                         |
| 8. Merge                 | **Squash and merge**                                                                          | the release pull request updates |
| 9. Release               | merge the release pull request when you want a version                                        | a tag `vX.Y.Z`                   |
| 10. Publish              | **Deploy the site** with the tag, or the image of the tag on your server                      | the new pages at the address     |

If the published site misbehaves: publish the previous tag again, then fix forward with a new pull
request.

<!-- prometeo:end site -->
<!-- prometeo:begin mobile -->

The mobile app ships after step 9 in one of two ways: a JavaScript-only change as an EAS update to
`preview`, tested, then `production` with a staged rollout; a native change, or a store version, as
an EAS build of `preview`, tested, then `production` with submission, promoted in the stores.
<!-- prometeo:end mobile -->

---

## The maintenance calendar

<!-- prometeo:begin api,audit -->

| When                          | Do                                                                                                                                                                                                                                        |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Every week                    | Approve Dependabot's pull requests (patch and minor ones merge themselves once CI is green; majors and workflow updates by hand); read the DAST results (Mondays); with the database on a server, the backups healthy and copied off it   |
| Every month                   | On each server: `docker image prune`, and `docker image rm` the release images not named in `release.env` or `release.previous.env`; reboot if `/var/run/reboot-required` exists ([deploy-vps.md](deploy-vps.md#keep-the-server-healthy)) |
| Every quarter                 | A restore drill; review the alerts; `RELEASE_PLEASE_TOKEN`'s expiration, if set; what Dependabot never proposes: Node.js LTS majors (each October), pnpm, PostgreSQL and Redis majors ([ci-cd.md](ci-cd.md#keeping-the-stack-current))    |
| When a secret may have leaked | Rotate it at once ([security.md](security.md#secret-rotation))                                                                                                                                                                            |
| After every incident          | A short postmortem; update the runbook and the alerts                                                                                                                                                                                     |

These hold for every server of the project.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin site -->

| When                          | Do                                                                                                                                                                                                             |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Every week                    | Approve Dependabot's pull requests (patch and minor ones merge themselves once CI is green; majors and workflow updates by hand)                                                                               |
| Every quarter                 | `RELEASE_PLEASE_TOKEN`'s expiration, if set; what Dependabot never proposes: Node.js LTS majors (each October) and pnpm ([ci-cd.md](ci-cd.md#keeping-the-stack-current)); the projects and texts still current |
| When a secret may have leaked | Rotate it at once ([SECURITY.md](../SECURITY.md))                                                                                                                                                              |

<!-- prometeo:end site -->
<!-- prometeo:begin mobile -->

The mobile app adds: every release, a preview build tested on devices before production; every Expo
SDK (about three a year), the upgrade, one SDK at a time ([releases.md](releases.md#expo-sdk-upgrades));
every quarter, `EXPO_TOKEN`'s expiration; every year, the Apple Developer membership and the
distribution certificate (`eas credentials -p ios`) renewed before they expire; every August,
Google Play's target API level deadline met with a build of a current Expo SDK.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

Audit Hub adds: every month, the new IP geolocation files on each server; as decided, the last
checkpoint digest copied to its place outside Audit Hub.
<!-- prometeo:end audit -->

---

## When something is not in this guide

- An error message: [troubleshooting.md](troubleshooting.md) (search a few words of it).
- How something works, every command: [manual.md](manual.md).
- A change you make often (a table, an endpoint, a page, a screen, a variable): [how-to.md](how-to.md).
  <!-- prometeo:begin api,audit -->
- The servers, their backups, an incident: [deploy-vps.md](deploy-vps.md),
  [disaster-recovery.md](disaster-recovery.md), [incident-response.md](incident-response.md).
- Workflows and GitHub settings: [ci-cd.md](ci-cd.md). Security: [SECURITY.md](../SECURITY.md),
  [security.md](security.md).
  <!-- prometeo:end api,audit -->
  <!-- prometeo:begin site -->
- The portfolio site, its pages, its publication: [site.md](site.md).
- Workflows and GitHub settings: [ci-cd.md](ci-cd.md). Security: [SECURITY.md](../SECURITY.md).
  <!-- prometeo:end site -->
  <!-- prometeo:begin api -->
- The product API: [architecture.md](architecture.md), [api-conventions.md](api-conventions.md),
  [database.md](database.md), [error-handling.md](error-handling.md).
  <!-- prometeo:end api -->
  <!-- prometeo:begin mobile -->
- Builds, versions, stores, updates in detail: [releases.md](releases.md); the end-to-end flows:
  [testing.md](testing.md#end-to-end).
  <!-- prometeo:end mobile -->
  <!-- prometeo:begin audit -->
- Audit Hub: [audit/operations.md](audit/operations.md); connecting an application, its web app or
  its mobile app: [audit/connection-guide.md](audit/connection-guide.md); a privacy request,
  someone leaving, the end of an application:
  [audit/operations.md](audit/operations.md#privacy-requests-accounts-and-the-end-of-an-application).
  <!-- prometeo:end audit -->
