import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  applyPlan,
  checkProject,
  expandPath,
  matchesWildcard,
  mentions,
  planInit,
  previewProfile,
  projectFiles,
  readManifest,
  resolveTargets,
} from './project.mjs';

import {
  CHOICES,
  droppedPaths,
  OWNERSHIP,
  profileOf,
  PROFILES,
  TARGET_NAMES,
  TARGETS,
  TEMPLATE_ONLY,
  unmetRequirements,
  validCombinations,
  withoutDependents,
  withRequirements,
} from './targets.mjs';

// The observability checker goes with the APIs (a portfolio-only project
// drops it): where it is, every shaped profile's observability/ must pass it.
const OBSERVABILITY_CHECK = new URL('../../scripts/check-observability.mjs', import.meta.url);
/** @type {((root: string) => { problems: string[] }) | undefined} */
const checkRepository = existsSync(OBSERVABILITY_CHECK)
  ? /** @type {{ checkRepository: (root: string) => { problems: string[] } }} */ (
      await import(OBSERVABILITY_CHECK.href)
    ).checkRepository
  : undefined;

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const scratch = mkdtempSync(join(tmpdir(), 'prometeo-test-'));
after(() => rmSync(scratch, { recursive: true, force: true }));

/**
 * A small project with every target and a few shared files.
 * @returns {string}
 */
function fixture() {
  const root = mkdtempSync(join(scratch, 'fixture-'));
  /** @type {Record<string, string>} */
  const files = {
    'prometeo.json': JSON.stringify({ name: 'fixture', profile: 'full', targets: TARGET_NAMES }),
    'package.json': JSON.stringify({
      name: 'fixture',
      scripts: {
        build: 'turbo run build',
        android: 'pnpm --filter mobile android',
        connector: 'node x',
      },
    }),
    'apps/api/package.json': '{"name":"api"}',
    'apps/web/package.json': '{"name":"web"}',
    'apps/mobile/package.json': '{"name":"mobile"}',
    'apps/landing/package.json': '{"name":"landing"}',
    'apps/audit-api/package.json': '{"name":"audit-api"}',
    'apps/audit-panel/package.json': '{"name":"audit-panel"}',
    'apps/site/package.json': '{"name":"site"}',
    'packages/audit-contract/package.json': '{"name":"@prometeo/audit-contract"}',
    'packages/audit-web/package.json': '{"name":"@prometeo/audit-web"}',
    'packages/audit-expo/package.json': '{"name":"@prometeo/audit-expo"}',
    '.github/workflows/eas-build.yml': 'name: EAS build\n',
    'docker-compose.yml': [
      'services:',
      '  db:',
      '    image: postgres',
      '# prometeo:begin audit',
      '  audit-api:',
      '    build: apps/audit-api',
      '# prometeo:end audit',
      '',
    ].join('\n'),
    'README.md': [
      '# Fixture',
      '<!-- prometeo:begin mobile -->',
      'Run `pnpm --filter mobile start` in apps/mobile.',
      '<!-- prometeo:end mobile -->',
      '',
    ].join('\n'),
  };
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), content);
  }
  return root;
}

describe('path helpers', () => {
  it('match wildcards and whole names', () => {
    assert.equal(matchesWildcard('api-slo.json', 'api-*.json'), true);
    assert.equal(matchesWildcard('audit-api-slo.json', 'api-*.json'), false);
    assert.equal(matchesWildcard('web-vitals.json', 'web-vitals*.json'), true);
    assert.equal(matchesWildcard('audit-web-vitals.json', 'web-vitals*.json'), false);
    assert.equal(matchesWildcard('ab.json', 'a*b*c.json'), false);
    assert.equal(mentions('see apps/web/src/main.tsx', 'apps/web'), true);
    assert.equal(mentions('see apps/web-image', 'apps/web'), false);
    assert.equal(mentions('--filter web-x build; --filter web build', '--filter web'), true);
  });
});

describe('droppedPaths', () => {
  it('keeps a shared path while one owner stays, an all-owners path only with all', async () => {
    const { droppedPaths: dropped } = await import('./targets.mjs');
    const web = new Set(/** @type {const} */ (['api', 'web', 'landing']));
    const paths = dropped(web);
    assert.ok(!paths.includes('deploy/web-image'), 'landing or web keeps the web image');
    assert.ok(paths.includes('deploy/web-image/nginx/19-app-links.sh'), 'mobile only');
    assert.ok(paths.includes('deploy/audit-vps'));
  });

  it("keeps an embedded Audit Hub's connectors of the product's own clients, all of them alone", () => {
    const CONNECTORS = ['packages/audit-nestjs', 'packages/audit-web', 'packages/audit-expo'];
    const connectorsOf = (/** @type {string} */ profile) => {
      const paths = droppedPaths(new Set(PROFILES[profile] ?? []));
      return CONNECTORS.filter((path) => !paths.includes(path));
    };
    for (const profile of ['audit', 'landing-audit', 'platform-audit', 'full']) {
      assert.deepEqual(connectorsOf(profile), CONNECTORS, profile);
    }
    assert.deepEqual(connectorsOf('web-audit'), ['packages/audit-nestjs', 'packages/audit-web']);
    assert.deepEqual(connectorsOf('app-audit'), ['packages/audit-nestjs', 'packages/audit-expo']);
    for (const profile of ['web', 'app', 'platform']) {
      assert.deepEqual(connectorsOf(profile), [], profile);
    }
  });
});

describe('resolveTargets', () => {
  it('expands a profile and recognizes an explicit list as one', () => {
    assert.deepEqual(resolveTargets({ profile: 'web' }).kept, ['api', 'web']);
    assert.equal(resolveTargets({ targets: 'landing,web,api,marketing' }).profile, 'web-landing');
    assert.equal(resolveTargets({ targets: 'api,web,landing' }).profile, 'custom');
  });

  it('brings the targets an explicit list needs, and says which', () => {
    assert.deepEqual(resolveTargets({ targets: 'mobile' }), {
      profile: 'app',
      kept: ['api', 'mobile', 'landing'],
      added: [
        { target: 'api', by: 'mobile' },
        { target: 'landing', by: 'mobile' },
      ],
    });
    assert.deepEqual(resolveTargets({ targets: 'marketing' }).kept, ['landing', 'marketing']);
    assert.deepEqual(
      resolveTargets({ targets: 'web,mobile,marketing' }).profile,
      'platform-landing',
    );
  });

  it('refuses unknown profiles and targets, and an empty list', () => {
    assert.throws(() => resolveTargets({ profile: 'desktop' }), /unknown profile/);
    assert.throws(() => resolveTargets({ targets: 'api,desktop' }), /unknown targets: desktop/);
    assert.throws(() => resolveTargets({ targets: ' , ' }), /at least one target/);
  });
});

describe('planInit and applyPlan', () => {
  it('drops the apps, owned paths, blocks and scripts of the dropped targets', () => {
    const root = fixture();
    const plan = planInit(root, ['api', 'web', 'landing']);
    assert.deepEqual(plan.dropped, ['mobile', 'marketing', 'audit', 'site']);
    assert.ok(plan.paths.includes('apps/mobile'));
    assert.ok(plan.paths.includes('apps/audit-api'));
    assert.ok(plan.paths.includes('packages/audit-contract'));
    assert.ok(plan.paths.includes('.github/workflows/eas-build.yml'));
    assert.deepEqual(plan.scripts.sort(), ['android', 'connector']);
    assert.deepEqual(plan.markedFiles.map(({ file }) => file).sort(), [
      'README.md',
      'docker-compose.yml',
    ]);

    const written = applyPlan(root, plan, { profile: 'web', name: 'my-product' });
    for (const file of ['README.md', 'docker-compose.yml', 'package.json', 'prometeo.json']) {
      assert.ok(written.includes(file), `${file} is listed for formatting`);
    }
    assert.deepEqual(written, [...written].sort());
    assert.equal(existsSync(join(root, 'apps/mobile')), false);
    assert.equal(existsSync(join(root, 'packages')), false, 'empty parents go too');
    assert.equal(existsSync(join(root, '.github')), false);
    assert.equal(existsSync(join(root, 'apps/web/package.json')), true);
    assert.doesNotMatch(readFileSync(join(root, 'docker-compose.yml'), 'utf8'), /audit/);
    assert.doesNotMatch(readFileSync(join(root, 'README.md'), 'utf8'), /mobile/);
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    assert.equal(pkg.name, 'my-product');
    assert.deepEqual(Object.keys(pkg.scripts), ['build']);
    const manifest = readManifest(root);
    assert.equal(manifest.profile, 'web');
    assert.deepEqual(manifest.targets, ['api', 'web', 'landing']);
    assert.deepEqual(checkProject(root), []);
  });

  it('drops the connector of a client the product leaves out, with Audit Hub embedded', () => {
    const root = fixture();
    const plan = planInit(root, ['api', 'web', 'landing', 'audit']);
    assert.ok(plan.paths.includes('packages/audit-expo'));
    assert.ok(!plan.paths.includes('packages/audit-web'));
    applyPlan(root, plan, { profile: 'web-audit' });
    assert.equal(existsSync(join(root, 'packages/audit-expo')), false);
    assert.equal(existsSync(join(root, 'packages/audit-web/package.json')), true);
    assert.deepEqual(checkProject(root), []);
  });

  it('refuses a target set with an unmet requirement or a target already dropped', () => {
    const root = fixture();
    assert.throws(() => planInit(root, ['web', 'landing']), /web needs api/);
    // An API with no client: no one could sign in.
    assert.throws(() => planInit(root, ['api', 'landing']), /api needs web or mobile/);
    assert.throws(() => planInit(root, ['marketing']), /marketing needs landing/);
    applyPlan(root, planInit(root, ['audit']), { profile: 'audit' });
    assert.throws(() => planInit(root, ['audit', 'landing']), /no longer has landing/);
  });
});

describe('requirements', () => {
  it('bring what a set needs, as far as it goes, in the registry order', () => {
    assert.deepEqual(withRequirements(['marketing', 'web']), {
      kept: ['api', 'web', 'landing', 'marketing'],
      added: [
        { target: 'api', by: 'web' },
        { target: 'landing', by: 'marketing' },
      ],
    });
    assert.deepEqual(withRequirements(['site']), { kept: ['site'], added: [] });
  });

  it('take away with a target the ones that need it, and say why', () => {
    const platform = /** @type {const} */ (['api', 'web', 'mobile', 'landing', 'marketing']);
    // The landing goes with its presentation, and the mobile app needs it.
    assert.deepEqual(withoutDependents(platform, ['landing']), {
      kept: ['api', 'web'],
      also: [
        { target: 'mobile', missing: 'landing' },
        { target: 'marketing', missing: 'landing' },
      ],
    });
    // Without its last client, the API has no one to sign in.
    assert.deepEqual(withoutDependents(platform, ['web', 'mobile']), {
      kept: ['landing', 'marketing'],
      also: [{ target: 'api', missing: 'web or mobile' }],
    });
    assert.deepEqual(withoutDependents(platform, ['marketing']).also, []);
  });

  it('allow every set the menu can make, each a named profile', () => {
    for (let mask = 1; mask < 2 ** CHOICES.length; mask += 1) {
      const chosen = CHOICES.filter((_, index) => (mask >> index) & 1);
      const { kept } = withRequirements(chosen.flatMap(({ targets }) => targets));
      assert.deepEqual(unmetRequirements(new Set(kept)), [], kept.join(','));
      // The portfolio stands alone: next to the others only in custom sets.
      const named = !chosen.some(({ key }) => key === 'site') || chosen.length === 1;
      if (named || kept.length === TARGET_NAMES.length) {
        assert.notEqual(profileOf(kept), 'custom', kept.join(','));
      }
    }
  });

  it('list every set that meets them, and nothing else', () => {
    const sets = validCombinations(TARGET_NAMES);
    assert.equal(sets.length, 39);
    for (const set of sets) assert.deepEqual(unmetRequirements(new Set(set)), [], set.join(','));
    for (const targets of Object.values(PROFILES)) {
      assert.ok(
        sets.some((set) => set.join() === targets.join()),
        `${targets.join(',')} is in the registry order and meets the requirements`,
      );
    }
    assert.deepEqual(validCombinations(['api', 'web', 'landing']), [
      ['api', 'web'],
      ['landing'],
      ['api', 'web', 'landing'],
    ]);
  });
});

describe('template blocks', () => {
  it('stay while the project keeps every target, and go with the first one dropped', () => {
    const root = fixture();
    writeFileSync(
      join(root, 'notes.md'),
      [
        '# Notes',
        '<!-- prometeo:begin template -->',
        '',
        'Choose a profile first.',
        '',
        '<!-- prometeo:end template -->',
        '',
      ].join('\n'),
    );
    assert.deepEqual(checkProject(root), []);
    assert.deepEqual(planInit(root, [...TARGET_NAMES]).markedFiles, []);

    const plan = planInit(root, ['audit']);
    assert.ok(plan.markedFiles.some(({ file }) => file === 'notes.md'));
    applyPlan(root, plan, { profile: 'audit' });
    assert.equal(readFileSync(join(root, 'notes.md'), 'utf8'), '# Notes\n');
    assert.deepEqual(checkProject(root), []);
  });

  it('is a finding when left in a project that dropped a target', () => {
    const root = fixture();
    applyPlan(root, planInit(root, ['audit']), { profile: 'audit' });
    writeFileSync(
      join(root, 'notes.md'),
      '<!-- prometeo:begin template -->\nChoose a profile.\n<!-- prometeo:end template -->\n',
    );
    assert.deepEqual(
      checkProject(root).map(({ file, message }) => `${file}: ${message}`),
      ['notes.md: block of the dropped targets template'],
    );
  });
});

describe('previewProfile', () => {
  it('reports what a shaped copy would refer to, leaving the project alone', () => {
    const root = fixture();
    writeFileSync(join(root, 'notes.md'), 'Built with apps/mobile in mind.\n');
    const findings = previewProfile(root, ['api', 'web', 'landing'], 'web');
    assert.deepEqual(
      findings.map(({ file, message }) => `${file}: ${message}`),
      ['notes.md: refers to apps/mobile, which was dropped'],
    );
    assert.equal(existsSync(join(root, 'apps/mobile/package.json')), true);
    assert.equal(readManifest(root).profile, 'full');
  });

  it("reports a doc naming a dropped target's file, but not code or the registry's guide", () => {
    const root = fixture();
    writeFileSync(join(root, 'notes.md'), 'The workflow is .github/workflows/eas-build.yml.\n');
    writeFileSync(join(root, 'notes.mjs'), '// .github/workflows/eas-build.yml\nexport {};\n');
    mkdirSync(join(root, 'docs'), { recursive: true });
    writeFileSync(join(root, 'docs/monorepo.md'), 'Mobile owns .github/workflows/eas-build.yml.\n');
    const messages = previewProfile(root, ['api', 'web', 'landing'], 'web').map(
      ({ file, message }) => `${file}: ${message}`,
    );
    assert.ok(
      messages.includes('notes.md: refers to .github/workflows/eas-build.yml, which was dropped'),
    );
    assert.ok(!messages.some((line) => line.startsWith('notes.mjs:')));
    assert.ok(!messages.some((line) => line.startsWith('docs/monorepo.md:')));
  });

  it("leaves a dropped root file's name alone when a kept app has a file of that name", () => {
    const root = fixture();
    writeFileSync(join(root, '.env.example'), 'DB_PORT=5470\n');
    writeFileSync(join(root, 'apps/site/.env.example'), '# PUBLIC_URL=\n');
    writeFileSync(join(root, 'notes.md'), 'Copy `.env.example`; start `docker-compose.yml`.\n');
    const messages = previewProfile(root, ['site'], 'site').map(
      ({ file, message }) => `${file}: ${message}`,
    );
    assert.ok(messages.includes('notes.md: refers to docker-compose.yml, which was dropped'));
    assert.ok(!messages.some((line) => line.includes('.env.example')));
  });
});

describe('checkProject', () => {
  it('finds references, blocks and apps a dropped target left behind', () => {
    const root = fixture();
    writeFileSync(
      join(root, 'prometeo.json'),
      JSON.stringify({
        name: 'fixture',
        profile: 'custom',
        targets: ['api', 'web', 'landing', 'audit'],
      }),
    );
    const messages = checkProject(root).map(({ file, message }) => `${file}: ${message}`);
    assert.ok(messages.includes('apps/mobile: belongs to the dropped target mobile'));
    assert.ok(messages.includes('.github/workflows/eas-build.yml: belongs to a dropped target'));
    assert.ok(messages.includes('README.md: block of the dropped targets mobile'));
    assert.ok(messages.includes('README.md: refers to apps/mobile, which was dropped'));
    assert.ok(messages.includes('package.json: refers to --filter mobile, which was dropped'));
  });
});

describe('the registry', () => {
  it('names only known targets in profiles and requirements, each profile complete', () => {
    for (const [profile, targets] of Object.entries(PROFILES)) {
      for (const name of targets) {
        assert.ok(TARGET_NAMES.includes(name), `${profile}: ${name}`);
        for (const required of TARGETS[name].requires) {
          assert.ok(targets.includes(required), `profile ${profile}: ${name} needs ${required}`);
        }
        const oneOf = TARGETS[name].requiresOneOf ?? [];
        assert.ok(
          oneOf.length === 0 || oneOf.some((other) => targets.includes(other)),
          `profile ${profile}: ${name} needs ${oneOf.join(' or ')}`,
        );
      }
    }
  });

  it('points at paths, apps and root scripts that exist, for the targets this project keeps', () => {
    const pkg = JSON.parse(readFileSync(join(REPO, 'package.json'), 'utf8'));
    const kept = new Set(readManifest(REPO).targets);
    for (const name of kept) {
      for (const app of TARGETS[name].apps) {
        assert.ok(existsSync(join(REPO, 'apps', app, 'package.json')), `apps/${app}`);
      }
      for (const script of TARGETS[name].scripts) {
        assert.ok(Object.hasOwn(pkg.scripts, script), `root script ${script} (${name})`);
      }
    }
    const dropped = new Set(droppedPaths(kept));
    if (kept.size === TARGET_NAMES.length) {
      for (const path of TEMPLATE_ONLY.paths) assert.ok(existsSync(join(REPO, path)), path);
      for (const script of TEMPLATE_ONLY.scripts) {
        assert.ok(Object.hasOwn(pkg.scripts, script), `root script ${script} (template)`);
      }
    }
    // A path inside the folder of an app this project dropped went with it
    // (a picture of the web app on the landing, in a project without one).
    const goneApps = TARGET_NAMES.filter((name) => !kept.has(name)).flatMap(
      (name) => TARGETS[name].apps,
    );
    const inGoneApp = (/** @type {string} */ path) =>
      goneApps.some((app) => path.startsWith(`apps/${app}/`));
    for (const entry of OWNERSHIP) {
      for (const path of entry.paths) {
        if (!dropped.has(path) && !inGoneApp(path)) {
          assert.ok(expandPath(REPO, path).length > 0, path);
        }
      }
    }
  });
});

describe('the landing of every profile that keeps it', () => {
  const keeps = readManifest(REPO).targets;
  // A relative import of a landing file: `from './X.astro'`, `from '../lib/x'`.
  const IMPORT = /^\s*import\b[^'"]*['"](\.{1,2}\/[^'"]+)['"]/gm;
  for (const [profile, targets] of Object.entries(PROFILES)) {
    if (!targets.includes('landing') || profile === 'full') continue;
    const skip =
      !targets.every((name) => keeps.includes(name)) && `this project dropped part of ${profile}`;
    it(`${profile}: imports only what it keeps, and offers each of its clients`, { skip }, () => {
      const root = copyTemplate();
      const kept = new Set(targets);
      applyPlan(root, planInit(root, targets), { profile });
      const landing = projectFiles(root).filter(
        (file) => file.startsWith('apps/landing/src/') && /\.(?:astro|ts)$/.test(file),
      );
      for (const file of landing) {
        for (const [, specifier] of readFileSync(join(root, file), 'utf8').matchAll(IMPORT)) {
          const target = join(root, dirname(file), /** @type {string} */ (specifier));
          assert.ok(
            [target, `${target}.ts`].some((path) => existsSync(path)),
            `${file} imports ${String(specifier)}, which ${profile} dropped`,
          );
        }
      }
      // The pictures and actions of the hero follow the clients, the
      // presentation follows marketing, the deletion page the accounts
      // (docs/how-to.md#change-the-landing).
      const at = (/** @type {string} */ file) => join(root, 'apps/landing/src', file);
      const read = (/** @type {string} */ file) => readFileSync(at(file), 'utf8');
      const clients = kept.has('web') || kept.has('mobile');
      assert.equal(existsSync(at('components/HeroScreens.astro')), clients, 'screens');
      assert.equal(read('components/Hero.astro').includes('<HeroScreens'), clients, 'screens');
      if (clients) {
        const screens = read('components/HeroScreens.astro');
        assert.equal(screens.includes('<BrowserHome'), kept.has('web'), 'browser');
        assert.equal(screens.includes('<HomeScreen'), kept.has('mobile'), 'phone');
      }
      assert.equal(read('lib/actions.ts').includes('APP_LINKS_PATH'), kept.has('web'), '/app/');
      assert.equal(read('lib/actions.ts').includes('#get-started'), kept.has('mobile'), 'stores');
      assert.equal(existsSync(at('components/GetStarted.astro')), clients, 'get started');
      if (clients) {
        assert.equal(
          read('components/GetStarted.astro').includes('<StoreBadges'),
          kept.has('mobile'),
          'badges',
        );
      }
      assert.equal(existsSync(at('components/Capabilities.astro')), kept.has('marketing'), 'shows');
      assert.equal(read('components/Home.astro').includes('<CallToAction'), kept.has('marketing'));
      assert.equal(existsSync(at('pages/delete-account.astro')), kept.has('api'), 'deletion');
      assert.equal(existsSync(at('pages/open-in-app.astro')), kept.has('mobile'), 'open-in-app');
    });
  }
});

/**
 * Copies the template's files (what git would ship, nothing ignored) to a
 * fresh folder outside any repository.
 * @returns {string}
 */
function copyTemplate() {
  const root = mkdtempSync(join(scratch, 'template-'));
  for (const file of projectFiles(REPO)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    cpSync(join(REPO, file), join(root, file));
  }
  return root;
}

describe('every profile of the template', () => {
  const inGit = (() => {
    try {
      execFileSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd: REPO, stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  })();

  const keeps = readManifest(REPO).targets;
  for (const profile of Object.keys(PROFILES)) {
    // A project shaped to a profile can only be shaped further to the
    // profiles within it.
    const reachable = (PROFILES[profile] ?? []).every((name) => keeps.includes(name));
    const skip = !inGit
      ? 'not a git checkout'
      : !reachable && `this project dropped part of ${profile}`;
    it(`${profile}: leaves nothing that refers to a dropped target`, { skip }, () => {
      const root = copyTemplate();
      const { kept } = resolveTargets({ profile });
      applyPlan(root, planInit(root, kept), { profile });
      const findings = checkProject(root);
      assert.deepEqual(
        findings.map(
          ({ file, line, message }) => `${file}${line ? `:${String(line)}` : ''}: ${message}`,
        ),
        [],
      );
      // Its observability/ holds the signals of its own targets, every one
      // consistent (catalogs, dashboards, rules, tests, runbook sections of
      // the shaped docs): pnpm observability:check without Docker.
      if (checkRepository) assert.deepEqual(checkRepository(root).problems, []);
      assert.deepEqual(signalsOfDroppedTargets(root, kept), [], profile);
    });
  }
});

describe('projectFiles', () => {
  it('lists the text files only, and every file with binary', () => {
    const dir = mkdtempSync(join(tmpdir(), 'prometeo-files-'));
    try {
      mkdirSync(join(dir, 'public'));
      writeFileSync(join(dir, 'public', 'og.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
      writeFileSync(join(dir, 'index.html'), '<!doctype html>\n');
      assert.deepEqual(projectFiles(dir), ['index.html']);
      assert.deepEqual(projectFiles(dir, { binary: true }).sort(), ['index.html', 'public/og.png']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

/**
 * Series that only a target's code records, by the target: a project without
 * that target must not read them anywhere in observability/.
 * @type {Readonly<Record<string, RegExp>>}
 */
const SIGNALS = Object.freeze({
  mobile: /\bapp_(?:push|client_outdated)_/,
  web: /\bapp_web_vitals_/,
});

/**
 * The files of observability/ that name a series of a target `kept` leaves
 * out. Audit Hub's files are left out: its panel reports Web Vitals of its own.
 * @param {string} root
 * @param {readonly string[]} kept
 * @returns {string[]}
 */
function signalsOfDroppedTargets(root, kept) {
  /** @type {string[]} */
  const found = [];
  for (const file of projectFiles(root)) {
    if (!file.startsWith('observability/') || /\/audit-[^/]*$/.test(file)) continue;
    const text = readFileSync(join(root, file), 'utf8');
    for (const [target, series] of Object.entries(SIGNALS)) {
      if (!kept.includes(/** @type {any} */ (target)) && series.test(text)) {
        found.push(`${file}: ${target}`);
      }
    }
  }
  return found;
}
