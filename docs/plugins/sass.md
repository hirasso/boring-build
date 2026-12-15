# `sass(options)`

Compiles `.scss` and `.sass` files with [dart-sass](https://sass-lang.com/dart-sass/), then the postcss plugins (if any) and Lightning CSS. Sass files without it stop the build with a hint.

Needs `sass`. The first build offers to install it, or install it yourself (required for CI):

```sh
pnpm add -D sass --allow-build='!@parcel/watcher'
```

```js
sass({ silenceDeprecations: ['import'], quietDeps: true });
```

## Options

Sass' [compile options](https://sass-lang.com/documentation/js-api/interfaces/options/), e.g. `quietDeps`, `silenceDeprecations`.

- `loadPaths` are added to `node_modules`
- Source maps follow esbuild's `sourcemap`
