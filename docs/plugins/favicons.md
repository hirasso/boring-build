# `favicons(options)`

Favicons and a webmanifest via [favilib](https://github.com/withpwa/favilib), once per run. With [`hash`](../../README.md#hash): production builds hash the file names, references in the webmanifest and `browserconfig.xml` follow, `manifest.json` lists every file (`"favicons/favicon.svg": "favicons/favicon-<hash>.svg"`). `favicon.ico` in [`ico`](#ico) keeps its name.

```sh
pnpm add -D favilib --allow-build=sharp
```

```js
favicons({
  src: process.env.APP_ICON,
  name: process.env.APP_NAME,
  shortName: process.env.APP_NAME_SHORT,
  ico: 'web',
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

### `ico`

Optional, Type: `string`. Another folder for `favicon.ico`, e.g. the web root.

### `favilib`

Optional, Type: `object`. More [favilib](https://github.com/withpwa/favilib) options (`themes`, `background`, `icons`, …).
