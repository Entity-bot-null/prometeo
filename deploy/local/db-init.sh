#!/bin/sh
# The development database's other databases (docker-compose.yml, service
# db): PostgreSQL runs this once, the first time its volume is empty
# (/docker-entrypoint-initdb.d), after it created POSTGRES_DB (`app`, the
# product API's). One server hosts every database of the repository, each
# owned by the development user:
# prometeo:begin api
#   app_test     the product API's integration suite
# prometeo:end api
# prometeo:begin audit
#   audit        Audit Hub's API
#   audit_test   Audit Hub's integration suite
# prometeo:end audit
# The suites create their database themselves when it is missing (their
# global setup) and the end-to-end suites reseed `<db>_e2e` on every run;
# creating them here only spares the first run. A volume created before a
# database was added here lacks it: `docker compose down --volumes` (which
# deletes the development data) or create it by hand (docs/manual.md).
# Local development only: never part of a deployment (deploy/vps/db-init.sh
# creates a server's roles).
set -eu

create() {
  psql --set ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
    --command "CREATE DATABASE \"$1\" OWNER \"$POSTGRES_USER\""
}

# prometeo:begin api
create app_test
# prometeo:end api
# prometeo:begin audit
create audit
create audit_test
# prometeo:end audit
