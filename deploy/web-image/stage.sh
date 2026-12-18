#!/bin/sh
# The public web image's staging step (deploy/web-image/Dockerfile, build
# stage): what the image serves depends on which apps the repository holds,
# since a project keeps the apps of its profile only (docs/monorepo.md):
#
# prometeo:begin landing
#   apps/landing   the static pages at / (built for a placeholder origin that
#                  nginx replaces with APP_ORIGIN as it serves them)
# prometeo:end landing
# prometeo:begin web
#   apps/web       the single-page app at /app/
# prometeo:end web
# prometeo:begin mobile
#   apps/mobile    the files that let the phones open /app/* in the app, and,
#                  without the web app, the landing's open-in-app page at /app/*
# prometeo:end mobile
#
# At least one of the landing and the web app must exist: without either there
# is nothing to serve and the build stops. WEB_IMAGE_APPS (the image's build
# argument; empty by default, as every deployment builds it) narrows those
# apps to the ones it lists, so a test can build the image another profile
# gets: the browser suite of the mobile app's links builds it with
# "landing mobile" (scripts/e2e-web-image.mjs).
#
#   sh deploy/web-image/stage.sh routes        the route files for these apps
#   sh deploy/web-image/stage.sh build <out>   install, build and assemble
#
# Run from the repository root. `build` writes <out>/html (the site's files),
# <out>/templates (nginx's templates: default.conf and routes/),
# <out>/snippets (the header snippets) and <out>/entrypoint (the start
# scripts), which the runtime stage copies as they are.
set -eu

here=deploy/web-image

has() {
  [ -f "apps/$1/package.json" ] || return 1
  case " ${WEB_IMAGE_APPS:-$1} " in
    *" $1 "*) return 0 ;;
    *) return 1 ;;
  esac
}

# The route files (nginx/routes/<name>.conf.template) for the apps present.
routes() {
  # prometeo:begin landing
  if has landing; then echo landing; fi
  # prometeo:end landing
  if ! has landing; then echo no-landing; fi
  # prometeo:begin web
  if has web; then echo web; fi
  # prometeo:end web
  # prometeo:begin mobile
  if has mobile; then
    echo app-links
    # With the web app, it serves /app/* itself; without the landing, there
    # is no open-in-app page to answer them with.
    if ! has web && has landing; then echo open-in-app; fi
  fi
  # prometeo:end mobile
}

check() {
  if ! has landing && ! has web; then
    echo 'deploy/web-image: neither the landing nor the web app exists, nothing to serve' >&2
    exit 1
  fi
}

build() {
  out=$1
  check
  rm -rf "$out"
  mkdir -p "$out/html" "$out/templates/routes" "$out/snippets" "$out/entrypoint"

  # Each app with the workspace packages it depends on ("<app>..."), from the
  # store `pnpm fetch` filled: no network.
  filters=''
  for app in landing web; do
    if has "$app"; then filters="$filters --filter $app..."; fi
  done
  # shellcheck disable=SC2086 # one word per filter
  pnpm install --offline --frozen-lockfile $filters

  # prometeo:begin landing
  if has landing; then
    # Built once, for a placeholder origin (the .invalid domain is reserved,
    # RFC 2606): nginx writes the deployment's APP_ORIGIN in its place as it
    # serves the pages (routes/landing.conf), so this one image serves every
    # environment.
    PUBLIC_URL=https://public-origin.invalid pnpm --filter 'landing...' build
    cp -R apps/landing/dist/. "$out/html/"
  fi
  # prometeo:end landing
  # prometeo:begin web
  if has web; then
    pnpm --filter 'web...' build
    mkdir -p "$out/html/app"
    cp -R apps/web/dist/. "$out/html/app/"
  fi
  # prometeo:end web

  cp "$here/nginx/default.conf.template" "$out/templates/"
  cp "$here/nginx/security-headers.conf" "$out/snippets/"
  cp "$here/nginx/18-validate-runtime-config.sh" "$out/entrypoint/"
  for route in $(routes); do
    cp "$here/nginx/routes/$route.conf.template" "$out/templates/routes/"
    case $route in
      # prometeo:begin web
      web) cp "$here/nginx/spa-security-headers.conf" "$out/snippets/" ;;
      # prometeo:end web
      # prometeo:begin mobile
      app-links) cp "$here/nginx/19-app-links.sh" "$out/entrypoint/" ;;
      open-in-app)
        [ -f "$out/html/open-in-app/index.html" ] || {
          echo 'deploy/web-image: the landing built no open-in-app page (apps/landing/src/pages/open-in-app.astro)' >&2
          exit 1
        }
        ;;
      # prometeo:end mobile
      *) ;;
    esac
  done
  echo "deploy/web-image: routes $(routes | tr '\n' ' ')"
}

case "${1:-}" in
  routes) routes ;;
  build)
    [ -n "${2:-}" ] || { echo 'usage: stage.sh build <out>' >&2; exit 2; }
    build "$2"
    ;;
  *)
    echo 'usage: stage.sh routes | stage.sh build <out>' >&2
    exit 2
    ;;
esac
