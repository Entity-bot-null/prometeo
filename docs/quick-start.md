# Quick start

How to get your project running on your computer, step by step and in order.

- Each step says what to do and gives the commands ready to copy.
- Type the commands in a terminal, inside the project's folder. On Windows, use **Git Bash**.
- **Result** says what you should see. If you see something else, go to
  [If something fails](#if-something-fails).

For more detail: the [step-by-step guide](step-by-step.md), which goes on to production, and the
[manual](manual.md), with every command.
<!-- prometeo:begin template -->

> **You are in the template.** This guide shows the steps of every app: do only those of what you
> choose in [step 2](#step-2-get-the-code). When you create your project, the guide keeps only its
> own.

<!-- prometeo:end template -->

## Step 1. Install the tools

Only the first time on each computer. After installing each one, open a new terminal and check that
it answers.

**Git.** Download it from https://git-scm.com (on Windows it brings Git Bash).

```sh
git --version
```

Result: a version number.

**Node.js 24.** Download the 24 LTS version from https://nodejs.org.

```sh
node --version
```

Result: `v24.15.0` or a higher number.

**pnpm.** It comes with Node.js; it only needs turning on. On Linux or macOS, if it gives a
permissions error, put `sudo` in front.

```sh
corepack enable
```

**GitHub CLI.** Download it from https://cli.github.com, then sign in with your account.

```sh
gh auth login
```

Result: at the end, `Logged in as` and your user.

**VS Code** (optional). Download it from https://code.visualstudio.com: when you open the project
it offers its extensions.
<!-- prometeo:begin api,audit -->

**Docker**, for the databases. Install Docker Desktop from https://www.docker.com (on Linux, Docker
Engine with Compose). Open it and wait until it says it is running.

```sh
docker compose version
```

Result: `Docker Compose version v2…`.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

### For the mobile app (Android)

**Android Studio.** Download it from https://developer.android.com/studio. Open it once and accept
the standard setup: it installs the Android SDK.

**JDK 17.** Download Temurin 17 from https://adoptium.net. It has to be version 17.

**The environment variables.** On Linux, add these lines at the end of `~/.bashrc` (on macOS, of
`~/.zshrc`, with `$HOME/Library/Android/sdk` as `ANDROID_HOME`), change the JDK path to yours and
open a new terminal. On Windows, create the same variables in **System settings → Environment
variables**.

```sh
export ANDROID_HOME="$HOME/Android/Sdk"
export JAVA_HOME="/path/to/jdk-17"
export PATH="$ANDROID_HOME/platform-tools:$PATH"
```

**Your phone.** Turn on USB debugging: **Settings → About phone**, tap **Build number** seven times;
then **Settings → System → Developer options → USB debugging**. Connect it by USB and accept the
"Allow USB debugging?" prompt on it.

```sh
adb devices
java -version
```

Result: your phone appears with the word `device` next to it, and Java says `17`.

<!-- prometeo:end mobile -->

## Step 2. Get the code

Once per project and computer.
<!-- prometeo:begin template -->

**Create your repository.** On GitHub, open the template's repository and press **Use this template
→ Create a new repository**. Give it a name (for example `my-app`), choose private or public and
press **Create repository**.

<!-- prometeo:end template -->

**Download it.** Change `YOUR_USER/my-app` to your GitHub user and the repository's name.

```sh
gh repo clone YOUR_USER/my-app
cd my-app
```

**Install its dependencies.** The first time takes a few minutes.

```sh
pnpm install
```

Result: at the end, `Done in …`.
<!-- prometeo:begin template -->

**Choose what your project will have.**

```sh
pnpm prometeo init
```

A menu appears, `What will this project have?`, with five options:

- Move with the **arrow keys**.
- Select or unselect with the **space bar**.
- Confirm with **Enter**. **Esc** leaves without touching anything.

What to select for what you want:

- A mobile app only: **Mobile app**.
- A web app only: **Web app**.
- A mobile and a web app, with a presentation page: **Mobile app**, **Web app** and **Landing
  page**.
- A presentation page only: **Landing page**.
- An app with its own audit log: **Mobile app** or **Web app**, and **Audit Hub**.
- A personal portfolio: **Portfolio**, on its own.

What each option needs comes with it: the mobile app brings the API and the pages the stores
require, and the web app brings the API. Then:

1. Type the project's name, in lowercase with hyphens (for example `my-app`), and press **Enter**.
2. Read the summary of what it will delete, type `y` and press **Enter**.

Result: after a minute or two, `The project is consistent.`

**Save it on GitHub.**

```sh
git add -A
git commit -m "chore: shape the project"
git push
```

Result: the commit passes its checks and `git push` finishes without errors.

<!-- prometeo:end template -->

## Step 3. Prepare and start it

The first time on each computer, follow the sections in order.
<!-- prometeo:begin api,audit -->

### The configuration and the databases

With Docker Desktop open, copy the general configuration and start the services (the database,
Redis and a test mailbox):

```sh
cp .env.example .env
pnpm services:up
```

Result: each container ends in `Healthy`.

<!-- prometeo:end api,audit -->
<!-- prometeo:begin api -->

### The API

Create its configuration with a new secret, then its tables and its test accounts:

```sh
cp apps/api/.env.example apps/api/.env
node -e "const fs=require('fs'),f='apps/api/.env';fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace(/^JWT_ACCESS_SECRET=$/m,'JWT_ACCESS_SECRET='+require('crypto').randomBytes(32).toString('hex')))"
pnpm db:migrate --app api
pnpm db:seed --app api
```

Result: at the end, `Seeded:` with `admin admin@example.com` and `member member@example.com`.

Their passwords are `admin-password` and `member-password`, and they only work on your computer.

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

### Audit Hub

The same, with its configuration, its secret and its database:

```sh
cp apps/audit-api/.env.example apps/audit-api/.env
node -e "const fs=require('fs'),f='apps/audit-api/.env';fs.writeFileSync(f,fs.readFileSync(f,'utf8').replace(/^JWT_ACCESS_SECRET=$/m,'JWT_ACCESS_SECRET='+require('crypto').randomBytes(32).toString('hex')))"
pnpm db:migrate --app audit-api
pnpm db:seed --app audit-api
```

Result: at the end, `Seeded:` with four accounts, one per role (`admin@example.com` /
`admin-password` and three more).

<!-- prometeo:end audit -->
<!-- prometeo:begin mobile -->

### The mobile app

Copy its configuration; it already points at your computer's API:

```sh
cp apps/mobile/.env.example apps/mobile/.env
```

<!-- prometeo:end mobile -->

### Start everything

With one command. Leave this terminal open while you work:

```sh
pnpm dev
```

Result: each app's messages and, below them, a box with their addresses. `Ctrl+C` stops it all.

## Step 4. Open it

With `pnpm dev` running, open each address in the browser.
<!-- prometeo:begin api -->

### The API

- Its documentation: http://127.0.0.1:3070/api/docs
- The emails it sends arrive in a test mailbox: http://localhost:8070 (nothing leaves your
  computer).

<!-- prometeo:end api -->
<!-- prometeo:begin web -->

### The web app

- Open it: http://localhost:5170/app/
- Sign in with `member@example.com` and the password `member-password`.
- Result: **Welcome, Member**. With `admin@example.com` and `admin-password` you also see **Users**
  and **Invitations**.

<!-- prometeo:end web -->
<!-- prometeo:begin landing -->

### The landing

- In English: http://localhost:4370
- In Spanish: http://localhost:4370/es/

<!-- prometeo:end landing -->
<!-- prometeo:begin audit -->

### Audit Hub

- The panel: http://localhost:5171
- Sign in with `admin@example.com` and the password `admin-password`.
- The six-digit code comes from this command, in another terminal:

```sh
pnpm dev:totp
```

To see the panel with sample data, run once, in another terminal and with `pnpm dev` running:

```sh
pnpm dev:demo
```

<!-- prometeo:end audit -->
<!-- prometeo:begin site -->

### The portfolio

- In English: http://localhost:4371
- In Spanish: http://localhost:4371/es/
- It reloads on its own every time you save a change.

<!-- prometeo:end site -->
<!-- prometeo:begin mobile -->

### The mobile app, on your phone

With `pnpm dev` running and the phone connected by USB, open a **second terminal**. First, let the
phone reach your computer's API (repeat it every time you connect the phone):

```sh
adb reverse tcp:3070 tcp:3070
```

Then build the app and open it on the phone. The first time takes 10 to 20 minutes and uses a lot of
memory: close heavy programs first.

```sh
pnpm android
```

Result: **Welcome** opens on the phone. Tap **Get started**, sign in with `member@example.com` and
`member-password`, and you will see **Hello, Member**.

On a Mac, for iPhone, use `pnpm ios` instead of `pnpm android` (the simulator does not need
`adb reverse`).

<!-- prometeo:end mobile -->

## Step 5. Check that everything is right

Once now. Stop `pnpm dev` with `Ctrl+C` and run:

```sh
pnpm verify
```

Result: after several minutes, it finishes without any error. It checks the formatting, lint, types,
tests, build and security, the same checks GitHub runs on every change. If it passes here, your
computer is ready.

## Step 6. Every day

**To start**, in the project's folder:
<!-- prometeo:begin api,audit -->

Open Docker Desktop first and wait until it says it is running.

<!-- prometeo:end api,audit -->

```sh
pnpm dev
```

That starts everything that opens in the browser.
<!-- prometeo:begin mobile -->

For the app on the phone, in another terminal (it no longer needs building):

```sh
adb reverse tcp:3070 tcp:3070
pnpm start
```

Then open the app already installed on the phone.

<!-- prometeo:end mobile -->

**To finish**, press `Ctrl+C` in each terminal.
<!-- prometeo:begin api,audit -->

To turn off the databases too (their data is kept for the next day):

```sh
pnpm db:down
```

<!-- prometeo:end api,audit -->

**To save your changes**: a branch, your commits and a pull request to `main`, as
[From a branch to main](manual.md#from-a-branch-to-main) explains.

## Step 7. Make it yours

Everything that belongs to each project (the name, the texts, the emails, the brand) is marked
**REQUIERE CONFIGURACIÓN**. This command tells you where each one is:

```sh
git grep -n "REQUIERE CONFIGURACIÓN"
```

Change each one to your project's. To publish it later (GitHub, servers, stores or your site),
follow the step-by-step guide from [Put it on GitHub](step-by-step.md#put-it-on-github).

## If something fails

**`pnpm: command not found`.** Turn it on again (on Linux or macOS, with `sudo` in front if needed)
and open a new terminal:

```sh
corepack enable
```

**`node --version` shows a version older than 24.** Install Node.js 24 or, if you use nvm:

```sh
nvm install 24
nvm use 24
```

**`pnpm prometeo` says `the working tree has uncommitted changes`.** You have unsaved changes. Look
at them, save them with a commit or discard them, and run it again:

```sh
git status
```

**`address already in use` when starting `pnpm dev`.** Another program uses that port, often
another project created from this template. Stop that other project with `Ctrl+C` in its terminal.
<!-- prometeo:begin api,audit -->

**`port is already allocated` in `pnpm services:up`.** Another project has its databases running.
Go to its folder and turn them off:

```sh
pnpm db:down
```

If you need both projects at once, set other ports in the `.env` at this project's root
(`DB_PORT=5471`, `REDIS_PORT=6471`, `MAILPIT_SMTP_PORT=1071`, `MAILPIT_UI_PORT=8071`) and the same
numbers in the addresses of each API's `.env`.

**`Cannot connect to the Docker daemon`.** Open Docker Desktop and wait until it says it is running.

**The API stops at start-up and names a variable.** That variable is missing from that API's `.env`.
It is almost always `JWT_ACCESS_SECRET`: repeat its section of
[step 3](#step-3-prepare-and-start-it).

<!-- prometeo:end api,audit -->
<!-- prometeo:begin mobile -->

**`adb devices` does not show the phone.** Try another USB cable (a data cable, not a charging-only
one) and accept the prompt on the phone.

**The app says "You seem to be offline".** Check that `pnpm dev` is running and repeat:

```sh
adb reverse tcp:3070 tcp:3070
```

**`SDK location not found`.** `ANDROID_HOME` is missing: check the environment variables of
[step 1](#step-1-install-the-tools) and open a new terminal.

**`A restricted method in java.lang.System`.** `JAVA_HOME` does not point at JDK 17.

**The computer runs out of memory while building.** Close the browser and heavy programs, and run
`pnpm android` again.

<!-- prometeo:end mobile -->

Any other error is in [troubleshooting.md](troubleshooting.md), with its cause and its fix.
