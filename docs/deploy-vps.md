# Deploying to a Linux server (reference target)

One ready-made deployment target for a platform's server side: a Linux server (a VPS or a
dedicated machine) running Docker, with Redis and PostgreSQL on the same server, or a managed
PostgreSQL instead. It is the simplest setup that keeps every rule of
[ci-cd.md](ci-cd.md#deployment): images built once per commit and deployed by digest, migrations
before the rollout, the smoke test after it, and an automatic rollback.
<!-- prometeo:begin api,audit -->

For a container platform (Kubernetes, ECS, Cloud Run, Render, Fly.io…), implement the generic
`release` job of `.github/workflows/deploy-server.yml` instead, following the same steps.

<!-- prometeo:end api,audit -->

A platform deploys to a server of its own: its folder of server files, its workflow, its GitHub
environments, its images, its database.
<!-- prometeo:begin api -->

**The product** (the API and the public web image): the files of `deploy/vps`, at `/srv/app` on
the server (compose project `app`); the **Deploy** workflow (`deploy.yml`), to the environments
`staging` and `production`, with the repository variable `DEPLOY_TARGET=vps`; the images `api`,
`api-migrate` and `web`; the database `app`. Its web server is the service `web` (the public web
image, `deploy/web-image`), configured by `web.env`. The examples on this page use its domain,
`app.example.com`.
<!-- prometeo:end api -->
<!-- prometeo:begin mobile -->

The mobile app itself ships through EAS and the stores ([releases.md](releases.md)); its
production variant talks to this server's API, and its links point at this server's domain.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

**Audit Hub** (its API and its panel), an independent platform on a server of its own: the files
of `deploy/audit-vps`, at `/srv/audit-hub` on the server (compose project `audit-hub`); the
**Deploy Audit Hub** workflow (`deploy-audit.yml`), to the environments `audit-staging` and
`audit-production`, with the repository variable `AUDIT_DEPLOY_TARGET=vps` (or `DEPLOY_TARGET`
when it is unset); the images `audit-api`, `audit-api-migrate` and `audit-panel`; the database
`audit`. Its web server is the service `panel` (the panel's image, `apps/audit-panel/Dockerfile`),
configured by `panel.env`. Its own host name is `audit.example.com` in the examples of its files;
read it wherever this page says `app.example.com`. What only Audit Hub needs:
[Audit Hub's server](#audit-hubs-server).
<!-- prometeo:end audit -->

The rest of this page applies to every platform: **the deployment's folder** and **the web
server** are the platform's (above), and the commands on the server run in that folder, as the
user `deploy`.
<!-- prometeo:begin api -->

The step-by-step setup of the product's server, with what to check after each step, is in
[step-by-step.md](step-by-step.md#phase-7-the-server-the-api-and-the-public-site) (Spanish:
[step-by-step.es.md](step-by-step.es.md)).
<!-- prometeo:end api -->

This page describes the pieces and the operations. On DigitalOcean, Terraform can set up sections
2 to 5 instead (the server, its firewalls, Docker, the deploy user, a managed database and its
roles), and the same server results:
[Provision with Terraform (DigitalOcean)](#provision-with-terraform-digitalocean).

- [How it works](#how-it-works)
- [The files](#the-files)
- [1. What you need](#1-what-you-need)
- [2. Create the server](#2-create-the-server)
- [3. Install Docker and close the firewall](#3-install-docker-and-close-the-firewall)
- [4. The deploy user and its SSH key](#4-the-deploy-user-and-its-ssh-key)
- [5. The database](#5-the-database)
- [6. The files on the server](#6-the-files-on-the-server)
- [7. GitHub settings](#7-github-settings)
- [8. The first deployment](#8-the-first-deployment)
- [9. Create the first administrator](#9-create-the-first-administrator)
- [Provision with Terraform (DigitalOcean)](#provision-with-terraform-digitalocean)
- [Operations](#operations)

## How it works

One server runs the platform behind Caddy, which terminates TLS and forwards every request to the
web server.
<!-- prometeo:begin api -->

```
browser, phone ──HTTPS──▶ Caddy (TLS, HSTS) ──▶ web (nginx) ──────────▶ api ──────▶ Redis and PostgreSQL
                          ports 80/443          the public web image;    edge and    (db profile, with its
                                                /api forwarded;          data        nightly backup);
                                                edge network only        networks    data network only
```

The public web image serves whichever of the project's apps it holds, on one origin, and forwards
`/api` to the API.
<!-- prometeo:end api -->
<!-- prometeo:begin landing -->

The landing is at `/` (English) and `/es/` (Spanish).
<!-- prometeo:end landing -->
<!-- prometeo:begin web -->

The web app is at `/app/`; the links the API emails (`/app/<screen>#token=…`) open there.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

The files that let the phones open `/app/*` links in the mobile app are at `/.well-known/`;
without the web app, `/app/*` answers the landing's open-in-app page.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

```
browser, connected app ──HTTPS──▶ Caddy (TLS, HSTS) ──▶ panel (nginx) ─────────▶ api ──────▶ Redis and PostgreSQL
                                  ports 80/443          / the panel,             edge and    (db profile, with its
                                                        /api forwarded: the      data        nightly backup);
                                                        panel's calls and the    networks    data network only
                                                        connected applications'
                                                        events; edge network only
```

<!-- prometeo:end audit -->

Two Docker networks: `edge` joins Caddy, the web server and the API; `data`, internal, joins the
API and the migration job to Redis and PostgreSQL, and reaches nothing outside the server. Only
Caddy publishes ports. Without the `db` profile, PostgreSQL is a managed one outside the server,
reached through `edge`.

The platform's deploy workflow, with its target variable set to `vps`
([7. GitHub settings](#7-github-settings)), runs the reusable `deploy-server.yml`:

1. resolves the ref to a commit on `main` and re-runs every gate on it (as for any target);
2. **publish**: builds the platform's three images (the API, its migration job, the web server),
   pushes them to `ghcr.io` as `<IMAGE_PREFIX>/<image>:<sha>`, scans each digest it pushed with
   Trivy and records it in the run (the artifacts `image-<image>-<sha>`, listed in the run's
   summary); when an earlier deployment of that commit recorded its images (staging, before
   production), it reuses those digests instead of building, and scans them again: an advisory
   published since staging stops production too. Digests never come from the tag, which any
   workflow of the repository with `packages: write` can push
   ([ci-cd.md](ci-cd.md#deployment)). A record lasts 90 days (or the repository's shorter artifact
   retention); a commit deployed after that is built again;
3. **release-vps**, in the protected environment: checks that the server's copy of the deployment
   files is this release's (it stops otherwise, before changing anything,
   [Update the server files](#update-the-server-files)), takes the three digests this run
   recorded, connects to the server over SSH and runs `deploy.sh`, which
   - stops at once if another `deploy.sh` or `rollback.sh` is running on the server (a person's,
     say): two at once would move the release pointers under each other,
   - pulls the images by digest with the run's short-lived token (then logs out: the server keeps
     no registry credential); Docker refuses content whose digest is not the one asked for,
   - starts the data services, or leaves them running as they are: Redis, and with the `db` profile
     PostgreSQL and its nightly backup; it waits until Redis and PostgreSQL are healthy, and a new
     pinned image of one (a Dependabot update) restarts it here, before the migration,
   - runs the migration (the migration image, with the migrator role) and stops there if it
     fails, the running release untouched,
   - starts the new API and web server, waits until both are healthy and the API is ready,
   - on success records it in `release.env` (the release it replaced moves to
     `release.previous.env`, the rollback target; redeploying the running release keeps the
     rollback target as it was and leaves `release.redeployed`); on failure starts the release
     that was running again, by itself, and checks that it is ready;
4. runs the platform's smoke test against the public URL (`scripts/smoke-test.mjs`); if it fails,
   runs `rollback.sh` on the server, which fails in turn when the release it puts back is not
   ready. After a redeployment of the running release there is nothing earlier to go back to:
   `rollback.sh` changes nothing (exit 2) and the job says so, rather than start the older release
   recorded before it.

The same files as the web template's, whose deployment was tested end to end on Docker (a local
registry and PostgreSQL standing in for GHCR and the managed database): first deployment, migration
with the two roles, HTTPS and HSTS, the smoke test, the client address through Caddy, the first
administrator, a second release, `rollback.sh`, a broken release rolled back automatically, a
failed migration (the running release untouched), two deployments at once (the second refused) and
a registry serving content that does not match its digest (the pull refused); with the database on
the server too: its roles created at the first start, Redis's ACL user, the nightly backup and a
restore of it ([disaster-recovery.md](disaster-recovery.md#the-servers-own-database)), and a
deployment on a managed database instead. Here, in CI:

- `scripts/deploy-vps.test.mjs` runs both scripts of each deployment folder the project holds
  against a stand-in for Docker, and checks the server's files against the apps they configure:
  `api.env` and `migrate.env` name only variables the API declares, the web server's settings file
  only what its image reads, the `Caddyfile` forwards every path without a redirect, and the web
  server gets the API, its settings, `realip.conf` and a writable `/tmp`;
- `pnpm iac:check` runs each deployment's `db-init.sh` on PostgreSQL;
- DAST (`dast.yml`) builds each platform's production images and scans the stack they make.

Nothing in the repository or in GitHub holds a database or Redis password or a JWT secret: they live
in files on the server, readable by the deploy user only.
<!-- prometeo:begin audit -->

Nor Audit Hub's keys (`AUDIT_SECRETS_KEY`, `AUDIT_INTEGRITY_KEY`): they live in its `api.env`
and in your secret store ([Audit Hub's server](#audit-hubs-server)).
<!-- prometeo:end audit -->
<!-- prometeo:begin mobile -->

The browser suite also runs the public web image itself, for the mobile app's links and their
files (`e2e/landing/app-links.e2e.ts`).
<!-- prometeo:end mobile -->

## The files

The deployment's folder in the repository, copied to the deployment's folder on the server:

| File                   | What it is                                                                                                                                                                                 | Committed        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------- |
| `compose.yaml`         | the services: `proxy` (Caddy), the web server, `api`, `migrate` (once per deployment), `redis`; `db` and `backup` with the `db` profile                                                    | yes              |
| `Caddyfile`            | TLS for `APP_DOMAIN`, HSTS, compression, every path forwarded to the web server as it came (no redirect)                                                                                   | yes              |
| `realip.conf`          | mounted into the web server: the client address comes from Caddy, not from the connection                                                                                                  | yes              |
| `deploy.sh`            | one deployment (the steps above)                                                                                                                                                           | yes              |
| `rollback.sh`          | back to the previous release, without the registry                                                                                                                                         | yes              |
| `db-init.sh`           | creates the platform's database and its roles at PostgreSQL's first start, on an empty volume (`db` profile)                                                                               | yes              |
| `backup.sh`            | the nightly backup (`db` profile), and one at once with `now`                                                                                                                              | yes              |
| `*.env.example`        | the settings to fill in                                                                                                                                                                    | yes              |
| `server.env`           | `APP_DOMAIN`, `COMPOSE_PROFILES=db` (the database on this server), optional `BACKUP_KEEP_DAYS` and `BACKUP_AT`                                                                             | no (server only) |
| `api.env`              | `DATABASE_URL` (runtime role), `REDIS_URL`, `JWT_ACCESS_SECRET`, `APP_ENVIRONMENT`, `APP_ORIGIN`, optional `MAIL_SMTP_URL`, `MAIL_FROM`, `SENTRY_DSN`; the platform's own settings (below) | no (server only) |
| `migrate.env`          | `DATABASE_URL` (migrator role)                                                                                                                                                             | no (server only) |
| `redis.env`            | `REDIS_PASSWORD`, the password of Redis's one user                                                                                                                                         | no (server only) |
| `db.env`               | the superuser's password and the three roles' (`db` profile)                                                                                                                               | no (server only) |
| `backup.env`           | `PGPASSWORD`, the backup role's (`db` profile)                                                                                                                                             | no (server only) |
| `release.env`          | the digests and release running now (written by `deploy.sh`)                                                                                                                               | no (server only) |
| `release.previous.env` | the release before it                                                                                                                                                                      | no (server only) |
| `release.redeployed`   | present when the last successful deployment redeployed the running release: `rollback.sh` then refuses, unless `--previous`                                                                | no (server only) |
| `.deploy.lock`         | held by `deploy.sh` or `rollback.sh` while it runs: one at a time                                                                                                                          | no (server only) |

Why `realip.conf`: the web server replaces `X-Forwarded-For` with the address that connected to it
(so a client cannot choose its own address). Behind Caddy that address would be Caddy's, and the
API's per-IP rate limits and logs would see every user as one. The mounted file makes nginx take
the address from Caddy, and only from Caddy's network (the `edge` subnet of `compose.yaml`).
<!-- prometeo:begin api -->

The product's own: `web.env`, the public web image's settings (not secret: they end up in public
files; its `APP_ORIGIN` comes from `APP_DOMAIN`, its `API_UPSTREAM` from `compose.yaml`), and in
`api.env` public sign-up (`SIGN_UP_ENABLED`, optional).
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

With the web app, `web.env` holds its runtime settings (`APP_ENVIRONMENT`, `WEB_SENTRY_DSN`,
`WEB_SENTRY_SAMPLE_RATE`, `WEB_VITALS_SAMPLE_RATE`), which every browser reads from
`/app/app-config.json`.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

With the mobile app, `web.env` holds the app's identity, for the files that let the phones open its
links (`APPLE_TEAM_ID`, `IOS_BUNDLE_ID`, `ANDROID_PACKAGE`, `ANDROID_SHA256_CERT_FINGERPRINTS`), and
`api.env` the oldest app versions the API serves (`MOBILE_MIN_VERSION_IOS`,
`MOBILE_MIN_VERSION_ANDROID`) and push notifications (`PUSH_ENABLED`, `EXPO_ACCESS_TOKEN`).
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

Audit Hub's own: `panel.env`, the panel image's settings (public: served to every browser as
`/app-config.json`: `APP_ENVIRONMENT`, `WEB_SENTRY_DSN`, `WEB_SENTRY_SAMPLE_RATE`,
`WEB_VITALS_SAMPLE_RATE`); in `api.env` its keys (`AUDIT_SECRETS_KEY`, `AUDIT_INTEGRITY_KEY`), the
optional alert webhooks (`AUDIT_SLACK_WEBHOOK_URL`, `AUDIT_TEAMS_WEBHOOK_URL`) and IP geolocation
(`GEOIP_*`); and `geoip/`, next to `compose.yaml`, for the optional `.mmdb` files, mounted
read-only into the API.
<!-- prometeo:end audit -->

## 1. What you need

| Item                                                                                                                                     | Example                                  |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| A server per environment, Ubuntu 24.04 LTS, public IPv4, at least 2 vCPU and 4 GB RAM, disk for the database and a week of its backups   | staging and production                   |
| A domain per environment, its DNS editable                                                                                               | `staging.example.com`, `app.example.com` |
| Optional: a managed PostgreSQL per environment (16 or newer), with automated backups and point-in-time recovery, instead of the server's | the cloud provider's                     |
| The GitHub repository, with the CI passing                                                                                               |                                          |

**Which database.** On the server, the default: nothing more to pay for or to run, and a nightly
backup kept on the server for a week; up to a day of data can be lost, and the copy off the server
is yours to set up ([Backups](#backups)). A managed PostgreSQL: point-in-time recovery (minutes of
data at most), backups away from the server, upgrades by the provider; it costs extra, and Terraform
sets it up on DigitalOcean. Redis runs on the server either way.
<!-- prometeo:begin mobile -->

**The mobile app's link domain.** The production domain is the app's link domain (`APP.linkDomain`
in `apps/mobile/app.config.ts`, one for every variant): the links the production API emails and the
files that let the phones claim them live there. Another environment's links open in the browser.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

**Audit Hub's domain** is its own host name, never the product's: the two platforms share no
origin.
<!-- prometeo:end audit -->

## 2. Create the server

In the provider's console: Ubuntu 24.04 LTS, your SSH public key for the first login, a firewall
(if the provider has one) allowing TCP 22, 80, 443 and UDP 443. Then the DNS: an `A` record from
the domain to the server's IPv4 address, and no `AAAA` record. The deployment serves IPv4 only:
its Docker network (`compose.yaml`) has no IPv6, so Docker would hand every IPv6 visitor to Caddy
from one internal address, and the API's per-IP rate limits would count them all as one client.
Check from your machine:

```
nslookup app.example.com          # the server's address
ssh root@app.example.com          # or the provider's default user
```

## 3. Install Docker and close the firewall

On the server, Docker Engine from Docker's own repository (the official procedure):

```
sudo apt-get update
sudo apt-get install -y ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
docker --version && docker compose version
```

Firewall and automatic security updates:

```
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 443/udp
sudo ufw --force enable
sudo apt-get install -y unattended-upgrades
sudo dpkg-reconfigure --priority=low unattended-upgrades
```

`--force` skips `ufw`'s confirmation prompt, which would otherwise take the next pasted line as its
answer and leave the firewall off; OpenSSH is allowed first, so the current session stays open.
Docker publishes container ports around `ufw`: only `proxy` publishes any (80 and 443), so nothing
else is reachable from outside.

## 4. The deploy user and its SSH key

A user that may run Docker and nothing else is needed for the workflow. Membership of the `docker`
group is equivalent to root on that machine: the key below belongs only in the GitHub environment.

```
sudo adduser --disabled-password --gecos "" deploy
sudo usermod -aG docker deploy
sudo install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
```

Then the deployment's folder, owned by that user:
<!-- prometeo:begin api -->

```
sudo install -d -m 755 -o deploy -g deploy /srv/app
```

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

```
sudo install -d -m 755 -o deploy -g deploy /srv/audit-hub
```

<!-- prometeo:end audit -->

On **your machine**, a key pair for the workflow, one per environment, without a passphrase (the
workflow cannot type one):

```
ssh-keygen -t ed25519 -N "" -C "github-deploy-production" -f deploy_production
```

Copy the public key to the server, then check the login and the server's host key:

```
scp deploy_production.pub <you>@app.example.com:/tmp/deploy.pub
ssh <you>@app.example.com 'sudo install -m 600 -o deploy -g deploy /tmp/deploy.pub /home/deploy/.ssh/authorized_keys && rm /tmp/deploy.pub'
ssh -i deploy_production deploy@app.example.com 'docker ps'      # an empty list
ssh-keyscan -t ed25519 app.example.com > known_hosts_production
```

Compare the key in `known_hosts_production` with the one the provider's console shows for the
server (or `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` on the server): this is what stops
the workflow from talking to an impostor.

## 5. The database

Choose, per environment, where PostgreSQL runs ([section 1](#1-what-you-need) compares the two): on
this server, the default, or a managed one. Redis runs on the server in both cases
([section 6](#6-the-files-on-the-server)). Why:
[ADR 0009](adr/0009-postgresql-and-redis-on-the-server.md).

### On this server

Nothing to create by hand. With `COMPOSE_PROFILES=db` in `server.env` (section 6), `compose.yaml`
runs PostgreSQL 18 (`db`) and its nightly backup (`backup`), and `deploy.sh` starts them before the
migration. At its first start, on an empty volume, `db-init.sh` creates the platform's database
and three roles, with the passwords of `db.env`:

| Role           | Can                                                                   | Used by                           |
| -------------- | --------------------------------------------------------------------- | --------------------------------- |
| `app_migrator` | owns the database and its schema                                      | the migration job (`migrate.env`) |
| `app_runtime`  | reads and writes data, never changes the schema; 50 connections       | the API (`api.env`)               |
| `app_backup`   | reads every table (`pg_read_all_data`), writes nothing; 2 connections | the nightly backup (`backup.env`) |

No application uses the superuser, `postgres`. PostgreSQL is on the internal network `data` only:
never published, reached by the API, the migration job and the backup, each with its own password
(`scram-sha-256`). The data lives in the compose volume `db_data`, the backups in `db_backups`
(Docker prefixes both with the compose project's name: `docker volume ls`;
[Backups](#backups)). In CI, `pnpm iac:check` runs each deployment's `db-init.sh` on the same
PostgreSQL image and checks what it leaves ([ci-cd.md](ci-cd.md#infrastructure-as-code)).
<!-- prometeo:begin audit -->

On Audit Hub's server the roles have the same names (its migrations name `app_runtime`), and its
migrations then take `UPDATE` and `DELETE` on the audit log back from `app_runtime`: the log is
append-only
([ADR 0007](audit/adr/0007-make-audit-tables-append-only-with-retention-in-the-database.md)).
<!-- prometeo:end audit -->

`db-init.sh` runs once: PostgreSQL's image skips it when the volume already holds a database. A
password changed later in `db.env` must be changed in PostgreSQL too
([Change a setting or a secret](#change-a-setting-or-a-secret)). If it stops at the first start (a
password it refuses), the volume keeps a server without the platform's database:
[troubleshooting.md](troubleshooting.md#deployment-and-operations) says how to start again.

### A managed PostgreSQL

Leave `COMPOSE_PROFILES` out of `server.env` (section 6): `db` and `backup` do not run, `db.env` and
`backup.env` are not needed, and the backups are the provider's. Create the PostgreSQL instance in
the provider's console (same region as the server, automated backups and point-in-time recovery on,
deletion protection on where the provider has it, access limited to the server's address or a
private network). Then, connected as the provider's administrator (`psql` with the connection string
the console gives), the migrator, the platform's database it owns, and the runtime role:
<!-- prometeo:begin api -->

```sql
CREATE ROLE app_migrator LOGIN PASSWORD '<password 1>';
GRANT app_migrator TO CURRENT_USER;
CREATE DATABASE app OWNER app_migrator;
CREATE ROLE app_runtime LOGIN PASSWORD '<password 2>' CONNECTION LIMIT 50;
```

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

```sql
CREATE ROLE app_migrator LOGIN PASSWORD '<password 1>';
GRANT app_migrator TO CURRENT_USER;
CREATE DATABASE audit OWNER app_migrator;
CREATE ROLE app_runtime LOGIN PASSWORD '<password 2>' CONNECTION LIMIT 50;
```

<!-- prometeo:end audit -->

The `GRANT` is needed from PostgreSQL 16: an administrator that is not a superuser (a managed
service's never is) may give a database only to a role it is a member of. Without it,
`CREATE DATABASE` fails with `must be able to SET ROLE "app_migrator"`.

Then connected **as `app_migrator`** to that database, the runtime role's rights
([disaster-recovery.md](disaster-recovery.md#backup-strategy)):
<!-- prometeo:begin api -->

```sql
GRANT CONNECT ON DATABASE app TO app_runtime;
```

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

```sql
GRANT CONNECT ON DATABASE audit TO app_runtime;
```

<!-- prometeo:end audit -->

```sql
GRANT USAGE ON SCHEMA public TO app_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO app_runtime;
```

Generate each password with `openssl rand -hex 24`. The migrator owns the schema and is used only by
the migration job; the API connects as `app_runtime`, which can read and write data but cannot
change the schema, nor the migration history: a migration takes its rights on `_prisma_migrations`
back at the first deployment. Running these statements again after a deployment (a new database, a
restore) gives those rights back: follow them with
`REVOKE ALL ON TABLE _prisma_migrations FROM app_runtime;`.

## 6. The files on the server

From the repository, on your machine:
<!-- prometeo:begin api -->

```
scp deploy/vps/* deploy@app.example.com:/srv/app/
```

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

```
scp deploy/audit-vps/* deploy@audit.example.com:/srv/audit-hub/
```

<!-- prometeo:end audit -->

On the server, as `deploy`, in the deployment's folder, each settings file from its example:

```
chmod 755 deploy.sh rollback.sh db-init.sh backup.sh
for example in *.env.example; do cp "$example" "${example%.example}"; done
chmod 600 *.env
```

With a managed database, delete `db.env` and `backup.env` again (`rm db.env backup.env`): nothing
reads them.

Then the secrets, generated on the server and written where each one is needed: the four database
passwords into `db.env`, the backup's into `backup.env`, Redis's into `redis.env`, and the same
values into the URLs of `api.env` and `migrate.env`, which carry them as placeholders
(`<APP_RUNTIME_PASSWORD>`, `<REDIS_PASSWORD>`, `<APP_MIGRATOR_PASSWORD>`). They never appear on a
command line or in the shell history:

```
migrator=$(openssl rand -hex 24) runtime=$(openssl rand -hex 24) backup=$(openssl rand -hex 24) redis=$(openssl rand -hex 24)
sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(openssl rand -hex 24)|; s|^APP_MIGRATOR_PASSWORD=.*|APP_MIGRATOR_PASSWORD=$migrator|; s|^APP_RUNTIME_PASSWORD=.*|APP_RUNTIME_PASSWORD=$runtime|; s|^APP_BACKUP_PASSWORD=.*|APP_BACKUP_PASSWORD=$backup|" db.env
sed -i "s|^PGPASSWORD=.*|PGPASSWORD=$backup|" backup.env
sed -i "s|^REDIS_PASSWORD=.*|REDIS_PASSWORD=$redis|" redis.env
sed -i "s|<APP_RUNTIME_PASSWORD>|$runtime|; s|<REDIS_PASSWORD>|$redis|; s|^JWT_ACCESS_SECRET=.*|JWT_ACCESS_SECRET=$(openssl rand -hex 32)|" api.env
sed -i "s|<APP_MIGRATOR_PASSWORD>|$migrator|" migrate.env
unset migrator runtime backup redis
```

With a managed database, leave the `db.env` and `backup.env` lines out, and write its URLs into
`api.env` and `migrate.env` instead (below).
<!-- prometeo:begin audit -->

Audit Hub's two keys, generated the same way, then copied into your secret store: the server's
`api.env` must never be their only copy ([Audit Hub's server](#audit-hubs-server)):

```
sed -i "s|^AUDIT_SECRETS_KEY=.*|AUDIT_SECRETS_KEY=$(openssl rand -hex 32)|; s|^AUDIT_INTEGRITY_KEY=.*|AUDIT_INTEGRITY_KEY=$(openssl rand -hex 32)|" api.env
```

<!-- prometeo:end audit -->

Then the rest, by hand:

```
nano server.env      # APP_DOMAIN; without COMPOSE_PROFILES=db for a managed database
nano api.env         # APP_ENVIRONMENT, APP_ORIGIN; email: MAIL_SMTP_URL, MAIL_FROM
```

And the web server's settings:
<!-- prometeo:begin api -->

```
nano web.env         # the public web image's settings (below)
```

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

```
nano panel.env       # the panel's settings (below)
```

<!-- prometeo:end audit -->

Then check that nothing is still a placeholder (no output):

```
grep -nE '^[^#].*(<|example\.com)|^[A-Z_]+=$' *.env
```

`JWT_ACCESS_SECRET` is one per environment (`openssl rand -hex 32`, as above). Every other API
variable is in [environment.md](environment.md); none is needed to start. Email is off until
`MAIL_SMTP_URL` and `MAIL_FROM` name your provider's SMTP server and sender (encrypted: `smtps://`,
or `smtp://` with STARTTLS); after the first deployment,
`docker compose ... run --rm -T api node dist/infrastructure/mail/mail.cli.js test --to <you>`
checks the whole path. DigitalOcean blocks outbound SMTP (ports 25, 465 and 587) on the Droplets
of many accounts: if `mail test` ends in `connection` or a timeout, use the port your provider
offers for that case (2525 with STARTTLS: `smtp://...:2525`, at Postmark, SendGrid, Mailgun or
Brevo, among others) or ask DigitalOcean's support to lift the block.
<!-- prometeo:begin api -->

The product's email, its messages and the `mail` command: [manual](manual.md#53-email).
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub's email (alert notifications, invitations, password recovery):
[operations.md](audit/operations.md#email).
<!-- prometeo:end audit -->
<!-- prometeo:begin mobile -->

Push notifications are off until `PUSH_ENABLED=true`; set `EXPO_ACCESS_TOKEN` with them, an access
token of the Expo account with enhanced push security turned on
([manual](manual.md#59-push-notifications)). The API reaches Expo's push service over HTTPS (port
443, like any outbound call). After the deployment,
`docker compose ... run --rm -T api node dist/infrastructure/push/push.cli.js status` prints
`Push is on.` and the queue.
<!-- prometeo:end mobile -->

**The database's URLs.** On this server, `db:5432` on the internal network, without TLS: the
connection never leaves the server. A managed database: its host, over TLS, as `api.env.example` and
`migrate.env.example` show (`?sslmode=require`), the runtime role in `api.env` and the migrator in
`migrate.env`. The API's database driver (node-postgres) reads `sslmode=require` as `verify-full`:
it refuses a certificate signed by the provider's own CA (DigitalOcean, Amazon RDS), and the rollout
stops with a certificate error in the API's log (`self-signed certificate in certificate chain`).
With such a provider, end both URLs with `?sslmode=require&uselibpqcompat=true`: TLS as libpq means
`require`, encrypted without checking the certificate, on a network where the database admits only
this server. The Terraform outputs are written that way.
<!-- prometeo:begin web -->

**The web app's settings** (`web.env`): `APP_ENVIRONMENT` (`staging` or `production`, which tags
its error reports), and optionally its Sentry DSN (`WEB_SENTRY_DSN`, public), the share of errors
reported (`WEB_SENTRY_SAMPLE_RATE`) and the share of page loads that report their Web Vitals to the
API (`WEB_VITALS_SAMPLE_RATE`, `0` turns them off). Public values: every browser reads them from
`/app/app-config.json` ([environment.md](environment.md#web-variables)).
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

**The mobile app's identity** (`web.env`). The public web image writes the files that let the
phones open `https://<domain>/app/*` links in the app, from the production variant's identity: the
Team ID of the Apple Developer account and the bundle identifier, the Android application id and
the SHA-256 fingerprints of the certificates that sign it (with Play App Signing, Google's app
signing key from Play Console → Test and release → App integrity, and the upload key for builds
installed outside Play). Each pair is set together or not at all; until then those files answer
404 and the phones open the links in the browser: in the web app when the project has one, on the
open-in-app page otherwise. The values and their checks:
[environment.md](environment.md#web-variables); after the first deployment,
`pnpm smoke --url https://app.example.com --require-app-links` checks both files.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

**The panel's settings** (`panel.env`): `APP_ENVIRONMENT`, and optionally the panel's Sentry DSN
(`WEB_SENTRY_DSN`), its sample rate and the share of page loads that report their Web Vitals
(`WEB_VITALS_SAMPLE_RATE`). Public values: every browser reads them from `/app-config.json`
([environment.md](environment.md#web-variables)).
<!-- prometeo:end audit -->

**Redis.** One user, `app`, with the password of `redis.env`, limited to the API's keys and the
commands its adapters run; the default user is off ([security.md](security.md#redis)). `REDIS_URL`
in `api.env` names it, `redis://app:<password>@redis:6379`: plain `redis://` on the internal
network, so the API warns once at boot, `REDIS_URL is not encrypted (redis://)`: expected here,
where only this server reaches Redis. The ACL line of `compose.yaml` (`~<prefix>*`) must name the
API's `REDIS_KEY_PREFIX`: Redis refuses every other key (`NOPERM`), and the API, which requires
Redis here, never gets ready.
<!-- prometeo:begin api -->

The product's API writes under `app:` by default, the prefix the ACL line of
`deploy/vps/compose.yaml` names.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub's API writes under `audit:` by default (its `REDIS_KEY_PREFIX`), but the ACL line of
`deploy/audit-vps/compose.yaml`, as it ships, names `~app:*`. Make them agree before the first
deployment: `REDIS_KEY_PREFIX=app:` in `api.env` (nothing else shares this Redis), or `~audit:*`
in that line in the repository, merged before the deployment (the deploy workflow refuses a
server copy that differs from the release's: [Update the server files](#update-the-server-files)).
<!-- prometeo:end audit -->

## 7. GitHub settings

Repository variables (Settings → Secrets and variables → Actions → Variables):
`IMAGE_PREFIX`, `ghcr.io/<owner>/<repository>` in lowercase (every image of the repository goes
there, each under its own name), and the variable that sends the platform's deployments to this
target:
<!-- prometeo:begin api -->

| Variable        | Value | Read by               |
| --------------- | ----- | --------------------- |
| `DEPLOY_TARGET` | `vps` | Deploy (`deploy.yml`) |

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

| Variable              | Value | Read by                                                                        |
| --------------------- | ----- | ------------------------------------------------------------------------------ |
| `AUDIT_DEPLOY_TARGET` | `vps` | Deploy Audit Hub (`deploy-audit.yml`); unset, it reads `DEPLOY_TARGET` instead |

<!-- prometeo:end audit -->

Environment variables and secrets, for **each** of the platform's environments (Settings →
Environments → the environment):
<!-- prometeo:begin api -->

The product's environments: `staging` and `production`.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub's environments: `audit-staging` and `audit-production`, with reviewers of their own.
<!-- prometeo:end audit -->

| Name                 | Kind     | Value                                                           |
| -------------------- | -------- | --------------------------------------------------------------- |
| `DEPLOY_HOST`        | variable | the server's host name (`app.example.com`)                      |
| `PUBLIC_URL`         | variable | `https://app.example.com`                                       |
| `DEPLOY_USER`        | variable | optional, default `deploy`                                      |
| `DEPLOY_PATH`        | variable | optional, default the platform's deployment folder (at the top) |
| `DEPLOY_SSH_KEY`     | secret   | the whole private key file (`deploy_production`)                |
| `DEPLOY_KNOWN_HOSTS` | secret   | the content of `known_hosts_production`                         |

With the GitHub CLI:
<!-- prometeo:begin api -->

```
gh variable set DEPLOY_TARGET --body vps
gh variable set IMAGE_PREFIX --body ghcr.io/<owner>/<repository>
gh variable set DEPLOY_HOST --env production --body app.example.com
gh variable set PUBLIC_URL --env production --body https://app.example.com
gh secret set DEPLOY_SSH_KEY --env production < deploy_production
gh secret set DEPLOY_KNOWN_HOSTS --env production < known_hosts_production
```

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

```
gh variable set AUDIT_DEPLOY_TARGET --body vps
gh variable set IMAGE_PREFIX --body ghcr.io/<owner>/<repository>
gh variable set DEPLOY_HOST --env audit-production --body audit.example.com
gh variable set PUBLIC_URL --env audit-production --body https://audit.example.com
gh secret set DEPLOY_SSH_KEY --env audit-production < deploy_production
gh secret set DEPLOY_KNOWN_HOSTS --env audit-production < known_hosts_production
```

<!-- prometeo:end audit -->

Then delete the private key from your machine (or keep it in a password manager): GitHub holds it.

## 8. The first deployment

Start the platform's deploy workflow on staging, from `main`:
<!-- prometeo:begin api -->

```
gh workflow run deploy.yml --ref main -f environment=staging -f ref=main
gh run watch
```

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

```
gh workflow run deploy-audit.yml --ref main -f environment=staging -f ref=main
gh run watch
```

Its `environment` input says `staging` or `production`; the run deploys to `audit-staging` or
`audit-production`.
<!-- prometeo:end audit -->

The run shows, in order: Resolve the commit, Gates, Publish (one job per image), Release to the
environment (server). The first publish makes the three packages private in `ghcr.io`; nothing to
do. At the end, the smoke test prints `Smoke test passed (public URL only).`, having checked that
the web server serves the commit deployed, and the site answers at `PUBLIC_URL` with a valid
certificate (Caddy obtains it on the first request; port 80 must be open for that).
<!-- prometeo:begin api -->

The product: `/release.json` names the commit, and the API answers at `/api`.
<!-- prometeo:end api -->
<!-- prometeo:begin landing -->

The landing answers at `/`.
<!-- prometeo:end landing -->
<!-- prometeo:begin web -->

The web app answers at `/app/`, and at `/app/reset-password` with its shell (an emailed link's
address).
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

Without the web app, `/app/reset-password` answers the open-in-app page. The app's builds for
this environment point at it: `EXPO_PUBLIC_API_URL=https://app.example.com` (staging's for
`preview`, production's for `production`, [releases.md](releases.md#environment-variables)).
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

Audit Hub: the panel answers at `/` and its `/app-config.json` names the commit; the API answers at
`/api`.
<!-- prometeo:end audit -->

## 9. Create the first administrator

The development seed never runs in production: the first account is created on the server with the
API image, the password read from standard input so it never appears in the shell history or the
process list. In the deployment's folder:

```
read -rs PASSWORD          # type the password (15 characters or more), then Enter
printf '%s' "$PASSWORD" | docker compose --env-file server.env --env-file release.env \
  run --rm -T api node dist/users/create-user.cli.js \
  --email owner@your-company.com --name "Owner" --role admin
unset PASSWORD
```

It prints `Created the admin account owner@your-company.com (<id>).` and refuses an email that
already has an account.
<!-- prometeo:begin api -->

Public sign-up is off by default (`SIGN_UP_ENABLED`) and only ever creates members. The
administrator invites the rest of the team by email
([manual.md](manual.md#56-accounts-and-administrators)).
<!-- prometeo:end api -->
<!-- prometeo:begin web -->

Sign in with it at `https://app.example.com/app/`: the web app shows **Users** and
**Invitations**, the administrator's pages.
<!-- prometeo:end web -->
<!-- prometeo:begin mobile -->

Sign in with it in the mobile app (a build pointed at this environment): Settings shows
**Administration**.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

On Audit Hub, sign in to the panel at `https://audit.example.com/`: the first sign-in enrolls the
account's second factor. Public sign-up cannot be turned on; the administrator invites the others
([operations.md](audit/operations.md#create-the-first-administrator)).
<!-- prometeo:end audit -->

## Provision with Terraform (DigitalOcean)

`infra/terraform/digitalocean/` builds on DigitalOcean what sections 2 to 5 build by hand: the same
server, firewall, users and Docker, and a managed database with its roles
([A managed PostgreSQL](#a-managed-postgresql)). Choose one path per environment. Sections 6 to 9
(the files and their secrets, GitHub, the first deployment, the first administrator) are the same
for both, with the files of a managed database: no `COMPOSE_PROFILES` in `server.env`, no `db.env`
or `backup.env`. Redis runs on the server on both paths.
<!-- prometeo:begin audit -->

The module builds either platform's server, each with its own workspaces and state. Audit Hub's
takes its own `project_name` and `domain`, and `deploy_path = "/srv/audit-hub"` and
`database_name = "audit"` (`terraform.tfvars.example`).
<!-- prometeo:end audit -->

### What it creates

| What                                                                                                                                                                          | File                                                 | Instead of                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------- |
| A Droplet: Ubuntu 24.04 LTS, `s-2vcpu-4gb`, the metrics agent, weekly backups, IPv4 only; the deploy key in the account, so no root password is emailed                       | `main.tf`                                            | section 2                                                       |
| A reserved IP (the address survives a new server), and the `A` record to it with `manage_dns`                                                                                 | `main.tf`                                            | section 2                                                       |
| A cloud firewall: SSH from `admin_cidrs` only; TCP 80 and 443, UDP 443 from anywhere                                                                                          | `main.tf`                                            | section 2                                                       |
| Docker Engine from Docker's repository, its signing key checked by fingerprint; the `ufw` rules; automatic security updates                                                   | `cloud-init.yaml.tftpl`                              | section 3                                                       |
| The `deploy` user (Docker, the deploy workflow's key) and the deployment's folder (`deploy_path`); an administrator, `ops` (sudo, your key); SSH with keys only, root refused | `cloud-init.yaml.tftpl`                              | section 4                                                       |
| A private network (VPC) for the server and its database                                                                                                                       | `main.tf`                                            | section 5 (private network)                                     |
| Managed PostgreSQL 18 in that network: daily backups, 7 days of point-in-time recovery, the server as its only trusted source; never destroyed by a plan                      | `database.tf`                                        | section 5                                                       |
| `app_migrator`, the platform's database it owns (`database_name`), and `app_runtime` (50 connections), with generated passwords                                               | `database/roles.sql`, applied by `pnpm iac:database` | section 5 (SQL)                                                 |
| Email alerts: CPU, memory and disk of the server and of the database; the site down from every region; its certificate expiring within 14 days                                | `monitoring.tf`                                      | [observability.md](observability.md#uptime-monitoring), by hand |
| A DigitalOcean project that groups them, and tags                                                                                                                             | `main.tf`                                            |                                                                 |

Where it goes further than the manual steps, on purpose:

- **SSH**: no root login, no password login, and only `ops` and `deploy` may log in. People work as
  `ops` (with `sudo`), never as root.
- **Passwords**: the roles' passwords reach PostgreSQL as SCRAM verifiers computed on your machine,
  never in clear.
- **Uptime**: the check probes `https://<domain>/healthz`, the web server's public health check.
  The API's readiness (`/api/health/ready`) answers 404 from outside on purpose (the deploy smoke
  test checks that it does), and DigitalOcean counts any answer outside 2xx as down, so readiness
  cannot be probed from outside: the database alerts and DigitalOcean's own notices about the
  cluster (sent to the team's contact email) cover the database.

**IPv6 is off, by choice** (section 2 says why): the Droplet has no IPv6 address, the cloud
firewall opens IPv4 only, and Terraform creates no `AAAA` record. Served over IPv6 today, every IPv6
visitor would reach the API as the edge network's gateway and share one rate-limit bucket (audit
finding U1). Turning it on takes the edge network of `compose.yaml` carrying IPv6 and `realip.conf`
trusting its IPv6 range first; then `ipv6 = true` on the Droplet, IPv6 sources in the firewall and
an `AAAA` record.

Backups are DigitalOcean's: daily, with 7 days of point-in-time recovery, the low end of
[disaster-recovery.md](disaster-recovery.md#backup-strategy). They go with the cluster when it is
deleted, so a copy outside it (another account or region) is the project's to add.

### What it costs

The monthly drivers, at DigitalOcean's prices of October 2026 (its pricing pages have today's):

| Item                                              | Default                    | Per month                                                                                          |
| ------------------------------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------- |
| Droplet                                           | `s-2vcpu-4gb`              | $24                                                                                                |
| Droplet backups                                   | weekly (`droplet_backups`) | 20 % of the Droplet ($4.80); daily, 30 %                                                           |
| PostgreSQL                                        | `db-s-1vcpu-1gb`, one node | about $15; standby nodes (`database_node_count`) need `db-s-1vcpu-2gb` or larger, about $30 a node |
| Uptime check                                      | one                        | an account's first check is free, then $1 each                                                     |
| Remote state in Spaces (optional)                 |                            | the Spaces subscription                                                                            |
| Reserved IP, VPC, firewalls, DNS, alerts, project |                            | nothing (a reserved IP is billed only while no Droplet holds it)                                   |

Outbound traffic beyond the Droplet's included allowance is billed too.

### Before you start

- Terraform 1.17 on your machine (`terraform version`).
- A DigitalOcean team, and an API token that can write (API → Tokens). It lives in your shell's
  environment only, never in a file or a variable: `read -rs DIGITALOCEAN_TOKEN` (paste it, then
  Enter), then `export DIGITALOCEAN_TOKEN`.
- Your SSH public key, and the deploy key pair of section 4, generated the same way
  (`ssh-keygen -t ed25519 -N "" -C "github-deploy-production" -f deploy_production`): a new one
  per environment. Terraform registers its public half in the DigitalOcean account (a Droplet
  created without an account key gets a root password by email), and an account refuses a key it
  holds already.
- With `manage_dns = true`: the domain's zone in DigitalOcean (Networking → Domains), the
  registrar pointing at DigitalOcean's name servers.
- For the alerts: email addresses of verified members of the team (DigitalOcean refuses others).

### Create an environment

In `infra/terraform/digitalocean`, once per environment (`production` here; `staging` the other
time):

```
cd infra/terraform/digitalocean
cp terraform.tfvars.example production.tfvars    # fill it in; variables.tf explains every value
read -rs DIGITALOCEAN_TOKEN && export DIGITALOCEAN_TOKEN
terraform init
terraform workspace new production                # later: terraform workspace select production
terraform plan -var-file=production.tfvars -out=production.tfplan
terraform apply production.tfplan
rm production.tfplan
```

Read the plan before applying it: the first one only adds, about twenty resources. The apply takes
about ten minutes, most of them the database. Each environment has its own workspace, and so its
own state: applying production's values in the staging workspace is refused.

If the first apply stops with `Provider produced inconsistent result after apply` on
`digitalocean_reserved_ip.app`, the address exists but the state does not know it (a race between
DigitalOcean's API and provider versions before 2.104.0). Bring it in, then apply again:
`terraform import -var-file=production.tfvars digitalocean_reserved_ip.app <address>`, with the
address from the control panel (Networking → Reserved IPs).

`admin_cidrs` must include where the deploy workflow connects from. GitHub-hosted runners have no
fixed addresses, so with them it is `["0.0.0.0/0"]`, as in the manual setup (SSH with keys only,
no root, no passwords); narrow it when every SSH client, the runner included, has a fixed address
(a self-hosted runner, a VPN).

Then, in order:

1. **Wait for cloud-init**, and check the server's host key. The first connection asks whether to
   trust it: compare its fingerprint with the one the server shows in the control panel's Droplet
   Console (log in as `ops`, run `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`). The console
   connects over SSH from DigitalOcean's network, so it needs `admin_cidrs` open, as by default.

   ```
   ssh "$(terraform output -raw ssh_admin)" cloud-init status --wait
   ```

   It ends with `status: done` once sections 3 and 4 are complete and the Docker daemon answers;
   the server then reboots once if an update needs it. `status: error`: read
   `/var/log/cloud-init-output.log` on the server.

2. **DNS**, without `manage_dns`: create the record that `terraform output dns_record` shows, at
   your DNS provider, and check it with `nslookup` (section 2).

3. **The database roles**, from the repository root, the workspace still selected:

   ```
   cd ../../..
   pnpm iac:database
   ```

   It runs `database/roles.sql` from the server, the only machine the database accepts, and ends
   with `Done: the database <name> (owner app_migrator) and the role app_runtime.`, naming the
   platform's database. Running it again is safe.

4. **Sections 6 to 9** as written, for a managed database. From section 4, only the checks remain
   (the deploy key is on the server already):
   `ssh -i deploy_production deploy@app.example.com 'docker ps'` and `known_hosts_production`. The
   values Terraform gives:

   | Where                                                  | Value                                           |
   | ------------------------------------------------------ | ----------------------------------------------- |
   | `api.env`: `DATABASE_URL` (section 6)                  | `terraform output -raw database_runtime_url`    |
   | `migrate.env`: `DATABASE_URL` (section 6)              | `terraform output -raw database_migrator_url`   |
   | `DEPLOY_HOST`, `PUBLIC_URL`, `DEPLOY_PATH` (section 7) | `terraform output github_environment_variables` |

What stays manual on both paths: the GitHub settings (section 7), the DNS record unless
`manage_dns`, the files and secrets on the server (section 6), the first deployment (section 8)
and the first administrator (section 9).

### State

Terraform's state is local by default, in `terraform.tfstate.d/<workspace>/` in that directory,
and never committed (`.gitignore`). It holds every password of the environment, the cluster
administrator's and both roles': keep the disk encrypted and the file out of shared folders. For a
team, or to apply from more than one machine, keep it in DigitalOcean Spaces:
`backend.hcl.example` says how (a private bucket with versioning, the Spaces key in
`AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`, then
`terraform init -backend-config=backend.hcl -migrate-state`; locking included).

### Later changes

- `terraform plan` shows what a change does before `terraform apply`. A larger `droplet_size`
  resizes the server (it is off for a few minutes); `database_size` and `database_node_count`
  resize the cluster.
- cloud-init runs at the first boot only, and Terraform ignores later changes to the user data and
  to the Droplet's account key: either would mean a new server, which would lose the files of the
  deployment's folder. Rotate a key on the server itself (`~/.ssh/authorized_keys` of `ops` or
  `deploy`; for `deploy`, then `DEPLOY_SSH_KEY` in GitHub).
- To rebuild the server on purpose: copy the deployment folder's `*.env` files off it (the release
  pointers included), run `terraform apply -replace=digitalocean_droplet.app -var-file=production.tfvars`,
  put the files back (section 6), replace `DEPLOY_KNOWN_HOSTS` (a new server has new host keys),
  then deploy. The address stays the same.
- To rotate a database password, for example the runtime role's:
  `terraform apply -replace=random_password.runtime -var-file=production.tfvars`, then
  `pnpm iac:database`, then the new `terraform output -raw database_runtime_url` in `api.env` and
  `docker compose --env-file server.env --env-file release.env up -d --wait api`. The API's open
  connections keep working, new ones need the new password: do the last two steps right away.
- Terraform's and the providers' versions are pinned; `versions.tf` says how to update them.

### Teardown

`terraform destroy -var-file=production.tfvars` stops before it changes anything: the database
cluster has `prevent_destroy`, because deleting a DigitalOcean cluster deletes its backups with it.
DigitalOcean's API and its Terraform provider have no deletion protection for clusters, so this
guard covers Terraform only: limit who can delete resources in the team. To remove an environment
for good:

1. If the data matters, keep a copy first: a `pg_dump` taken from the server
   ([disaster-recovery.md](disaster-recovery.md#rehearsal-on-a-development-machine)).
2. In your working copy only, set `prevent_destroy = false` in `database.tf`.
3. `terraform destroy -var-file=production.tfvars`, then restore `database.tf`
   (`git checkout database.tf`) and delete the workspace
   (`terraform workspace select default && terraform workspace delete production`).

## Operations

The commands on the server run in the deployment's folder, as `deploy`.

### Deploy a release

Staging first, then the same ref to production (the environment asks its reviewers):
<!-- prometeo:begin api -->

```
gh workflow run deploy.yml --ref main -f environment=staging -f ref=v1.4.0
gh workflow run deploy.yml --ref main -f environment=production -f ref=v1.4.0
```

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

```
gh workflow run deploy-audit.yml --ref main -f environment=staging -f ref=v1.4.0
gh workflow run deploy-audit.yml --ref main -f environment=production -f ref=v1.4.0
```

<!-- prometeo:end audit -->

### Update the server files

The server runs its own copy of `compose.yaml`, `Caddyfile`, `realip.conf`, `deploy.sh`,
`rollback.sh`, `db-init.sh` and `backup.sh` (section 6). A release that changes one of them (a
Dependabot update of the Caddy, PostgreSQL or Redis image, a fix to `deploy.sh`) must not run with
the old copy, so the deploy workflow compares the server's files with the release's before it
changes anything, and stops with **Server files out of date** when they differ. Copy them from a
checkout of the ref you deploy, then run the deploy workflow again:
<!-- prometeo:begin api -->

```
git switch --detach v1.4.0
scp deploy/vps/compose.yaml deploy/vps/Caddyfile deploy/vps/realip.conf deploy/vps/deploy.sh \
  deploy/vps/rollback.sh deploy/vps/db-init.sh deploy/vps/backup.sh deploy@app.example.com:/srv/app/
```

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

```
git switch --detach v1.4.0
scp deploy/audit-vps/compose.yaml deploy/audit-vps/Caddyfile deploy/audit-vps/realip.conf \
  deploy/audit-vps/deploy.sh deploy/audit-vps/rollback.sh deploy/audit-vps/db-init.sh \
  deploy/audit-vps/backup.sh deploy@audit.example.com:/srv/audit-hub/
```

<!-- prometeo:end audit -->

The deployment then pulls and starts a new Caddy image by itself, and the web server, which reads
`realip.conf`, is recreated by every deployment. A new PostgreSQL or Redis image restarts that
service during the deployment, before the migration: for a few seconds the requests that need it
fail and readiness answers 503 (a minor version; a major one moves by hand,
[ci-cd.md](ci-cd.md#postgresql-and-redis)). A change to `backup.sh` takes effect when the backup
restarts (`up -d --force-recreate backup`), and `db-init.sh` only ever runs on an empty volume. A
change to the `Caddyfile` alone takes effect when the proxy restarts (a few seconds without the
site):

```
docker compose --env-file server.env --env-file release.env up -d --force-recreate --wait proxy
```

`rollback.sh` runs the previous release with the files now on the server: a change to
`compose.yaml` that the previous release cannot run with needs the same care as a migration
(expand first, contract in a later release). Adding a variable an older image ignores is safe both
ways.

### Roll back

- **Automatic**: a failed rollout or smoke test puts the previous release back.
- **By hand**, on the server: `./rollback.sh` in the deployment's folder (uses the images already
  there; no registry access needed). Like `deploy.sh`, it first starts the data services, or
  leaves them running, and stops before changing the release when they do not start. It ends once
  the API is ready, and fails, saying so, when the release it put back is not (a database
  credential changed since, for example). When that release's containers do not even start, it
  puts the release that was running back up, as a failed deployment does, and fails saying so:
  the pointers (`release.env`) and the containers never disagree. While a deployment runs it stops
  at once: a failed deployment puts the running release back by itself. After a deployment that
  redeployed the release already running, nothing ran before it but that release: it refuses
  (exit 2), naming the release recorded before it, and `./rollback.sh --previous` starts that one.
- **Planned**: run the deploy workflow with the previous tag.

Migrations are never reversed: the previous release runs on the current schema
([database.md](database.md#safe-migrations)). A failed migration stops the deployment before
anything changes.
<!-- prometeo:begin api -->

The product's runbook for it:
[incident-response.md](incident-response.md#10-failed-database-migration).
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub's runbook for it:
[audit/incident-response.md](audit/incident-response.md#10-failed-database-migration).
<!-- prometeo:end audit -->

### Look at it

```
cat release.env                                            # what runs now
docker compose --env-file server.env --env-file release.env ps
docker compose --env-file server.env --env-file release.env logs -f api
docker compose --env-file server.env --env-file release.env exec api \
  node -e "fetch('http://127.0.0.1:3000/api/health/ready').then(async (r) => console.log(r.status, await r.text()))"
```

**A profile on the command line** replaces `COMPOSE_PROFILES` of `server.env`: with the database on
the server, `--profile migrate` alone leaves `db` and `backup` out of the command, so `down` or
`stop` would leave them running and `up` would not start them. Name it too:
`docker compose --env-file server.env --env-file release.env --profile db --profile migrate down`.
Running the migration job alone (`--profile migrate run --rm migrate`, as `deploy.sh` does) needs
nothing more.

### Backups

With the database on this server (the `db` profile), `backup` takes a `pg_dump` of the platform's
database every night at `BACKUP_AT` (03:00 UTC), and at its start when the newest is more than a
day old, and keeps `BACKUP_KEEP_DAYS` days of them (7) in the volume `db_backups`, each file named
after the database and the time (`<database>-<UTC time>.dump`). Both settings live in `server.env`
(then `up -d backup`). It connects as `app_backup`, which can only read. Its health check fails
when the newest backup is more than 26 hours old, so `docker compose ps` shows a missed night as
`unhealthy`:

```
docker compose --env-file server.env --env-file release.env ps backup
docker compose --env-file server.env --env-file release.env exec backup ls -lh /var/lib/postgresql/backups
docker compose --env-file server.env --env-file release.env logs backup                     # each backup written, each one deleted
docker compose --env-file server.env --env-file release.env exec backup sh /usr/local/bin/backup.sh now     # one now: before an upgrade or a risky change
```

**A copy off the server (REQUIERE CONFIGURACIÓN).** These backups share the server's fate: a lost
disk, a deleted server or an intruder takes them with the database. Copy each night's to storage in
another account, encrypted and, where the provider has it, write-once (object lock), with
credentials that can add a backup and not delete one: a job on another machine that fetches it, or a
tool on the server (restic, rclone). By hand, the newest one to your machine:
<!-- prometeo:begin api -->

```
ssh deploy@app.example.com 'cd /srv/app && docker compose --env-file server.env --env-file release.env exec -T backup sh -c "cat \$(ls -1t /var/lib/postgresql/backups/app-*.dump | head -n 1)"' > app-latest.dump
head -c 5 app-latest.dump      # PGDMP: a custom-format dump
```

<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

```
ssh deploy@audit.example.com 'cd /srv/audit-hub && docker compose --env-file server.env --env-file release.env exec -T backup sh -c "cat \$(ls -1t /var/lib/postgresql/backups/audit-*.dump | head -n 1)"' > audit-latest.dump
head -c 5 audit-latest.dump    # PGDMP: a custom-format dump
```

Audit Hub's backups hold the audit log, which is evidence: its retention and legal holds apply to
every copy, wherever it goes ([security.md](audit/security.md#audit-log-integrity-retention-and-erasure)).
<!-- prometeo:end audit -->

A backup counts once it has been restored: the procedure on this server is in
[disaster-recovery.md](disaster-recovery.md#the-servers-own-database), with a drill every quarter
([Restore testing](disaster-recovery.md#restore-testing)). One logical backup a night means up to a
day of data lost; for minutes, a managed PostgreSQL with point-in-time recovery
([section 5](#a-managed-postgresql)).

### Change a setting or a secret

Edit the `.env` file on the server, then recreate the service that reads it. Keep the previous
file: `rollback.sh` puts back images, never settings. For the API's settings:

```
cp api.env api.env.previous      # the way back
docker compose --env-file server.env --env-file release.env up -d --wait api
```

To undo the change, copy the previous file back and recreate the service again. The web server's
settings file is read by its own service:
<!-- prometeo:begin api -->

`web.env` by `web`: `docker compose --env-file server.env --env-file release.env up -d --wait web`.
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

`panel.env` by `panel`:
`docker compose --env-file server.env --env-file release.env up -d --wait panel`.
<!-- prometeo:end audit -->
<!-- prometeo:begin mobile -->

The settings an incident may need changed at once: `MOBILE_MIN_VERSION_*` in `api.env`
([incident-response.md](incident-response.md#15-installed-apps-refused-as-outdated)), the app's
identity in `web.env` ([incident-response.md](incident-response.md#18-app-links-open-the-browser)).
<!-- prometeo:end mobile -->

**A password of the database on this server.** `db.env` is read at the first start only: change the
role's password in PostgreSQL itself, then write the same one into `db.env` and into the file of the
service that uses it, then recreate that service. For the API's role:

```
docker compose --env-file server.env --env-file release.env exec db psql -U postgres -c '\password app_runtime'
nano db.env          # APP_RUNTIME_PASSWORD
nano api.env         # the password in DATABASE_URL
docker compose --env-file server.env --env-file release.env up -d --wait api
```

`\password` asks for the new password twice and sends PostgreSQL its hash only: generate it with
`openssl rand -hex 24` in another terminal and paste it. The API keeps the connections it has open
and needs the new password for the next ones: recreate it right away. The same for `app_migrator`
(`APP_MIGRATOR_PASSWORD`, `migrate.env`, read by the next deployment) and `app_backup`
(`APP_BACKUP_PASSWORD`, `backup.env`, then `up -d backup`).

**Redis's password.** `REDIS_PASSWORD` in `redis.env` and the password in the `REDIS_URL` of
`api.env`, then both services. For the few seconds between the two restarts the API runs without
Redis ([architecture.md](architecture.md#degradation)):

```
docker compose --env-file server.env --env-file release.env up -d --wait redis api
```

Rotating `JWT_ACCESS_SECRET` without signing everyone out: [security.md](security.md#secret-rotation)
(`JWT_ACCESS_SECRET_PREVIOUS`).
<!-- prometeo:begin audit -->

Rotating Audit Hub's keys (`AUDIT_SECRETS_KEY_PREVIOUS`, `AUDIT_INTEGRITY_KEY_PREVIOUS`):
[audit/security.md](audit/security.md#secret-rotation).
<!-- prometeo:end audit -->

### Recover a lost server

The server holds the only copy of its settings (the `*.env` files) and of the release pointers, and
with the `db` profile its database and the backups kept on it; the images, the code and a managed
database live elsewhere. A server that is gone (deleted, its disk lost) or compromised comes back
like this; never reuse a compromised one: keep it off for the investigation.
<!-- prometeo:begin api -->

The product's runbook for an attack:
[incident-response.md](incident-response.md#11-authentication-or-security-attack).
<!-- prometeo:end api -->
<!-- prometeo:begin audit -->

Audit Hub's runbook for an attack:
[audit/incident-response.md](audit/incident-response.md#11-authentication-or-security-attack).
<!-- prometeo:end audit -->

1. **A new server**: `terraform apply -replace=digitalocean_droplet.app -var-file=production.tfvars`
   (the reserved IP and the DNS record stay), or sections 2 to 4 by hand. A Droplet backup
   (`droplet_backups`) brings the deployment's folder back as it was on that day, settings
   included: fine after a lost disk, not after a compromise.
2. **The files**, section 6, from a checkout of the release that was running (the last successful
   deploy run of the environment names it). The settings are made again, not copied from a
   compromised server:
   - `DATABASE_URL` of `api.env` and `migrate.env`, a managed database:
     `terraform output -raw database_runtime_url` and `database_migrator_url`; by hand, the URLs of
     section 5. After a compromise, new passwords first ([Later changes](#later-changes); by hand,
     `ALTER ROLE ... PASSWORD` as the administrator).
   - The database on the server, and Redis: new passwords for every role and for Redis, generated as
     in section 6 (`db.env`, `backup.env`, `redis.env` and the URLs).
   - `JWT_ACCESS_SECRET`: a new one (`openssl rand -hex 32`). Nobody is signed out: sessions live
     in the database, and an access token signed with the old secret is refused and renewed with
     the client's refresh token ([security.md](security.md#secret-rotation)).
   - `server.env`, `APP_ENVIRONMENT`, `APP_ORIGIN`: as in section 6; the web server's settings
     file, with the same values as before (they describe the apps, not the server); the optional
     settings (`SENTRY_DSN`, `MAIL_SMTP_URL` and `MAIL_FROM`, ...) from their services.
3. **GitHub**: `DEPLOY_KNOWN_HOSTS` with the new server's host key (section 4).
   `DEPLOY_SSH_KEY` stays when the new server has the same deploy key (Terraform registers it);
   after a compromise, a new key pair, on the server and in the environment.
4. **The release**: run the deploy workflow with the ref that was running. It reuses the digests
   recorded by that run (90 days; later it builds them again), pulls them, migrates (nothing to do
   on a managed database; every table on a new database on the server) and starts them; Caddy
   obtains the certificates at the first request. `release.previous.env` starts empty: the next
   release makes this one the rollback target.
5. **The data**, when the database ran on the lost server: the site now serves an empty one. Stop
   the proxy (`docker compose --env-file server.env --env-file release.env stop proxy`: nothing is
   served), restore the newest copy kept off the server
   ([disaster-recovery.md](disaster-recovery.md#the-servers-own-database)), then start the proxy
   again (`up -d --wait proxy`). What was written after that copy is lost.
6. **Check**: the smoke test of the run, a sign-in, an emailed link, and the platform's
   metrics-absent alert and the uptime checks back to normal.

Email still waiting in the outbox is sent once the API runs again (messages past their validity
are dropped).
<!-- prometeo:begin mobile -->

With the mobile app, also make again `MOBILE_MIN_VERSION_*` and `EXPO_ACCESS_TOKEN` (`api.env`)
and the app's identity (`web.env`, the same values as before); push notifications still waiting in
their outbox are sent once the API runs again. Check from your machine that the link files answer
(`pnpm smoke --url https://app.example.com --require-app-links`) and that an emailed link opens the
app.
<!-- prometeo:end mobile -->
<!-- prometeo:begin audit -->

On Audit Hub's server, `AUDIT_SECRETS_KEY` and `AUDIT_INTEGRITY_KEY` come back from your secret store,
never new ones: a new secrets key cannot read the secrets the database keeps, and a new integrity
key cannot verify the seals already signed. After a compromise, rotate them as
[audit/security.md](audit/security.md#secret-rotation) says, keeping the previous ones as
`*_PREVIOUS`.
<!-- prometeo:end audit -->

### Keep the server healthy

- Security updates install by themselves (`unattended-upgrades`); reboot when
  `/var/run/reboot-required` exists, during a quiet hour (the containers restart by themselves).
- Old images pile up. Once a month, `docker image prune` removes the dangling layers, and
  `docker image rm <image>` the release images that neither `release.env` nor
  `release.previous.env` names (the running release and the rollback target). Never
  `docker image prune -a --filter "until=..."`: the filter goes by when an image was built, so it
  removes the rollback target once that release is old enough.
- Container logs rotate by themselves (`compose.yaml`: five files of 10 MB per container), so they
  never fill the disk.
- Caddy renews the certificates; the uptime checks of [observability.md](observability.md) tell you
  if it ever fails.
- Backups: with the database on the server, `backup` healthy and last night's copy off the server
  ([Backups](#backups)); with a managed one, the provider's. Rehearse a restore either way
  ([disaster-recovery.md](disaster-recovery.md#restore-testing)).
- Disk: with the database on the server, it and a week of its backups grow with the data. `df -h /`
  and `docker system df -v` (the volumes `db_data` and `db_backups`, prefixed with the compose
  project's name) show what is left: keep room for the next backup and some growth.

### Moving to more than one server

This target runs one instance of each service, the database and Redis included. Before adding a
second server behind a load balancer: the database and Redis cannot stay on one of the servers, so a
managed PostgreSQL ([section 5](#a-managed-postgresql)) and a Redis every server reaches over TLS
(`rediss://`, an ACL user: [security.md](security.md#redis)), and `TRUST_PROXY` for the extra hop;
or move to a container platform with the generic `release` job.
<!-- prometeo:begin audit -->

## Audit Hub's server

Audit Hub deploys exactly as this page says, apart from the product: its own server, files,
workflow, environments, images and database (at the top of the page). What only it has:

- **The panel's image instead of the public web image.** It serves the panel at `/` and forwards
  `/api` to the API, where both the panel's calls and the connected applications' events arrive.
  The `Caddyfile` forwards every path as it came: a redirect would drop or replay an event's
  `POST`. Caddy passes the panel's live stream (`text/event-stream`) through at once, unbuffered
  and uncompressed ([audit/security.md](audit/security.md)).
- **Two keys in `api.env`**, one pair per environment, generated with `openssl rand -hex 32` and
  kept in your secret store, never in the database or its backups: `AUDIT_SECRETS_KEY` encrypts the
  secrets Audit Hub keeps (applications' signing keys, webhook secrets, second factors), and losing
  it makes them unusable; `AUDIT_INTEGRITY_KEY` signs the audit log's integrity seals
  ([audit/operations.md](audit/operations.md#environment-variables)).
- **No public sign-up**: `SIGN_UP_ENABLED=true` stops the boot. Accounts come from the first
  administrator (section 9) and its invitations, each with a second factor.
- **Optional IP geolocation**: `.mmdb` files in `geoip/` next to `compose.yaml`, mounted read-only
  into the API at `/geoip`, named by the `GEOIP_*` variables of `api.env`
  ([audit/operations.md](audit/operations.md#ip-geolocation)).
- **Optional alert webhooks** to Slack or Teams (`AUDIT_SLACK_WEBHOOK_URL`,
  `AUDIT_TEAMS_WEBHOOK_URL`, secrets).
- **Redis keys under `audit:`** by default, a prefix the ACL line of its `compose.yaml` must name
  ([section 6](#6-the-files-on-the-server)).
- **A 30-second stop**: the drain, then the email, alert notification or webhook delivery in
  flight.
- **Its own names**: compose project `audit-hub`, edge subnet `172.30.1.0/24`, volumes of its own,
  so nothing collides with the product's deployment by name. Each deployment's Caddy publishes ports
  80 and 443, so each needs a server (or at least an address) of its own.

Its operations, alerts and runbooks: [audit/operations.md](audit/operations.md),
[audit/incident-response.md](audit/incident-response.md).
<!-- prometeo:end audit -->
