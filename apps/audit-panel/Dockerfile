# Audit Hub's panel image (published as `audit-panel`): the built SPA behind
# nginx, which also forwards /api to Audit Hub's API (apps/audit-api) so the
# browser sees one origin (same-origin refresh cookie, no CORS). The build
# context is the repository root:
#   docker build -f apps/audit-panel/Dockerfile -t audit-panel .
# API_UPSTREAM (default http://api:3000) is where /api goes; the other runtime
# variables are optional (docs/environment.md#web-variables).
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
# The panel and the workspace packages it imports ("audit-panel..."), built
# in order.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --offline --frozen-lockfile --filter "audit-panel..."
RUN pnpm --filter "audit-panel..." build

# Runs as an unprivileged user on port 8080.
FROM ghcr.io/nginx/nginx-unprivileged:1.31-alpine@sha256:49e1d0154e09907c0042c8ac6c48b760c3f1a36d0859bbe29be7738134d794b8 AS runtime
# Operating system fixes published after the base image was built (the image
# scan in CI fails on a fixable HIGH or CRITICAL advisory). The day of those
# fixes (CI passes today's date) is part of the cache key of the upgrade: a
# build cache would otherwise replay the first build's upgrade until the base
# digest changes. The default keeps local builds cached. nginx's sample pages
# go too: only the panel is served.
USER root
ARG OS_UPGRADE_DATE=local
RUN apk upgrade --no-cache \
    && rm -rf /usr/share/nginx/html/*
USER 101
# The build this image holds (CI passes the commit SHA): reported with every
# error, so a regression points at its release.
ARG APP_RELEASE=unversioned
# Runtime settings, all with safe defaults (docs/environment.md#web-variables):
# error tracking stays off until WEB_SENTRY_DSN is set at deployment; every
# page load reports its Web Vitals to the API (0 turns that off).
ENV API_UPSTREAM=http://api:3000 \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1 \
    APP_ENVIRONMENT=production \
    APP_RELEASE=${APP_RELEASE} \
    WEB_SENTRY_DSN="" \
    WEB_SENTRY_SAMPLE_RATE=1 \
    WEB_VITALS_SAMPLE_RATE=1
COPY --chmod=0755 apps/audit-panel/nginx/18-validate-runtime-config.sh /docker-entrypoint.d/18-validate-runtime-config.sh
COPY apps/audit-panel/nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY apps/audit-panel/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /repo/apps/audit-panel/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
