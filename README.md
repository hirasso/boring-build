# boring-bundler

[![Latest Version on npm](https://img.shields.io/npm/v/boring-bundler.svg?color=3ef09d)](https://www.npmjs.com/package/boring-bundler)
[![Test Status](https://img.shields.io/github/actions/workflow/status/hirasso/boring-bundler/tests.yml?label=tests&color=3ef09d)](https://github.com/hirasso/boring-bundler/actions/workflows/tests.yml)
[![Test Coverage](https://img.shields.io/badge/coverage-100%25-3ef09d)](https://github.com/hirasso/boring-bundler/actions/workflows/tests.yml)

"No BS" bundler for sites whose HTML comes from a server. Fixed-name bundles, live reload with CSS injection, LAN proxy for phone access.

<img width="2642" height="1848" alt="CleanShot 2026-12-14 at 00 33 07" src="https://github.com/user-attachments/assets/b13ab07e-03c2-4454-bb01-db02070c2b7d" />

## Features

- Familiar API leaning on Vite
- Live reload with CSS injection
- No "is the dev server running?" dance (unlike Vite)
- No difference between dev and prod builds, except optimizations
- `http`/`https`-agnostic ("just works")
- Fixed-name bundles (`main.ts` produces `main.js`, without hash in the filename). Append a version query string yourself for cache busting, e.g. `main.js?v={{filemtime}}`, or opt into a [manifest](#cachebusting)
- Bundled first-party [plugins](#plugins): compile Tailwind CSS and Sass, access your site via LAN, generate favicons, copy static files
- Automatic CSS and JS transpilation with [Lightning CSS](https://lightningcss.dev) and esbuild (sensible defaults, customizable via `.browserslistrc`)

## Install

```sh
npm i -D boring-bundler
pnpm add -D boring-bundler --allow-build=esbuild
yarn add -D boring-bundler
bun add -d boring-bundler
```

## Usage

```sh
boring dev       # watch mode with live reload; auto-builds for production on exit (Ctrl+C). Default command
boring build     # build once, minified
boring dev --config path/to/boring.config.ts
```

## Config

Put a `boring.config.ts` in your cwd to configure your setup, for example:

```js
import { defineConfig, tailwindcss } from 'boring-bundler';

export default defineConfig({
  input: ['src/js/*.ts', 'src/css/[!_]*.css'],
  outDir: 'public/build',
  plugins: [tailwindcss()],
});
```

More under [docs/recipes.md](docs/recipes.md).

## Agents

The package ships an [AGENTS.md](AGENTS.md) and its docs. Point your agent to it, e.g. from your project's `AGENTS.md`:

```md
Build: boring-bundler, docs in `node_modules/boring-bundler/AGENTS.md`
```

## Options

### `input`

Required, Type: `string | string[]`. Entry files or glob patterns.

### `outDir`

Required, Type: `string`. Output folder, flat: file names = entry names (no hashes unless [`cacheBusting: 'filename'`](#cachebusting), no subfolders).

### `emptyOutDir`

Optional, Type: `boolean`, Default: `true`. Wipe `outDir` first. Never the project root, anything outside it or a folder containing entry files.

### `format`

Optional, Type: `'esm' | 'iife'`, Default: `'esm'`. `esm` bundles must be loaded with `<script type="module">`, `iife` for classic scripts.

### `splitting`

Optional, Type: `boolean`, Default: on for `esm`. Shared + dynamic-import chunks (`[name]-[hash].js`).

### `cacheBusting`

Optional, Type: `'query' | 'filename'`. Writes `outDir/manifest.json`, mapping entry names to the files to load:

| value | entry file | manifest |
| --- | --- | --- |
| `'query'` | `main.js` | `"main.js": "main.js?v=<content hash>"` |
| `'filename'` | `main-<hash>.js` | `"main.js": "main-<hash>.js"` |

Use `'filename'` for CDNs that ignore query strings. Dev builds keep fixed names (CSS injection needs them) and use `'query'` style entries. A CSS bundle imported by a JS entry is listed as `<entry>.css`. Read it on the server, e.g.:

```php
$manifest = json_decode(file_get_contents(__DIR__ . '/build/manifest.json'), true);
$src = '/build/' . $manifest['main.js'];
```

### `refresh`

Optional, Type: `string | string[]`. Globs that reload the browser on change, e.g. `'**/*.php'` (`node_modules`, `vendor`, `outDir` ignored).

### `url`

Optional, Type: `string`. Site URL: printed on start, proxied by [`lan()`](docs/plugins/lan.md).

### `reloadPort`

Optional, Type: `number`, Default: random free port. Live reload server port. With `url`, the page connects to `<url protocol + host>:<reloadPort>`.

### `plugins`

Optional, Type: `PluginOption[]`. [Bundled plugins](#plugins) and esbuild plugins. Falsy values are skipped, arrays flattened: `[command === 'build' && favicons(…)]` ([recipe](docs/recipes.md#config-as-a-function)).

### `esbuild`

Optional, Type: `esbuild.BuildOptions`. Extra esbuild options, merged last (`loader` and `define` are merged).

### `postcss`

Optional, Type: `AcceptedPlugin[]`. Postcss plugins. They run after the bundler plugins' ones (e.g. tailwindcss), but before Lightning CSS, which is always last. Without any postcss plugins, postcss is skipped.

### `lightningcss`

Optional, Type: `object`. [Lightning CSS transform options](https://lightningcss.dev/transpilation.html): `targets` (default: from `.browserslistrc`), `include`, `exclude`, `drafts`, `nonStandard`, `pseudoClasses`, `errorRecovery`. E.g. `{ exclude: Features.LogicalProperties }` (`import { Features } from 'lightningcss'`).

## Plugins

- [`tailwindcss()`](docs/plugins/tailwindcss.md): Tailwind CSS v4
- [`sass(options)`](docs/plugins/sass.md): Sass (`.scss`, `.sass`)
- [`lan(options)`](docs/plugins/lan.md): access the site from phones and other devices on the LAN
- [`copy(targets)`](docs/plugins/copy.md): copy static files into `outDir`
- [`favicons(options)`](docs/plugins/favicons.md): favicons and a webmanifest
- [Custom plugins](docs/plugins/custom-plugins.md): esbuild plugins and bundler hooks

## Notes

Bundled code gets `process.env.NODE_ENV` and `import.meta.env.MODE`, `.DEV`, `.PROD`, like in [Vite](https://vite.dev/guide/env-and-mode). Packages resolve via the `development` or `production` [export condition](https://nodejs.org/api/packages.html#community-conditions-definitions), depending on the mode.

Live reload needs at least one JS bundle on the page: dev builds prepend the client to every JS file.

## Development

```sh
pnpm test       # node:test, fixture in tmp/. Requires 100% coverage, always (lines, branches, functions; browser-only code: `node:coverage disable`)
pnpm typecheck
pnpm lint       # oxlint + ESLint Stylistic (--fix: lint:fix), on commit via lefthook (once: pnpm exec lefthook install)
pnpm fallow     # dead code, duplication, complexity (https://fallow.tools)
pnpm demo       # watch mode on demo/, to see the CLI output (demo/README.md)
```
