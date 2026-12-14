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

Returns postcss plugins, run before the config's [`postcss`](../../README.md#postcss) ones and Lightning CSS.

### `stylesheet`

`{ filter, compile(path, { sourcemap }) }`: compiles matching files to `{ css, map?, watchFiles }`, like [`sass()`](sass.md).

### `devServer({ url, addReloadClient })`

Starts a server in watch mode, e.g. a proxy like [`lan()`](lan.md). Returns `{ stop() }`. Pages it serves get live reload from `/__bundler/reload`: route that to `addReloadClient(req, res)`.
