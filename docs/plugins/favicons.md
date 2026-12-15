# `favicons(options)`

Favicons and a webmanifest via [favilib](https://github.com/withpwa/favilib), once per run. With [`hash`](../../README.md#hash): production builds hash the file names, references in the webmanifest and `browserconfig.xml` follow, `manifest.json` lists every file (`"favicons/favicon.svg": "favicons/favicon-<hash>.svg"`). The copy in [`copyIcoTo`](#copyicoto) keeps its name.

Needs `favilib`. The first build offers to install it, or install it yourself (required for CI):

```sh
pnpm add -D favilib --allow-build=sharp
```

```js
favicons({
  src: process.env.APP_ICON,
  name: process.env.APP_NAME,
  shortName: process.env.APP_NAME_SHORT,
  copyIcoTo: 'web',
});
```

## Options

### `src`

Required, Type: `string`. Source image, e.g. an svg.

### `name`

Required, Type: `string`. App name in the webmanifest.

### `shortName`

Optional, Type: `string`, Default: `name`. Short app name in the webmanifest.

### `dest`

Optional, Type: `string`, Default: `favicons`. Folder in `outDir`.

### `copyIcoTo`

Optional, Type: `string`. Copy `favicon.ico` to this folder, e.g. the web root (browsers request `/favicon.ico`). Relative to the working directory, not `outDir`.

### `favilib`

Optional, Type: `object`. More [favilib](https://github.com/withpwa/favilib) options (`themes`, `background`, `icons`, …).
