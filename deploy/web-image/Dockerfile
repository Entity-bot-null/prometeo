# The public web image (published as `web`): the product's site behind
# nginx, one origin for everything public (same-origin refresh cookie, no
# CORS). Which apps it serves depends on which the repository holds
# (stage.sh), and /api is forwarded to the product API where it has one:
# prometeo:begin landing
#   the landing (apps/landing) at / and /es/;
# prometeo:end landing
# prometeo:begin web
#   the web app (apps/web) at /app/;
# prometeo:end web
# prometeo:begin mobile
#   the files that let the phones open /app/* in the mobile app (apps/mobile)
#   at /.well-known/ and, without the web app, the landing's open-in-app page
#   at /app/*.
# prometeo:end mobile
# The build context is the repository root:
#   docker build -f deploy/web-image/Dockerfile -t web .
# APP_ORIGIN (the site's public origin) is required; API_UPSTREAM (default
# http://api:3000, with the product API) is where /api goes; the others are
# optional (docs/environment.md#web-variables, where the project has it).
# prometeo:begin audit
# Audit Hub's panel has its own image (apps/audit-panel/Dockerfile).
# prometeo:end audit
#
# No `# syntax=` line: BuildKit's built-in Dockerfile frontend reads this file
# (cache mounts, COPY --chmod), so no parser image is pulled by a moving tag;
# CI's BuildKit is pinned by digest (scripts/tool-images/Dockerfile, buildkit).
#
# Base images by tag and digest, so a build is reproducible and a moved tag
# changes nothing; Dependabot proposes tag and digest together. Node.js 24
# (.nvmrc) from ECR Public's mirror of Docker's official images, nginx from
# NGINX's own registry on GHCR: the same images as Docker Hub, without its
# anonymous pull limit.
FROM public.ecr.aws/docker/library/node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS build
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    CI=true \
    HUSKY=0
RUN corepack enable
WORKDIR /repo
# package.json comes along for its packageManager pin: without it Corepack
# would fetch the newest pnpm instead of the pinned one.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store pnpm fetch
COPY . .
# Installs and builds whichever of the landing and the web app exist, then
# assembles the files, nginx templates, header snippets and start scripts of
# the routes they need into /stage. WEB_IMAGE_APPS is for tests only: it
# narrows the apps to the ones it lists (stage.sh); deployments leave it
# empty.
ARG WEB_IMAGE_APPS=""
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    WEB_IMAGE_APPS="$WEB_IMAGE_APPS" sh deploy/web-image/stage.sh build /stage

# Runs as an unprivileged user on port 8080.
FROM ghcr.io/nginx/nginx-unprivileged:1.31-alpine@sha256:49e1d0154e09907c0042c8ac6c48b760c3f1a36d0859bbe29be7738134d794b8 AS runtime
# Operating system fixes published after the base image was built (the image
# scan in CI fails on a fixable HIGH or CRITICAL advisory). The day of those
# fixes (CI passes today's date) is part of the cache key of the upgrade: a
# build cache would otherwise replay the first build's upgrade until the base
# digest changes. The default keeps local builds cached. nginx's sample pages
# go too: only what stage.sh assembled is served.
USER root
ARG OS_UPGRADE_DATE=local
RUN apk upgrade --no-cache \
    && rm -rf /usr/share/nginx/html/*
USER 101
# The build this image holds (CI passes the commit SHA), for `docker inspect`,
# the deployment's records, /release.json and the web app's error reports.
ARG APP_RELEASE=unversioned
# Runtime settings (docs/environment.md#web-variables): APP_ORIGIN has no
# default, so a deployment that forgets it stops at start with the variable's
# name.
ENV APP_ORIGIN="" \
    APP_RELEASE=${APP_RELEASE}
# prometeo:begin api
# Where /api goes, looked up through the container's nameservers
# (default.conf.template).
ENV API_UPSTREAM=http://api:3000 \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
# prometeo:end api
# prometeo:begin web
# The web app's settings, safe as they are: error tracking stays off until
# WEB_SENTRY_DSN is set; every page load reports its Web Vitals to the API (0
# turns that off).
ENV APP_ENVIRONMENT=production \
    WEB_SENTRY_DSN="" \
    WEB_SENTRY_SAMPLE_RATE=1 \
    WEB_VITALS_SAMPLE_RATE=1
# prometeo:end web
# prometeo:begin mobile
# The mobile app's identity is empty until the project sets it: the link
# files then answer 404, and the phones open /app/* links in the browser.
ENV APPLE_TEAM_ID="" \
    IOS_BUNDLE_ID="" \
    ANDROID_PACKAGE="" \
    ANDROID_SHA256_CERT_FINGERPRINTS=""
# prometeo:end mobile
COPY --from=build --chmod=0755 /stage/entrypoint/ /docker-entrypoint.d/
COPY --from=build /stage/snippets/ /etc/nginx/snippets/
COPY --from=build /stage/templates/ /etc/nginx/templates/
COPY --from=build /stage/html/ /usr/share/nginx/html/
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
