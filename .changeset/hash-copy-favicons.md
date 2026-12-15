---
'boring-bundler': minor
---

`favicons()` now follows `hash`: production builds add a content hash to its file names (references in the webmanifest follow), `manifest.json` lists them (`"favicons/favicon.svg": "favicons/favicon-<hash>.svg"`). `favicon.ico` in `copyIcoTo` keeps its name. New bundler hook `manifest()` for custom plugins

```ts
export default defineConfig({
  hash: true,
  plugins: [favicons({ src: 'icon.svg', name: 'Site' })],
});
```
