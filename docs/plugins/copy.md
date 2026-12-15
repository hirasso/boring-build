# `copy(targets)`

Copies files into `outDir`, once per run (after `emptyOutDir`; not on changes in watch mode). Symlinks are followed (pnpm). With [`hash`](../../README.md#hash): production builds hash the file names (`static/logo-<hash>.svg`), `manifest.json` lists every file (`"static/logo.svg": "static/logo-<hash>.svg"`). Files that reference each other by name break then.

```js
copy([
  /** a folder: its contents */
  { src: 'resources/static', dest: 'static' },
  /** a glob: paths below its static part are kept, here `static/lazysizes/plugins/…` */
  { src: 'node_modules/lazysizes/**/*.js', dest: 'static/lazysizes' },
  /** a file */
  { src: 'resources/robots.txt', dest: '.' },
]);
```

## Options

An array of targets:

### `src`

Required, Type: `string`. Folder (copies its contents), file or glob. A `src` without matches stops the build.

### `dest`

Required, Type: `string`. Folder in `outDir`.
