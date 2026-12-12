// `pnpm observability:check` and the CI job "Observability as code": the
// dashboards and alert rules of observability/ are code, and are checked like
// code (docs/observability.md#dashboards-and-alerts-as-code).
//
// observability/ holds one set of files per API job (SETS below):
// prometeo:begin api
//   the product API's (apps/api, job "api");
// prometeo:end api
// prometeo:begin web
//   the Web Vitals the web app reports through it (apps/web);
// prometeo:end web
// prometeo:begin mobile
//   the mobile app's push notifications and minimum version, which it
//   records (apps/mobile);
// prometeo:end mobile
// prometeo:begin audit
//   Audit Hub's (apps/audit-api, job "audit-api").
// prometeo:end audit
// A file belongs to the set its name starts with; a set is checked when its
// app exists (scripts/lib/workspace.mjs), and its files must not outlive the
// app (pnpm prometeo init deletes them with it). For each set:
//
//   1. dashboards: valid JSON, unique uids and panel ids, every datasource
//      reference is the dashboard's Prometheus variable, every variable a
//      query uses is defined;
//   2. alerts: a severity (critical or warning), a runbook_url to a section of
//      the set's runbook document that exists, the dashboard_uid of a
//      dashboard of the set, a summary and a description; and at least one
//      unit test in observability/prometheus/tests expects each to fire; no
//      alert name or recorded series is defined twice;
//   3. metric names: every metric a dashboard or rule reads is one its job
//      exports (the set's catalog, observability/<catalog>.json, which each
//      API's metrics-catalog.spec.ts keeps in step with its code) or one a
//      recording rule writes;
//   4. one job each: every series a rule reads is selected with the set's job
//      (job="api"), every series a dashboard reads with its job variable,
//      and that variable lists the set's job only. Both APIs export the same
//      HTTP and runtime metrics to the same backend: an unscoped rule would
//      page for the other API too;
//   5. promtool, from the pinned image of scripts/tool-images/Dockerfile:
//      the Prometheus configuration, the rule files (lint findings fatal),
//      every dashboard expression compiled into a rule file so Prometheus'
//      own parser reads it, and the rules' unit tests. Needs Docker, like
//      pnpm lint:workflows.
//
//   node scripts/check-observability.mjs --update-catalog <prometheus URL> [--app api] [--job api]
//
// rewrites the catalog of an app's API (api: observability/api-metrics.json,
// audit-api: observability/audit-api-metrics.json) from the series a running
// backend holds for its job (the local one: docker compose --profile
// observability, with traffic that exercises every metric;
// docs/observability.md#metric-catalog). Metrics another set of the same job
// lists (the web app's Web Vitals, the mobile app's push notifications) are
// written back to that set's catalog.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { apps } from './lib/workspace.mjs';
import { runTool } from './tool-image.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OBSERVABILITY = join(ROOT, 'observability');
const PROMETHEUS = join(OBSERVABILITY, 'prometheus');
/** The runbook document an alert links to when its set names none. */
const RUNBOOKS = 'docs/incident-response.md';

/**
 * @typedef {{
 *   name: string;
 *   app: string;
 *   job: string;
 *   catalog: string;
 *   files: RegExp;
 *   runbooks: string;
 * }} ObservabilitySet
 *   name: for messages; app: the folder of apps/ whose presence keeps the
 *   set; job: the Prometheus job its series carry (the API's
 *   OTEL_SERVICE_NAME); catalog: the file of observability/ listing the
 *   series the set may read; files: the names of its dashboards, rule files
 *   and tests (observability/grafana/dashboards, prometheus/rules,
 *   prometheus/tests); runbooks: the document its alerts link to.
 */

/** @type {readonly ObservabilitySet[]} */
export const SETS = [
  // prometeo:begin api
  {
    name: 'the product API',
    app: 'api',
    job: 'api',
    catalog: 'api-metrics.json',
    files: /^api-/,
    runbooks: 'docs/incident-response.md',
  },
  // prometeo:end api
  // prometeo:begin web
  {
    // Recorded by the product API (POST /api/telemetry/web-vitals), so its job.
    name: "the web app's Web Vitals",
    app: 'web',
    job: 'api',
    catalog: 'api-web-metrics.json',
    files: /^web-vitals/,
    runbooks: 'docs/incident-response.md',
  },
  // prometeo:end web
  // prometeo:begin mobile
  {
    // Recorded by the product API's code for the mobile app (push
    // notifications, the minimum app version), so its job.
    name: "the mobile app's signals",
    app: 'mobile',
    job: 'api',
    catalog: 'api-mobile-metrics.json',
    files: /^mobile-app/,
    runbooks: 'docs/incident-response.md',
  },
  // prometeo:end mobile
  // prometeo:begin audit
  {
    name: 'Audit Hub',
    app: 'audit-api',
    job: 'audit-api',
    catalog: 'audit-api-metrics.json',
    files: /^audit-/,
    runbooks: 'docs/audit/incident-response.md',
  },
  // prometeo:end audit
];

export const SEVERITIES = ['critical', 'warning'];

/** The datasource reference every panel, query and variable uses. */
export const PROMETHEUS_DATASOURCE = { type: 'prometheus', uid: '${datasource}' };
/** Grafana's own annotation source ("Annotations & Alerts"), present in every dashboard. */
const GRAFANA_DATASOURCE = { type: 'grafana', uid: '-- Grafana --' };

/** Series Prometheus writes itself, readable by any dashboard. */
const BUILTIN_SERIES = new Set(['ALERTS', 'ALERTS_FOR_STATE']);
/** Series a backend writes next to an application's (OTLP resource attributes, alerts). */
const BACKEND_SERIES = new Set([...BUILTIN_SERIES, 'target_info']);

/**
 * Values that stand in for Grafana's built-in variables when a dashboard
 * expression is handed to Prometheus' parser.
 */
const BUILTIN_VARIABLES = new Map([
  ['__rate_interval', '5m'],
  ['__interval', '1m'],
  ['__range', '1h'],
  ['__range_s', '3600'],
  ['__range_ms', '3600000'],
  ['__interval_ms', '60000'],
]);

// PromQL words that look like identifiers but are not metric names.
const PROMQL_WORDS = new Set([
  'and',
  'or',
  'unless',
  'by',
  'without',
  'on',
  'ignoring',
  'group_left',
  'group_right',
  'bool',
  'offset',
  'atan2',
  'inf',
  'nan',
  // Aggregation operators, which may be followed by a by/without clause
  // instead of their parenthesis.
  'sum',
  'avg',
  'min',
  'max',
  'count',
  'group',
  'stddev',
  'stdvar',
  'topk',
  'bottomk',
  'quantile',
  'count_values',
  'limitk',
  'limit_ratio',
]);

/**
 * The anchor GitHub gives a Markdown heading: lowercase, punctuation other
 * than "-" and "_" removed, spaces turned into "-".
 * @param {string} heading
 */
export function slugify(heading) {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

/**
 * Every heading anchor of a Markdown document.
 * @param {string} markdown
 */
export function headingAnchors(markdown) {
  const anchors = new Set();
  let fenced = false;
  for (const line of markdown.split('\n')) {
    if (line.startsWith('```')) fenced = !fenced;
    const heading = fenced ? null : /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading?.[1]) anchors.add(slugify(heading[1]));
  }
  return anchors;
}

/**
 * The metric names a PromQL expression reads. Strings, label matchers,
 * label lists, durations and numbers are removed first; what is left that
 * is not a function call or a PromQL keyword is a metric name.
 * @param {string} expr
 * @returns {string[]}
 */
export function metricNames(expr) {
  const stripped = expr
    .replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`[^`]*`/g, '""')
    .replace(/#[^\n]*/g, '')
    .replace(/\{[^{}]*\}/g, ' ')
    .replace(
      /\b(?:by|without|on|ignoring|group_left|group_right)\s*\([^()]*\)/g,
      (match) => match.split('(')[0] ?? '',
    )
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\boffset\s+-?\w+/g, ' ')
    .replace(/(?<![\w:])(?:0x[0-9a-f]+|\d+(?:\.\d*)?(?:e[-+]?\d+)?|\.\d+(?:e[-+]?\d+)?)/gi, ' ');
  const names = new Set();
  for (const match of stripped.matchAll(/(?<![\w:])([a-zA-Z_:][\w:]*)(\s*\()?/g)) {
    const [, name, call] = match;
    if (name === undefined || call !== undefined) continue;
    if (PROMQL_WORDS.has(name.toLowerCase())) continue;
    names.add(name);
  }
  return [...names];
}

/**
 * A Grafana query with its variables replaced, ready for Prometheus' parser,
 * and the variables it uses that the dashboard does not define.
 * @param {string} expr
 * @param {Map<string, string>} variables name -> stand-in value
 * @returns {{ expr: string; undefined: string[] }}
 */
export function interpolate(expr, variables) {
  /** @type {Set<string>} */
  const missing = new Set();
  const value = (/** @type {string} */ name, /** @type {string} */ match) => {
    // "${1}" is a capture group of label_replace, not a variable.
    if (/^\d+$/.test(name)) return match;
    const known = BUILTIN_VARIABLES.get(name) ?? variables.get(name);
    if (known === undefined) {
      missing.add(name);
      return match;
    }
    return known;
  };
  const replaced = expr.replace(
    /\$\{(\w+)(?::[^}]*)?\}|\[\[(\w+)(?::[^\]]*)?\]\]|\$(\w+)/g,
    (match, braced, bracketed, plain) => value(braced ?? bracketed ?? plain, match),
  );
  return { expr: replaced, undefined: [...missing] };
}

/**
 * The PromQL inside a Prometheus variable query: label_values(<selector>,
 * <label>) reads a selector, query_result(<expr>) an expression.
 * @param {unknown} query
 * @returns {string | undefined} undefined when the query reads no series
 */
export function variableExpression(query) {
  const text =
    typeof query === 'string'
      ? query
      : typeof query === 'object' && query !== null && 'query' in query
        ? String(query.query)
        : '';
  const labelValues = /^\s*label_values\(\s*(.+?)\s*,\s*[\w.]+\s*\)\s*$/s.exec(text);
  if (labelValues) return labelValues[1];
  if (/^\s*label_values\(\s*[\w.]+\s*\)\s*$/.test(text)) return undefined;
  const queryResult = /^\s*query_result\(\s*(.+)\s*\)\s*$/s.exec(text);
  if (queryResult) return queryResult[1];
  throw new Error(`unsupported variable query "${text}" (label_values or query_result)`);
}

/**
 * @typedef {{ file: string; where: string; expr: string }} Expression
 * @typedef {{
 *   uid: string;
 *   problems: string[];
 *   expressions: Expression[];
 *   queries: Expression[];
 *   jobQuery: string | undefined;
 * }} DashboardReport
 *   expressions: every PromQL expression, with variables replaced by
 *   stand-ins; queries: the same as written, variables included, except the
 *   job variable's own, which is jobQuery (undefined without that variable).
 */

/**
 * Checks one dashboard and collects its PromQL expressions, with variables
 * replaced by stand-ins.
 * @param {any} dashboard parsed JSON
 * @param {string} file for messages
 * @returns {DashboardReport}
 */
export function checkDashboard(dashboard, file) {
  /** @type {string[]} */
  const problems = [];
  /** @type {Expression[]} */
  const expressions = [];
  if (typeof dashboard?.uid !== 'string' || !/^[a-zA-Z0-9-_]{1,40}$/.test(dashboard.uid)) {
    problems.push(`${file}: "uid" must be 1 to 40 letters, digits, "-" or "_"`);
  }
  if (typeof dashboard?.title !== 'string' || dashboard.title.length === 0) {
    problems.push(`${file}: "title" is missing`);
  }

  const variables = /** @type {any[]} */ (dashboard?.templating?.list ?? []);
  const source = variables.find((variable) => variable.name === 'datasource');
  if (source?.type !== 'datasource' || source.query !== 'prometheus') {
    problems.push(
      `${file}: needs a "datasource" variable of type datasource for Prometheus, which every query uses (so the dashboard imports into any Grafana)`,
    );
  }
  /** @type {Map<string, string>} */
  const standIns = new Map();
  for (const variable of variables) {
    // Query and custom variables are matched with =~ or = inside quotes;
    // an interval variable stands for a duration.
    standIns.set(variable.name, variable.type === 'interval' ? '5m' : 'value');
  }

  // Every datasource reference, wherever it is (panels, targets, variables).
  const walk = (/** @type {unknown} */ node, /** @type {string} */ path) => {
    if (Array.isArray(node)) {
      node.forEach((item, index) => walk(item, `${path}[${index}]`));
      return;
    }
    if (typeof node !== 'object' || node === null) return;
    for (const [key, value] of Object.entries(node)) {
      if (key === 'datasource') {
        const ok =
          isSameReference(value, PROMETHEUS_DATASOURCE) ||
          (path.includes('.annotations') && isSameReference(value, GRAFANA_DATASOURCE));
        if (!ok) {
          problems.push(
            `${file}: ${path}.datasource must be ${JSON.stringify(PROMETHEUS_DATASOURCE)}, not ${JSON.stringify(value)}`,
          );
        }
      }
      walk(value, `${path}.${key}`);
    }
  };
  walk(dashboard, '$');

  /** @type {Expression[]} */
  const queries = [];
  /** @type {string | undefined} */
  let jobQuery;
  const add = (/** @type {string} */ where, /** @type {string} */ expr) => {
    const result = interpolate(expr, standIns);
    for (const name of result.undefined) {
      problems.push(`${file}: ${where} uses $${name}, which the dashboard does not define`);
    }
    expressions.push({ file, where, expr: result.expr });
  };

  for (const variable of variables) {
    if (variable.type !== 'query') continue;
    try {
      const expr = variableExpression(variable.query);
      if (expr !== undefined) add(`variable "${variable.name}"`, expr);
      if (variable.name === 'job') jobQuery = expr ?? '';
      else if (expr !== undefined) {
        queries.push({ file, where: `variable "${variable.name}"`, expr });
      }
    } catch (error) {
      problems.push(
        `${file}: variable "${variable.name}": ${/** @type {Error} */ (error).message}`,
      );
    }
  }

  /** @type {Set<number>} */
  const ids = new Set();
  const panels = flattenPanels(dashboard?.panels ?? []);
  for (const panel of panels) {
    if (ids.has(panel.id)) problems.push(`${file}: panel id ${panel.id} is used twice`);
    ids.add(panel.id);
    if (panel.type === 'row') continue;
    const targets = /** @type {any[]} */ (panel.targets ?? []);
    if (targets.length === 0) problems.push(`${file}: panel "${panel.title}" has no query`);
    for (const target of targets) {
      if (typeof target.expr !== 'string' || target.expr.trim() === '') {
        problems.push(`${file}: panel "${panel.title}" query ${target.refId} has no expression`);
        continue;
      }
      const where = `panel "${panel.title}" query ${target.refId}`;
      add(where, target.expr);
      queries.push({ file, where, expr: target.expr });
    }
  }
  return { uid: dashboard?.uid, problems, expressions, queries, jobQuery };
}

/**
 * The series an expression reads without naming one of `jobs` in an exact
 * job matcher (job="api"). A name right after a quote (label_replace's
 * arguments) is a string, not a selector.
 * @param {string} expr
 * @param {Set<string>} series the series the set's job exports
 * @param {string[]} jobs accepted values of the matcher ("$job" for a
 *   dashboard's variable)
 * @returns {string[]} the names read without that matcher
 */
export function unscopedSelectors(expr, series, jobs) {
  /** @type {Set<string>} */
  const unscoped = new Set();
  const code = expr.replace(/#[^\n]*/g, '');
  for (const match of code.matchAll(/(?<![\w:"'`])([a-zA-Z_:][\w:]*)(?![\w:])\s*(\{[^{}]*\})?/g)) {
    const [, name = '', braces = ''] = match;
    if (!series.has(name)) continue;
    const values = [...braces.matchAll(/\bjob\s*=\s*"([^"]*)"/g)].map(([, value]) => value ?? '');
    if (!values.some((value) => jobs.includes(value))) unscoped.add(name);
  }
  return [...unscoped];
}

/**
 * @param {any[]} panels
 * @returns {any[]}
 */
function flattenPanels(panels) {
  return panels.flatMap((panel) => [panel, ...flattenPanels(panel.panels ?? [])]);
}

/**
 * @param {unknown} value
 * @param {{ type: string; uid: string }} expected
 */
function isSameReference(value, expected) {
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.keys(value).length === 2 &&
    /** @type {any} */ (value).type === expected.type &&
    /** @type {any} */ (value).uid === expected.uid
  );
}

/**
 * @typedef {{ alert?: string; record?: string; expr: string; labels?: Record<string, string>; annotations?: Record<string, string> }} Rule
 * @typedef {{ name: string; rules: Rule[] }} RuleGroup
 */

/**
 * Checks the alerts of one rule file against the runbooks and dashboards.
 * @param {RuleGroup[]} groups
 * @param {string} file
 * @param {{ anchors: Set<string> | undefined; dashboardUids: Set<string>; runbooks?: string }} context
 *   runbooks: the document whose headings the anchors are (default
 *   docs/incident-response.md); anchors undefined: that document is missing,
 *   reported once by the caller, so no runbook_url is checked here
 */
export function checkAlerts(groups, file, { anchors, dashboardUids, runbooks = RUNBOOKS }) {
  /** @type {string[]} */
  const problems = [];
  for (const group of groups) {
    for (const rule of group.rules) {
      if (rule.alert === undefined) continue;
      const where = `${file}: alert ${rule.alert}`;
      const severity = rule.labels?.severity;
      if (severity === undefined || !SEVERITIES.includes(severity)) {
        problems.push(`${where}: label "severity" must be one of ${SEVERITIES.join(', ')}`);
      }
      for (const key of ['summary', 'description']) {
        if (!rule.annotations?.[key]) problems.push(`${where}: annotation "${key}" is missing`);
      }
      const runbook = rule.annotations?.runbook_url ?? '';
      const anchor = runbook.startsWith(`${runbooks}#`) ? runbook.slice(runbooks.length + 1) : '';
      if (anchors !== undefined && !anchors.has(anchor)) {
        problems.push(
          `${where}: runbook_url "${runbook}" must be ${runbooks}#<section>, a heading that exists`,
        );
      }
      const uid = rule.annotations?.dashboard_uid ?? '';
      if (!dashboardUids.has(uid)) {
        problems.push(
          `${where}: dashboard_uid "${uid}" is not a dashboard of observability/grafana`,
        );
      }
    }
  }
  return problems;
}

/**
 * The series names a catalog entry stands for.
 * @param {string} name
 * @param {{ type: string }} metric
 */
export function seriesNames(name, metric) {
  return metric.type === 'histogram' ? [`${name}_bucket`, `${name}_count`, `${name}_sum`] : [name];
}

/**
 * A rule file holding every dashboard expression as a recording rule, one
 * group per query, so promtool parses them and names the panel of any error.
 * @param {Expression[]} expressions
 */
export function dashboardRuleFile(expressions) {
  return stringifyYaml({
    groups: expressions.map(({ file, where, expr }, index) => ({
      name: `${index + 1}: ${file} ${where}`,
      rules: [{ record: `dashboard:expression:${index + 1}`, expr }],
    })),
  });
}

/**
 * The alerts that some unit test expects to fire.
 * @param {any[]} testFiles parsed test files
 */
export function testedAlerts(testFiles) {
  const tested = new Set();
  for (const testFile of testFiles) {
    for (const test of testFile?.tests ?? []) {
      for (const alertTest of test.alert_rule_test ?? []) {
        if ((alertTest.exp_alerts ?? []).length > 0) tested.add(alertTest.alertname);
      }
    }
  }
  return tested;
}

/**
 * The catalog of observability/api-metrics.json from a series listing: one
 * entry per metric with its type and attribute labels (resource labels such
 * as job, instance or service_version are the deployment's, not the metric's).
 * @param {Record<string, string>[]} series
 * @param {Set<string>} resourceLabels
 */
export function catalogFromSeries(series, resourceLabels) {
  /** @type {Map<string, { suffixes: Set<string>; labels: Set<string> }>} */
  const byBase = new Map();
  for (const labels of series) {
    const name = labels.__name__ ?? '';
    // Recording rules (level:metric:operation), alerts and the resource
    // series target_info are written by the backend, not exported by the API.
    if (name.includes(':') || BACKEND_SERIES.has(name)) continue;
    const histogramPart = /^(.+)_(bucket|count|sum)$/.exec(name);
    const base = histogramPart?.[1] ?? name;
    const entry = byBase.get(base) ?? { suffixes: new Set(), labels: new Set() };
    entry.suffixes.add(histogramPart?.[2] ?? '');
    for (const label of Object.keys(labels)) {
      if (label !== '__name__' && label !== 'le' && !resourceLabels.has(label)) {
        entry.labels.add(label);
      }
    }
    byBase.set(base, entry);
  }
  /** @type {Record<string, { type: string; labels: string[] }>} */
  const metrics = {};
  for (const [base, { suffixes, labels }] of [...byBase].sort(([a], [b]) => a.localeCompare(b))) {
    const histogram = suffixes.has('bucket') && suffixes.has('count') && suffixes.has('sum');
    // A histogram's parts arrive together; a lone "_count" is a metric of its own.
    if (!histogram && !suffixes.has('')) {
      for (const suffix of suffixes) {
        metrics[`${base}_${suffix}`] = { type: 'gauge', labels: [...labels].sort() };
      }
      continue;
    }
    metrics[base] = {
      type: histogram ? 'histogram' : base.endsWith('_total') ? 'counter' : 'gauge',
      labels: [...labels].sort(),
    };
  }
  return metrics;
}

/** @param {string} path */
function readYaml(path) {
  return parseYaml(readFileSync(path, 'utf8'));
}

/** @param {string} dir @param {RegExp} pattern */
function filesIn(dir, pattern) {
  return readdirSync(dir)
    .filter((file) => pattern.test(file))
    .sort()
    .map((file) => join(dir, file));
}

/** @param {string} path */
const display = (path) => relative(ROOT, path).replaceAll('\\', '/');

/** The resource attributes the backend promotes to labels, as label names. */
function resourceLabels() {
  const config = readYaml(join(PROMETHEUS, 'prometheus.yaml'));
  return new Set([
    'job',
    'instance',
    ...(config?.otlp?.promote_resource_attributes ?? []).map((/** @type {string} */ name) =>
      name.replace(/[^\w]/g, '_'),
    ),
  ]);
}

/**
 * The set a file of observability/ belongs to, by its name.
 * @param {string} name
 * @param {readonly ObservabilitySet[]} [sets]
 */
export function setOf(name, sets = SETS) {
  return sets.find((set) => set.files.test(name));
}

/**
 * The series names a catalog lists.
 * @param {{ metrics: Record<string, { type: string }> }} catalog
 */
function catalogSeries(catalog) {
  return Object.entries(catalog.metrics ?? {}).flatMap(([name, metric]) =>
    seriesNames(name, metric),
  );
}

/**
 * Rewrites the catalog of an app's API from the series a backend holds for
 * its job. Metrics that another present set of the same job lists (the web
 * app's Web Vitals, the mobile app's push notifications and minimum version,
 * which the product API records) go back to that set's catalog; every other
 * metric goes to the app's.
 * @param {string} url Prometheus base URL
 * @param {string} app
 * @param {string | undefined} job the job, when OTEL_SERVICE_NAME is not the set's
 */
async function updateCatalog(url, app, job) {
  const present = new Set(apps());
  const primary = SETS.find((set) => set.app === app);
  if (primary === undefined || !present.has(app)) {
    const choices = SETS.filter((set) => present.has(set.app)).map((set) => set.app);
    throw new Error(`--app ${app}: no API of this repository; one of ${choices.join(', ')}`);
  }
  const selected = job ?? primary.job;
  const endpoint = new URL('api/v1/series', url.endsWith('/') ? url : `${url}/`);
  endpoint.searchParams.set('match[]', `{job="${selected}"}`);
  const response = await fetch(endpoint);
  if (!response.ok) throw new Error(`${endpoint} answered ${response.status}`);
  const { data } = /** @type {{ data: Record<string, string>[] }} */ (await response.json());
  const metrics = catalogFromSeries(data, resourceLabels());

  const siblings = SETS.filter(
    (set) => set !== primary && set.job === primary.job && present.has(set.app),
  );
  /** @type {Map<string, Record<string, { type: string; labels: string[] }>>} */
  const byCatalog = new Map([primary, ...siblings].map((set) => [set.catalog, {}]));
  /** @type {Map<string, string>} metric -> the sibling catalog that lists it */
  const owner = new Map();
  for (const set of siblings) {
    const listed = JSON.parse(readFileSync(join(OBSERVABILITY, set.catalog), 'utf8'));
    for (const name of Object.keys(listed.metrics ?? {})) owner.set(name, set.catalog);
  }
  for (const [name, metric] of Object.entries(metrics)) {
    const entries = byCatalog.get(owner.get(name) ?? primary.catalog);
    if (entries !== undefined) entries[name] = metric;
  }

  // Written as Prettier formats it, so `pnpm format:check` stays green.
  const prettier = await import('prettier');
  for (const [catalog, entries] of byCatalog) {
    const path = join(OBSERVABILITY, catalog);
    const current = JSON.parse(readFileSync(path, 'utf8'));
    const options = (await prettier.resolveConfig(path)) ?? {};
    const json = JSON.stringify({ ...current, metrics: entries });
    writeFileSync(path, await prettier.format(json, { ...options, filepath: path }));
    console.log(`${display(path)}: ${Object.keys(entries).length} metrics of job "${selected}".`);
  }
}

/**
 * Steps 1 to 4, without Docker: what is wrong in the observability/ files of
 * a repository laid out like this one (scripts/check-observability.test.mjs
 * runs it on this repository and on broken copies of it).
 * @param {string} [root]
 * @param {{ apps?: string[] }} [options] the apps the repository has (default:
 *   the folders of root/apps, scripts/lib/workspace.mjs)
 */
export function checkRepository(root = ROOT, options = {}) {
  const present = new Set(options.apps ?? apps(pathToFileURL(join(root, '/'))));
  const observability = join(root, 'observability');
  const prometheus = join(observability, 'prometheus');
  const show = (/** @type {string} */ path) => relative(root, path).replaceAll('\\', '/');
  /** @type {string[]} */
  const problems = [];
  const sets = SETS.filter((set) => present.has(set.app));

  /**
   * The files of a folder, each with its set; a file of no set, or of a set
   * whose app this repository does not have, is a problem.
   * @param {string} dir
   * @param {RegExp} pattern
   * @returns {{ path: string; file: string; set: ObservabilitySet }[]}
   */
  const owned = (dir, pattern) => {
    /** @type {{ path: string; file: string; set: ObservabilitySet }[]} */
    const result = [];
    for (const path of existsSync(dir) ? filesIn(dir, pattern) : []) {
      const file = show(path);
      const set = setOf(basename(path));
      if (set === undefined) {
        problems.push(
          `${file}: belongs to no set of scripts/check-observability.mjs (SETS): name it after its API, like the files next to it`,
        );
      } else if (!present.has(set.app)) {
        problems.push(
          `${file}: belongs to ${set.name}, and apps/${set.app} does not exist: delete it (pnpm prometeo init does)`,
        );
      } else {
        result.push({ path, file, set });
      }
    }
    return result;
  };

  // Catalogs: one per present set, nothing else at the top of observability/.
  /** @type {Map<string, Set<string>>} job -> the series it exports */
  const exported = new Map();
  /** @type {Map<string, string[]>} job -> its catalog files, for messages */
  const catalogsOf = new Map();
  for (const path of existsSync(observability) ? filesIn(observability, /\.json$/) : []) {
    const set = SETS.find((candidate) => candidate.catalog === basename(path));
    if (set === undefined) {
      problems.push(
        `${show(path)}: is no metric catalog of scripts/check-observability.mjs (SETS)`,
      );
    } else if (!present.has(set.app)) {
      problems.push(
        `${show(path)}: belongs to ${set.name}, and apps/${set.app} does not exist: delete it (pnpm prometeo init does)`,
      );
    }
  }
  for (const set of sets) {
    const path = join(observability, set.catalog);
    const file = show(path);
    catalogsOf.set(set.job, [...(catalogsOf.get(set.job) ?? []), file]);
    if (!existsSync(path)) {
      problems.push(`${file}: missing: the catalog of the series ${set.name} may read`);
      continue;
    }
    const catalog = JSON.parse(readFileSync(path, 'utf8'));
    if (catalog.job !== set.job) {
      problems.push(`${file}: "job" must be "${set.job}", the job of ${set.name}`);
    }
    const series = exported.get(set.job) ?? new Set();
    for (const name of catalogSeries(catalog)) series.add(name);
    exported.set(set.job, series);
  }
  const exportedBy = (/** @type {string} */ job) => exported.get(job) ?? new Set();

  // Dashboards.
  /** @type {(Expression & { set: ObservabilitySet })[]} */
  const expressions = [];
  /** @type {Map<string, string>} */
  const uids = new Map();
  /** @type {Map<ObservabilitySet, Set<string>>} */
  const setUids = new Map(sets.map((set) => [set, new Set()]));
  for (const { path, file, set } of owned(
    join(observability, 'grafana', 'dashboards'),
    /\.json$/,
  )) {
    let dashboard;
    try {
      dashboard = JSON.parse(readFileSync(path, 'utf8'));
    } catch (error) {
      problems.push(`${file}: invalid JSON: ${/** @type {Error} */ (error).message}`);
      continue;
    }
    const report = checkDashboard(dashboard, file);
    problems.push(...report.problems);
    expressions.push(...report.expressions.map((expression) => ({ ...expression, set })));
    const other = uids.get(report.uid);
    if (other !== undefined) problems.push(`${file}: uid "${report.uid}" is also used by ${other}`);
    uids.set(report.uid, file);
    setUids.get(set)?.add(report.uid);

    // One job: the variable lists the set's job, every query reads through it.
    const scope = report.jobQuery === undefined ? [set.job] : ['$job', set.job];
    if (report.jobQuery !== undefined && !hasJobMatcher(report.jobQuery, set.job)) {
      problems.push(
        `${file}: variable "job" must list the job of ${set.name} only: select job="${set.job}" in its query`,
      );
    }
    for (const { where, expr } of report.queries) {
      for (const name of unscopedSelectors(expr, exportedBy(set.job), scope)) {
        problems.push(
          `${file}: ${where} reads "${name}" without job="${scope[0]}": it would show another API's series`,
        );
      }
    }
  }
  const dashboardExpressions = expressions.map(({ file, where, expr }) => ({ file, where, expr }));

  // Rules: alerts against runbooks and dashboards; recorded series; one job.
  /** @type {Map<string, Set<string> | undefined>} runbook document -> its anchors */
  const anchorsOf = new Map();
  for (const set of sets) {
    if (anchorsOf.has(set.runbooks)) continue;
    const path = join(root, set.runbooks);
    if (existsSync(path)) {
      anchorsOf.set(set.runbooks, headingAnchors(readFileSync(path, 'utf8')));
    } else {
      anchorsOf.set(set.runbooks, undefined);
      problems.push(`${set.runbooks}: missing: the runbooks the alerts of ${set.name} link to`);
    }
  }
  /** @type {Set<string>} */
  const recorded = new Set();
  /** @type {Map<string, string>} recorded series (name and labels) -> file */
  const recordedIn = new Map();
  /** @type {Map<string, ObservabilitySet>} */
  const alerts = new Map();
  /** @type {Map<string, string>} */
  const alertFiles = new Map();
  const ruleFiles = owned(join(prometheus, 'rules'), /\.ya?ml$/);
  for (const { path, file, set } of ruleFiles) {
    const groups = /** @type {RuleGroup[]} */ (readYaml(path)?.groups ?? []);
    problems.push(
      ...checkAlerts(groups, file, {
        anchors: anchorsOf.get(set.runbooks),
        dashboardUids: setUids.get(set) ?? new Set(),
        runbooks: set.runbooks,
      }),
    );
    for (const rule of groups.flatMap((group) => group.rules)) {
      const where = rule.alert ?? rule.record ?? '?';
      if (rule.record !== undefined) {
        recorded.add(rule.record);
        const labels = Object.entries(rule.labels ?? {}).sort(([a], [b]) => a.localeCompare(b));
        const key = `${rule.record}${JSON.stringify(labels)}`;
        const other = recordedIn.get(key);
        if (other !== undefined) {
          problems.push(
            `${file}: ${rule.record} ${JSON.stringify(Object.fromEntries(labels))} is also recorded by ${other}: give each its own labels (slo)`,
          );
        }
        recordedIn.set(key, file);
      }
      if (rule.alert !== undefined) {
        const other = alertFiles.get(rule.alert);
        if (other !== undefined) {
          problems.push(`${file}: alert ${rule.alert} is also defined in ${other}`);
        }
        alertFiles.set(rule.alert, file);
        alerts.set(rule.alert, set);
      }
      expressions.push({ file, where, expr: rule.expr, set });
      for (const name of unscopedSelectors(rule.expr, exportedBy(set.job), [set.job])) {
        problems.push(
          `${file}: ${where} reads "${name}" without job="${set.job}": it would also read, and alert on, another API's series`,
        );
      }
    }
  }

  // Every alert has a unit test that makes it fire.
  const testFiles = owned(join(prometheus, 'tests'), /\.ya?ml$/);
  const tested = testedAlerts(testFiles.map(({ path }) => readYaml(path)));
  for (const alert of alerts.keys()) {
    if (!tested.has(alert)) {
      problems.push(
        `alert ${alert}: no unit test in observability/prometheus/tests expects it to fire`,
      );
    }
  }

  // Metric names: exported by the set's job, or written by a recording rule.
  for (const { file, where, expr, set } of expressions) {
    for (const name of metricNames(expr)) {
      if (BUILTIN_SERIES.has(name) || recorded.has(name) || exportedBy(set.job).has(name)) {
        continue;
      }
      const catalogs = (catalogsOf.get(set.job) ?? []).join(', ');
      problems.push(
        `${file}: ${where} reads "${name}", which the job "${set.job}" does not export (${catalogs}) and no recording rule writes`,
      );
    }
  }

  // Relative to observability/prometheus, where promtool runs.
  const fromPrometheus = (/** @type {{ path: string }} */ { path }) =>
    relative(prometheus, path).replaceAll('\\', '/');
  return {
    problems,
    summary: `${sets.map((set) => set.name).join(', ')}: ${uids.size} dashboards, ${alerts.size} alerts, ${recorded.size} recorded series, ${expressions.length} expressions reading known metrics of their job`,
    dashboardExpressions,
    ruleFiles: ruleFiles.map(fromPrometheus),
    testFiles: testFiles.map(fromPrometheus),
  };
}

/**
 * Whether an expression selects `job` with an exact matcher.
 * @param {string} expr
 * @param {string} job
 */
function hasJobMatcher(expr, job) {
  return [...expr.matchAll(/\bjob\s*=\s*"([^"]*)"/g)].some(([, value]) => value === job);
}

function check() {
  const { problems, summary, dashboardExpressions, ruleFiles, testFiles } = checkRepository();
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  ${problem}`);
    console.error(`${problems.length} problem(s) in observability/.`);
    return 1;
  }
  console.log(`ok  ${summary}`);

  // promtool: configuration and rule files, dashboard expressions, unit tests.
  // Only observability/prometheus is mounted: the rule files of the
  // configuration resolve next to it, as in the local backend's container.
  // Lint findings (a rule defined twice) fail like errors.
  /** @param {string[]} args @param {string} [input] standard input */
  const promtool = (args, input) =>
    runTool('promtool', args, {
      entrypoint: 'promtool',
      source: PROMETHEUS,
      mount: '/rules',
      input,
    });
  const lint = ['--lint=all', '--lint-fatal'];
  return (
    promtool(['check', 'config', ...lint, 'prometheus.yaml']) ||
    promtool(['check', 'rules', ...lint, ...ruleFiles]) ||
    promtool(['check', 'rules', ...lint], dashboardRuleFile(dashboardExpressions)) ||
    promtool(['test', 'rules', ...testFiles])
  );
}

const isCli = import.meta.url === pathToFileURL(process.argv[1] ?? '').href;
if (isCli) {
  const flag = (/** @type {string} */ name) => {
    const index = process.argv.indexOf(name);
    return index === -1 ? undefined : process.argv[index + 1];
  };
  if (process.argv.includes('--update-catalog')) {
    const url = flag('--update-catalog');
    if (!url) {
      console.error(
        'Usage: node scripts/check-observability.mjs --update-catalog <prometheus URL> [--app api] [--job <job>]',
      );
      process.exit(2);
    }
    await updateCatalog(url, flag('--app') ?? 'api', flag('--job'));
  } else {
    process.exit(check());
  }
}
