// An Astro site with Tailwind CSS (the landing app): components rendered to HTML
// at build time in Node.js. Their markup is checked for accessibility (the
// jsx-a11y rules, as astro/jsx-a11y/*), their types by `astro check` (the
// package's typecheck), since the TypeScript project service that type-aware
// rules need does not read .astro files; their Tailwind classes against the
// site's own stylesheet.
//
// eslint-plugin-astro loads the jsx-a11y rules from the folder ESLint runs in
// (the site's): the site declares eslint-plugin-jsx-a11y-x (the jsx-a11y
// rules for ESLint 10) among its devDependencies. A missing one fails every
// .astro file with a message that names it.
import { configs as astroConfigs } from 'eslint-plugin-astro';
import betterTailwindcss from 'eslint-plugin-better-tailwindcss';
import globals from 'globals';
import { disableTypeChecked, tsParser } from './typescript.mjs';

/** @typedef {import('./base.mjs').Block} Block */

/**
 * @param {{ cwd: string; entryPoint: string; unlayeredClasses?: string[] }} options
 *   `cwd`: the site's folder; `entryPoint`: its stylesheet, relative to it;
 *   `unlayeredClasses`: classes of that stylesheet outside any @layer (regular
 *   expressions), which the Tailwind rules cannot see
 * @returns {Block[]}
 */
export function astroSite({ cwd, entryPoint, unlayeredClasses = [] }) {
  return [
    ...astroConfigs['flat/recommended'],
    ...astroConfigs['flat/jsx-a11y-recommended'],
    // The frontmatter and the scripts of a component are TypeScript, parsed by
    // this configuration's parser (Astro's would look for one in the folder
    // ESLint runs in).
    {
      name: 'prometeo/astro/parser',
      files: ['**/*.astro'],
      languageOptions: { parserOptions: { parser: tsParser } },
    },
    {
      name: 'prometeo/astro/scripts',
      files: ['**/*.astro/*.ts'],
      languageOptions: { parser: tsParser },
    },
    {
      name: 'prometeo/astro/untyped',
      files: ['**/*.astro', '**/*.astro/*.{js,ts}'],
      extends: [disableTypeChecked],
    },
    {
      name: 'prometeo/astro/site',
      files: ['**/*.{ts,astro}'],
      languageOptions: { globals: globals.node },
      rules: {
        // role="list" on a list without bullets is deliberate: Safari drops the
        // list semantics of a <ul> or <ol> styled with list-style: none.
        'astro/jsx-a11y/no-redundant-roles': ['error', { ul: ['list'], ol: ['list'] }],
      },
    },
    // The Tailwind classes, read against the site's stylesheet (theme and
    // component classes): an unknown, duplicate, conflicting or deprecated
    // class is an error, and so is an order other than Tailwind's, which
    // `eslint --fix` (and so the pre-commit hook) writes. Prettier's Tailwind
    // plugin would sort them too, but it cannot read the syntax tree of
    // prettier-plugin-astro 1.1 (Astro's Rust compiler).
    {
      name: 'prometeo/astro/tailwind',
      files: ['**/*.astro'],
      extends: [betterTailwindcss.configs['recommended-error']],
      settings: {
        'better-tailwindcss': { cwd, entryPoint, detectComponentClasses: true },
      },
      rules: {
        // Line breaks are Prettier's.
        'better-tailwindcss/enforce-consistent-line-wrapping': 'off',
        'better-tailwindcss/no-unknown-classes': ['error', { ignore: unlayeredClasses }],
      },
    },
  ];
}
