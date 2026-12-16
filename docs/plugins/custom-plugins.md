# Custom plugins

Plain esbuild plugins. `setup` runs once per run, so one-off steps go there; `onStart`/`onEnd` run on every rebuild.

```js
import { writeFileSync } from 'node:fs';

/** @type {import('esbuild').Plugin} */
const buildInfo = {
  name: 'build-info',
  setup() {
    writeFileSync('assets/dist/build.txt', new Date().toISOString());
  },
};

export default defineConfig({ /* … */ plugins: [buildInfo] });
```

## Bundler hooks

Besides `setup`:

### `postcss()`

Returns postcss plugins, run before the config's [`postcss`](../options.md#postcss) ones and Lightning CSS.

### `stylesheet`

`{ filter, compile(path, { sourcemap }) }`: compiles matching files to `{ css, map?, watchFiles }`, like [`sass()`](sass.md).

### `devServer({ url, addReloadClient })`

Starts a server in watch mode, e.g. a proxy like [`lan()`](lan.md). Returns `{ stop() }`. Pages it serves get live reload from `/__boring/reload`: route that to `addReloadClient(req, res)`.

### `manifest()`

With [`hash`](../options.md#hash): returns files to list in `manifest.json`, `{ name: file }`, both relative to `outDir`, e.g. `{ 'img/logo.svg': 'img/logo-<hash>.svg' }`. Called after every build, may be async. In dev builds (fixed names) the bundler appends `?v=<content hash>`.

### `dependencies`

Packages the plugin uses outside of imports, e.g. `['lazysizes']` for a `copy()` from `node_modules/lazysizes`. [`knipConfig()`](../integrations/knip.md) marks them as used.
