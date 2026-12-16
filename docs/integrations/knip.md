# Knip

[Knip](https://knip.dev) finds unused dependencies, files and exports. It can't know what the build uses (entries enqueued from PHP, `copy()` sources): `knipConfig()` from `boring-bundler/knip` reads that from `boring.config.ts` (production mode, `.env` files loaded).

```ts
// knip.ts
import { knipConfig } from 'boring-bundler/knip';

export default knipConfig({ ignore: ['tmp/**'] });
```

```sh
pnpm dlx knip
```

## What it sets

- `entry`: `boring.config.ts`, all [`input`](../options.md#input) patterns and `files` from the plugins' [`uses()`](../plugins/custom-plugins.md#uses), e.g. local [`copy()`](../plugins/copy.md) sources (`resources/static/**` for a folder). Knip follows `@use`/`@import` from stylesheets
- `ignoreDependencies`: `packages` from the plugins' [`uses()`](../plugins/custom-plugins.md#uses), e.g. [`copy()`](../plugins/copy.md) sources in `node_modules`
- `compilers.css`: `@import`, `@plugin`, `@config`, `@reference` in `.css` files (Knip only reads `.css` with Tailwind installed)

Your options are merged on top: arrays concatenated, objects merged.
