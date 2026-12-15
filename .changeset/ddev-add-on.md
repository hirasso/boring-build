---
'boring-bundler': minor
---

New DDEV add-on: exposes the live reload and `lan()` ports and adds `ddev boring`, which runs boring-bundler in the web container with the host's LAN URL

```sh
ddev add-on get node_modules/boring-bundler/integrations/ddev
```

```ts
export default defineConfig({
  url: process.env.DDEV_PRIMARY_URL,
  reloadPort: 35729,
  plugins: [lan({ accessUrl: process.env.LAN_URL })],
});
```
