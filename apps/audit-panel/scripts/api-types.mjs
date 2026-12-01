// Generates src/api/schema.d.ts from the committed contract
// (openapi/audit-api.json, Audit Hub API's), or, with --check, fails when the committed file is
// out of date (run by `pnpm typecheck`, so pre-push and CI catch it).
//
//   node scripts/api-types.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs';
import openapiTS, { astToString } from 'openapi-typescript';

const CONTRACT = new URL('../../../openapi/audit-api.json', import.meta.url);
const TARGET = new URL('../src/api/schema.d.ts', import.meta.url);
const BANNER = '// Generated from openapi/audit-api.json by `pnpm contract`. Do not edit.\n\n';

const generated = BANNER + astToString(await openapiTS(CONTRACT));

if (process.argv.includes('--check')) {
  let committed = '';
  try {
    committed = readFileSync(TARGET, 'utf8');
  } catch {
    // Missing counts as out of date.
  }
  if (committed !== generated) {
    console.error(
      'src/api/schema.d.ts does not match openapi/audit-api.json. Run `pnpm contract` at the repository root and commit both files.',
    );
    process.exit(1);
  }
} else {
  writeFileSync(TARGET, generated);
  console.log('API types written to src/api/schema.d.ts');
}
