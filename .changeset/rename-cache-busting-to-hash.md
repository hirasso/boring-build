---
'boring-bundler': minor
---

Breaking: the option `cacheBusting` is now `hash: boolean` (default: `false`). Query strings are brittle with some CDNs (e.g. KeyCDN), so `'query'` was dropped

- `cacheBusting: 'filename'` → `hash: true`
- `cacheBusting: 'query'` → `hash: true`, or `false` plus your own version string

```ts
export default defineConfig({
  hash: true,
});
```
