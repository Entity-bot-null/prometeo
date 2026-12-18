# Quick start

The short way to get your project running on your computer, in order. Each step says what to do, the
command to type and what you should see. Type the commands in a terminal, in the project's folder
(on Windows, in **Git Bash**). If something does not go as the step says, see
[If something fails](#if-something-fails).

For more detail: the [step-by-step guide](step-by-step.md) covers the same with a check after every
step and goes on to production, and the [manual](manual.md) explains every command.
<!-- prometeo:begin template -->

You are reading the template, so this guide shows the steps of every app. Follow only those of what
you choose in the menu ([Create your project](#create-your-project), step 4): once the project is
created, the guide keeps only its own.

<!-- prometeo:end template -->

## Prepare your computer

Once per computer. Install each tool and check that it answers:

| Tool       | How to install it                                        | Check with       | You should see                  |
| ---------- | -------------------------------------------------------- | ---------------- | ------------------------------- |
| Git        | git-scm.com (on Windows it brings Git Bash)              | `git --version`  | a version, any                  |
| Node.js 24 | nodejs.org, version 24 LTS (or `nvm install 24`)         | `node --version` | `v24.15.0` or later             |
| pnpm       | `corepack enable` (on Linux or macOS, maybe with `sudo`) | `pnpm --version` | a version number                |
| GitHub CLI | cli.github.com, then `gh auth login` to sign in          | `gh auth status` | `Logged in to github.com`       |
| VS Code    | code.visualstudio.com (optional, but handy)              | open it          | it offers the team's extensions |

Check each one in a new terminal after installing it.
<!-- prometeo:begin api,audit -->

**Docker**, for the databases: install Docker Desktop (Windows or macOS) or Docker Engine with
Compose (Linux). Check with `docker compose version`: you should see `Docker Compose version v2…`.
Docker Desktop must be running whenever you work on the project.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

**For the mobile app**, on Android:

1. Install **Android Studio** (developer.android.com/studio). On its first start, accept the
   standard setup: it installs the Android SDK.
2. Install **JDK 17** (Temurin 17, from adoptium.net). It has to be version 17.
3. Set two environment variables: `ANDROID_HOME`, the SDK's folder (Windows
   `C:\Users\<you>\AppData\Local\Android\Sdk`, macOS `~/Library/Android/sdk`, Linux
   `~/Android/Sdk`), and `JAVA_HOME`, the JDK 17's folder. Add `$ANDROID_HOME/platform-tools` to the
   `PATH` and open a new terminal.
4. On your Android phone, turn on USB debugging: **Settings → About phone**, tap **Build number**
   seven times; then **Settings → System → Developer options → USB debugging** (on some phones,
   Developer options sits right in Settings).
5. Connect the phone over USB and accept its "Allow USB debugging?" prompt.

Check with `adb devices`: you should see your phone with the word `device` next to it; and
`java -version` must say `17`. To use an emulator instead of the phone, or for more detail:
[Android Studio, the SDK and an emulator](step-by-step.md#android-studio-the-sdk-and-an-emulator).

<!-- prometeo:end mobile -->
<!-- prometeo:begin template -->

## Create your project

Once per project. At the end you have your own repository, with only what you chose.

1. On GitHub, open the template's repository and press **Use this template → Create a new
   repository**. Give it a name (for example `my-app`), choose private or public and press **Create
   repository**.

2. Download it to your computer and go into its folder (replace `YOUR_USER` with your GitHub user):

   ```sh
   gh repo clone YOUR_USER/my-app
   cd my-app
   ```

3. Install its dependencies:

   ```sh
   corepack enable
   pnpm install
   ```

   You should see `Done in …` at the end. The first time takes a few minutes.

4. Choose what your project will have:

   ```sh
   pnpm prometeo init
   ```

   A menu appears, `What will this project have?`, with five choices. Move with the arrow keys,
   select or unselect with the **space bar** and confirm with **Enter** (**Esc** leaves without
   touching anything). Select according to what you want:

   | You want                                   | Select                                           |
   | ------------------------------------------ | ------------------------------------------------ |
   | only a mobile app                          | **Mobile app**                                   |
   | only a web app                             | **Web app**                                      |
   | a mobile app and a web app, with a landing | **Mobile app**, **Web app** and **Landing page** |
   | only a landing page                        | **Landing page**                                 |
   | an app with its own audit log              | **Mobile app** or **Web app**, and **Audit Hub** |
   | a personal portfolio                       | **Portfolio**, alone                             |

   What each choice needs comes along: the mobile app brings the API and the pages the stores
   require (privacy and account deletion), and the web app brings the API. The line under the menu
   tells you what stays.

5. Type the project's name, in lowercase with hyphens (for example `my-app`), and press **Enter**.

6. Read the summary of what it will delete, type `y` and press **Enter**.

   You should see, after a minute or two (it installs, regenerates and formats), the line
   `The project is consistent.`

7. Save the result to your repository:

   ```sh
   git add -A
   git commit -m "chore: shape the project"
   git push
   ```

   You should see the commit pass its automatic checks and `git push` end without errors.

<!-- prometeo:end template -->
<!-- prometeo:begin api,audit -->

## Configure it

Once per project and computer. The `.env` files stay on your computer: they never go to GitHub.
First, the general settings (the values it comes with work):

```sh
cp .env.example .env
```

Then the file of each API of your project, with a secret of its own to sign the sessions: the
`node -e …` command prints 64 random letters and digits.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

**The API**: copy its file and create its secret.

```sh
cp apps/api/.env.example apps/api/.env
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Open `apps/api/.env` and paste that text right after `JWT_ACCESS_SECRET=`, on the same line and
without spaces.

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

**Audit Hub**: the same, with its file and another secret.

```sh
cp apps/audit-api/.env.example apps/audit-api/.env
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Open `apps/audit-api/.env` and paste that text right after `JWT_ACCESS_SECRET=`, on the same line
and without spaces.

<!-- prometeo:end audit -->
<!-- prometeo:begin mobile -->

**The mobile app**: copy its file, which already points to the API on your computer.

```sh
cp apps/mobile/.env.example apps/mobile/.env
```

<!-- prometeo:end mobile -->
<!-- prometeo:begin api,audit -->

## Create the databases

Once per project and computer, with Docker Desktop running. First, start the services: the
database, Redis and a test mailbox.

```sh
pnpm services:up
```

You should see each container end as `Healthy`. Then the tables and the test accounts of each API
of your project.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

**The API**:

```sh
pnpm db:migrate --app api
pnpm db:seed --app api
```

You should see `Seeded:` with `admin admin@example.com` and `member member@example.com`. Their
passwords are `admin-password` and `member-password`, and they only work on your computer.

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

**Audit Hub**:

```sh
pnpm db:migrate --app audit-api
pnpm db:seed --app audit-api
```

You should see `Seeded:` with four accounts, one per role (`admin@example.com` / `admin-password`
and three more), and the key of their second factor.

<!-- prometeo:end audit -->

## Start it

Start everything your project has with one command, and leave this terminal open:

```sh
pnpm dev
```

You should see each app's messages and, under them, a box with their addresses. `Ctrl+C` stops it
all. Open each address in the browser; this is what you should see:
<!-- prometeo:begin api -->

**The API**: `http://127.0.0.1:3070/api/docs` shows its documentation. The emails it sends (for
example, the password reset) land in the test mailbox, `http://localhost:8070`: nothing leaves your
computer.

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

**The web app**: `http://localhost:5170/app/`. Sign in with `member@example.com` /
`member-password`: you should see **Welcome, Member**. With `admin@example.com` / `admin-password`
you also see **Users** and **Invitations**.

<!-- prometeo:end web -->
<!-- prometeo:begin landing -->

**The landing**: `http://localhost:4370`, and in Spanish `http://localhost:4370/es/`.

<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

**Audit Hub**: the panel, `http://localhost:5171`. Sign in with `admin@example.com` /
`admin-password`; `pnpm dev:totp`, in another terminal, gives you the six-digit code. To see the
panel with data, run `pnpm dev:demo` once in another terminal while `pnpm dev` runs.

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

**The portfolio**: `http://localhost:4371`, and in Spanish `http://localhost:4371/es/`. It reloads
every time you save a change.

<!-- prometeo:end site -->
<!-- prometeo:begin mobile -->

### The mobile app, on your phone

With `pnpm dev` running and the phone connected over USB, in a **second terminal**:

1. Let the phone reach the API on your computer (repeat it every time you connect the phone):

   ```sh
   adb reverse tcp:3070 tcp:3070
   ```

2. Build the app and open it on the phone:

   ```sh
   pnpm android
   ```

   The first time takes 10 to 20 minutes and uses a lot of memory: close heavy programs first.
   After that there is no need to build again.

3. Check on the phone: **Welcome** opens → tap **Get started** → sign in with
   `member@example.com` / `member-password` → you should see **Hello, Member**.

On the following days, instead of `pnpm android`: `adb reverse tcp:3070 tcp:3070`, then
`pnpm start`, and open the app already installed on the phone. On a Mac, for iPhone: `pnpm ios`
instead of `pnpm android` (the iOS simulator needs no `adb reverse`).

<!-- prometeo:end mobile -->

## Check that everything is fine

Once now, with `pnpm dev` stopped (`Ctrl+C`):

```sh
pnpm verify
```

You should see it end without any error, after several minutes. It checks the formatting, lint,
types, tests, build and security: what GitHub checks on every change. If it passes here, your
computer is ready.

## Every day

To start, in the project's folder:
<!-- prometeo:begin api,audit -->

Open Docker Desktop first and wait until it says it is running.

<!-- prometeo:end api,audit -->

```sh
pnpm dev
```

To finish, `Ctrl+C` in the terminal of `pnpm dev`.
<!-- prometeo:begin api,audit -->

To stop the databases too: `pnpm db:down`. Their data stays for the next day.

<!-- prometeo:end api,audit -->

To save your changes: a branch, your commits and a pull request to `main`, as
[From a branch to main](manual.md#from-a-branch-to-main) explains.

## Make it yours

Everything that belongs to each project (the name, the texts, the emails, the brand) is marked
**REQUIERE CONFIGURACIÓN**. This command tells you where each one is:

```sh
git grep -n "REQUIERE CONFIGURACIÓN"
```

Replace each one with your project's. Then, to publish it (GitHub, servers, stores or your site),
follow the step-by-step guide from [Put it on GitHub](step-by-step.md#put-it-on-github).

## If something fails

The most common cases, and what to do:

| You see                                                         | Do                                                                                        |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `pnpm: command not found`                                       | `corepack enable` again (on Linux or macOS with `sudo`) and open a new terminal           |
| `node` shows a version older than 24                            | `nvm use 24` (or install Node.js 24) and open a new terminal                              |
| `pnpm prometeo` says `the working tree has uncommitted changes` | commit or discard your changes (`git status` lists them) and run it again                 |
| `address already in use` when `pnpm dev` starts                 | another program uses that port, often another project of this template: stop it, `Ctrl+C` |

Any other error is in [troubleshooting.md](troubleshooting.md), with its cause and its fix.
<!-- prometeo:begin api,audit -->

With databases:

| You see                                           | Do                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `port is already allocated` in `pnpm services:up` | another project has its databases running: in its folder, `pnpm db:down`. To run both at once, set other ports in the root `.env` (`DB_PORT=5471`, `REDIS_PORT=6471`, `MAILPIT_SMTP_PORT=1071`, `MAILPIT_UI_PORT=8071`) and the same numbers in the addresses of each API's `.env` |
| `Cannot connect to the Docker daemon`             | open Docker Desktop and wait until it says it is running                                                                                                                                                                                                                           |
| the API stops at boot and names a variable        | that variable is missing from that API's `.env`; it is almost always `JWT_ACCESS_SECRET` ([Configure it](#configure-it))                                                                                                                                                           |

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

With the mobile app:

| You see                                    | Do                                                                                |
| ------------------------------------------ | --------------------------------------------------------------------------------- |
| `adb devices` does not list the phone      | try another USB cable (a data one, not charge-only) and accept the phone's prompt |
| the app says "You seem to be offline"      | `pnpm dev` running, and `adb reverse tcp:3070 tcp:3070` again                     |
| `SDK location not found`                   | `ANDROID_HOME` is missing: set it and open a new terminal                         |
| `A restricted method in java.lang.System…` | `JAVA_HOME` does not point to JDK 17                                              |
| the computer runs out of memory building   | close the browser and heavy programs, and run `pnpm android` again                |

<!-- prometeo:end mobile -->
