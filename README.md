# boring-bundler

[![Latest Version on npm](https://img.shields.io/npm/v/boring-bundler.svg?color=3ef09d)](https://www.npmjs.com/package/boring-bundler)
[![Test Status](https://img.shields.io/github/actions/workflow/status/hirasso/boring-bundler/tests.yml?label=tests&color=3ef09d)](https://github.com/hirasso/boring-bundler/actions/workflows/tests.yml)
[![Test Coverage](https://img.shields.io/badge/coverage-100%25-3ef09d)](https://github.com/hirasso/boring-bundler/actions/workflows/tests.yml)

"No BS" bundler for sites whose HTML comes from a server. fixed-name bundles, live reload with CSS injection, LAN proxy for phones

<img width="1642" height="1390" alt="CleanShot 2026-12-14 at 00 32 21" src="https://github.com/user-attachments/assets/cdc78b94-a26d-4ebd-8d5b-7b6a3a1b7b0e" />

## Features

- Familiar API leaning on Vite
- Live reload with CSS injection
- No "is the dev server running?" dance, like with Vite
- No difference between dev and prod builds, except optimizations
- `http`/`https`-agnostic ("just works")
- Fixed-name bundles (`main.ts` produces `main.js`, without hash in the filename). Append a version query string yourself for cache busting, e.g. `main.js?v={{filemtime}}`
- Bundled first-party [plugins](#plugins): compile Tailwind CSS and Sass, access your site via LAN, generate favicons, copy static files
- Automatic CSS and JS transpilation (sensible defaults, customizable via `.browserslistrc`)

## Install

```sh
pnpm add -D boring-bundler --allow-build=esbuild
```

`--allow-build` saves pnpm's build script decision to `pnpm-workspace.yaml`, else pnpm stops and asks.

Node: see `engines` in `package.json`. Targets come from the project's browserslist config.

Optional features need their own packages. Missing ones stop the build with the exact install command:

| Feature | Packages |
| --- | --- |
| [`sass()`](docs/sass.md) | `sass` (pnpm: add `--allow-build='!@parcel/watcher'`, unused) |
| [`tailwindcss()`](docs/tailwindcss.md) | `tailwindcss @tailwindcss/postcss` |
| [`favicons()`](docs/favicons.md) | `favilib` (pnpm: add `--allow-build=sharp`) |

## Usage

```sh
boring           # watch mode with live reload; production build on exit (Ctrl+C)
boring build     # build once, minified
boring --config path/to/boring.config.ts
```

Config: `boring.config.ts` in the cwd (`boring.config.mts` if your `package.json` has no `"type": "module"`). Node only strips types: use `import type` for types and no enums or namespaces. `.env`, `.env.local`, `.env.[mode]` and `.env.[mode].local` in the cwd are loaded into `process.env` first, like in Vite: later files win, variables already set win over all.

```js
import { defineConfig, tailwindcss } from 'boring-bundler';

export default defineConfig({
  input: ['resources/js/*.ts', 'resources/css/[!_]*.css'],
  outDir: 'assets/dist',
  plugins: [tailwindcss()],
});
```

`defineConfig` also takes a function: `({ command, mode }) => config` (`command`: `serve` | `build`, `mode`: `development` | `production`).

## Options

### `input`

Required, Type: `string | string[]`. Entry files or glob patterns.

### `outDir`

Required, Type: `string`. Output folder, flat: file names = entry names (no hashes, no subfolders).

### `emptyOutDir`

Optional, Type: `boolean`, Default: `true`. Wipe `outDir` first. Never outside the project.

### `format`

Optional, Type: `'esm' | 'iife'`, Default: `'esm'`. `'iife'` for classic scripts (older sites).

`esm` output is loaded as a module: `<script type="module">`, in WordPress `wp_enqueue_script_module()`.

### `splitting`

Optional, Type: `boolean`, Default: on for `esm`. Shared + dynamic-import chunks (`[name]-[hash].js`).

### `refresh`

Optional, Type: `string | string[]`. Globs that reload the browser on change, e.g. `'**/*.php'` (`node_modules`, `vendor`, `outDir` ignored).

### `url`

Optional, Type: `string`. Site URL: printed on start, proxied by [`lan()`](docs/lan.md).

### `reloadPort`

Optional, Type: `number`, Default: random free port. Live reload server port. With `url`, the page connects to `<url protocol + host>:<reloadPort>`.

### `plugins`

Optional, Type: `PluginOption[]`. [Bundled plugins](#plugins) and esbuild plugins. Falsy values are skipped, arrays flattened: `[isProduction && favicons(…)]`.

### `esbuild`

Optional, Type: `esbuild.BuildOptions`. Extra esbuild options, merged last (`loader` and `define` are merged).

### `css.presetEnv`

Optional, Type: `object`. [`postcss-preset-env` options](https://github.com/csstools/postcss-plugins/tree/main/plugin-packs/postcss-preset-env#options), e.g. `{ stage: 3 }`.

### `css.postcss`

Optional, Type: `AcceptedPlugin[]`. Postcss plugins. They run after the bundler plugins' ones (e.g. tailwindcss), but before `postcss-preset-env`, which is always last.

## Notes

Bundled code gets `process.env.NODE_ENV` and `import.meta.env.MODE`, `.DEV`, `.PROD`, like in Vite.

Dev builds connect to the live reload server via a banner script. Only stylesheets changed → CSS is injected, else the page reloads.

## Plugins

- [`tailwindcss()`](docs/tailwindcss.md): Tailwind CSS v4
- [`sass(options)`](docs/sass.md): Sass (`.scss`, `.sass`)
- [`lan(options)`](docs/lan.md): access the site from phones and other devices on the LAN
- [`copy(targets)`](docs/copy.md): copy static files into `outDir`
- [`favicons(options)`](docs/favicons.md): favicons and a webmanifest
- [Custom plugins](docs/custom-plugins.md): esbuild plugins and bundler hooks

## Example configs

### WordPress theme in DDEV, with LAN access

```js
import { defineConfig, tailwindcss, lan } from 'boring-bundler';

export default defineConfig({
  input: ['resources/js/*.ts', 'resources/css/[!_]*.css'],
  outDir: 'web/app/themes/site/assets/dist',
  refresh: ['web/app/themes/site/**/*.php'],
  url: process.env.DDEV_PRIMARY_URL,
  plugins: [
    tailwindcss(),
    lan({
      /** passed in by `just watch`: the container sees neither the host's LAN IP nor its mapped port */
      accessUrl: process.env.LAN_URL,
    }),
  ],
});
```

### Older WordPress theme, classic scripts

```js
export default defineConfig({
  input: ['resources/js/*.js', 'resources/css/[!_]*.scss'],
  outDir: 'web/app/themes/site/assets/dist',
  format: 'iife',
  plugins: [sass()],
  refresh: ['web/app/themes/site/**/*.php'],
});
```

### WordPress plugin in DDEV, live reload only

The page connects to `https://<project>.ddev.site:35729`: expose the port via `web_extra_exposed_ports` in `.ddev/config.yaml`.

```js
export default defineConfig({
  input: 'assets-src/*.{js,scss}',
  outDir: 'assets/dist',
  refresh: '**/*.php',
  url: process.env.DDEV_PRIMARY_URL,
  reloadPort: process.env.DDEV_PRIMARY_URL ? 35729 : undefined,
  plugins: [sass()],
});
```

### Herd

```js
export default defineConfig({
  input: 'resources/js/app.ts',
  outDir: 'public/build',
  refresh: 'resources/views/**/*.php',
  url: 'https://my-site.test',
  plugins: [lan({ proxy: 'http://localhost:60' })],
});
```

## Development

```sh
pnpm test       # node:test, fixture in tmp/. Fails below 100% coverage (lines, branches, functions; browser-only code: `node:coverage disable`)
pnpm typecheck
pnpm lint       # oxlint + ESLint Stylistic (--fix: lint:fix), on commit via lefthook (once: pnpm exec lefthook install)
pnpm fallow     # dead code, duplication, complexity (https://fallow.tools)
pnpm demo       # watch mode on demo/, to see the CLI output (demo/README.md)
```
