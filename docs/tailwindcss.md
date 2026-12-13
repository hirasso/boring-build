# `tailwindcss()`

Tailwind v4 via [`@tailwindcss/postcss`](https://github.com/tailwindlabs/tailwindcss/blob/main/packages/%40tailwindcss-postcss/README.md), then [`postcss-preset-env`](https://github.com/csstools/postcss-plugins/tree/main/plugin-packs/postcss-preset-env#readme) for transpilation. Tailwind `@source` paths are automatically watched: new classes rebuild the CSS, also in new files.

```sh
pnpm add -D tailwindcss @tailwindcss/postcss
```

```js
import { defineConfig, tailwindcss } from '@hirasso/esbuild-bundler';

export default defineConfig({
  input: ['resources/js/*.ts', 'resources/css/[!_]*.css'],
  outDir: 'assets/dist',
  plugins: [tailwindcss()],
});
```

No options.
