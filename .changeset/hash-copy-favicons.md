---
'boring-bundler': minor
---

`copy()` and `favicons()` now follow `hash`: production builds add a content hash to their file names, `manifest.json` lists them (`"static/logo.svg": "static/logo-<hash>.svg"`, `"favicons/favicon.svg": …`). `favicon.ico` in `ico` keeps its name. New bundler hook `manifest()` for custom plugins

```ts
export default defineConfig({
  hash: true,
  plugins: [copy([{ src: 'resources/static', dest: 'static' }]), favicons({ src: 'icon.svg', name: 'Site' })],
});
```
