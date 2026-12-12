# The portfolio site's image (published as `site`): the static pages behind
# nginx, with nothing else to run. The build context is the repository root:
#   docker build -f apps/site/Dockerfile -t site .
# SITE_ORIGIN (required at runtime) is the site's public origin: the pages are
# built once for a placeholder origin and get this one as they are served
# (nginx/default.conf.template). To publish without a server, the GitHub Pages
# workflow builds the same pages for their own address (docs/site.md).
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
FROM public.ecr.aws/docker/library/node:24-bookworm-slim@sha256:c86ecead9e55a5210ac1727de38a4ca840bf03dcaf34dc9749addbf383b1920c AS build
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
# The site and the workspace packages it uses ("site..."), built in order, for
# the placeholder origin the server replaces.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --offline --frozen-lockfile --filter "site..."
RUN PUBLIC_URL=https://public-origin.invalid pnpm --filter "site..." build

# Runs as an unprivileged user on port 8080.
FROM ghcr.io/nginx/nginx-unprivileged:1.31-alpine@sha256:03df07e5931f8374d440bd62243a5ce9b24719715ef6fc4c9c626a5f1dbef417 AS runtime
# Operating system fixes published after the base image was built (the image
# scan in CI fails on a fixable HIGH or CRITICAL advisory). The day of those
# fixes (CI passes today's date) is part of the cache key of the upgrade: a
# build cache would otherwise replay the first build's upgrade until the base
# digest changes. The default keeps local builds cached. nginx's sample pages
# go too: only the site is served.
USER root
ARG OS_UPGRADE_DATE=local
RUN apk upgrade --no-cache \
    && rm -rf /usr/share/nginx/html/*
USER 101
# The build this image holds (CI passes the commit SHA), served as
# /release.json for the deployment's smoke test.
ARG APP_RELEASE=unversioned
ENV APP_RELEASE=${APP_RELEASE}
COPY --chmod=0755 apps/site/nginx/18-validate-runtime-config.sh /docker-entrypoint.d/18-validate-runtime-config.sh
COPY apps/site/nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY apps/site/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /repo/apps/site/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
