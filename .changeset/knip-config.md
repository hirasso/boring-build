---
'boring-bundler': minor
---

New export `boring-bundler/knip`: `knipConfig()` turns `boring.config.ts` into a [Knip](https://knip.dev) config, to find unused dependencies and files (#41)

- New plugin hook `dependencies`: packages a plugin uses outside of imports (`copy()` sets it for `node_modules` sources), marked as used by `knipConfig()`

```ts
// knip.ts
import { knipConfig } from 'boring-bundler/knip';

export default knipConfig({ ignore: ['tmp/**'] });
```
