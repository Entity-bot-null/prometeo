// The Maestro scripts' defaults agree with the local services they reach:
// mailpit-link.js reads Mailpit's web API on the port docker-compose.yml
// publishes when the root .env leaves MAILPIT_UI_PORT unset.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const MOBILE = join(import.meta.dirname, '..');
const COMPOSE = join(MOBILE, '..', '..', 'docker-compose.yml');

test(
  "mailpit-link.js defaults to the port docker-compose.yml gives Mailpit's web UI",
  {
    skip: !existsSync(COMPOSE) && 'no docker-compose.yml (a project without an API)',
  },
  () => {
    const compose = readFileSync(COMPOSE, 'utf8');
    const port = /\$\{MAILPIT_UI_PORT:-(\d+)\}:8025/.exec(compose)?.[1];
    assert.ok(port, 'docker-compose.yml publishes Mailpit on ${MAILPIT_UI_PORT:-<port>}');
    const script = readFileSync(join(MOBILE, '.maestro', 'scripts', 'mailpit-link.js'), 'utf8');
    assert.match(script, new RegExp(`'http://localhost:${port}'`));
  },
);
