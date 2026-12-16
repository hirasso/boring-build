---
'boring-bundler': minor
---

Breaking: `knipConfig()` now adds local `copy()` sources to `entry`, so Knip no longer reports them as unused files. For that, the plugin hook `dependencies` is now `uses()`, which also returns `files` (#45)

- `dependencies: ['lazysizes']` → `uses: () => ({ packages: ['lazysizes'] })`

```ts
const plugin: BoringPlugin = {
  name: 'my-plugin',
  uses: () => ({ packages: ['lazysizes'], files: ['resources/static/**'] }),
};
```
