#!/bin/sh
# The portfolio site's image (apps/site/Dockerfile).
# Runs before nginx renders its templates (/docker-entrypoint.d, in order:
# before 20-envsubst-on-templates.sh): the settings end up inside an nginx
# config and inside JSON (/release.json), so each one must have the shape its
# consumer expects. A bad value stops the container with the variable's name,
# never its value (docs/site.md#the-image).
set -eu

fail() {
  echo "Environment variable $1 is invalid: $2" >&2
  exit 1
}

newline='
'
carriage_return=$(printf '\r')

# One line, and none of the characters that end or escape a JSON string or
# the single-quoted nginx string around it, or that nginx would read as a
# variable: checked first, since grep matches line by line, so a second line
# would ride in on a valid first one.
matches() {
  case "$1" in
    *"$newline"* | *"$carriage_return"* | *\"* | *\'* | *\\* | *\$*) return 1 ;;
  esac
  printf '%s' "$1" | grep -Eq "$2"
}

# Required: the site's public origin, written into its absolute links
# (canonical and alternate links, the share picture, the sitemap, robots.txt)
# as they are served. A wrong one sends search engines elsewhere, so no
# default.
matches "${SITE_ORIGIN:-}" '^https?://[A-Za-z0-9.-]+(:[0-9]{1,5})?$' ||
  fail SITE_ORIGIN 'the public origin of the site, such as https://ada.example.com: no path, no trailing slash'
matches "${APP_RELEASE:-}" '^[A-Za-z0-9][A-Za-z0-9._+-]{0,127}$' ||
  fail APP_RELEASE 'letters, digits, ".", "_", "+", "-"'
