---
'boring-bundler': minor
---

Breaking: `favicons()` now generates a lean set instead of favilib's ~70 files: `favicon.ico`, `favicon.svg`, `apple-touch-icon-180x180.png`, `android-chrome-192x192.png`, `android-chrome-512x512.png`, `mstile-310x310.png`, the webmanifest and `browserconfig.xml` (#35)

- No more Apple startup images, Yandex icons and extra sizes. Need one back? Opt in per platform:

```ts
favicons({
  src: 'src/icon.svg',
  name: 'My Site',
  favilib: { icons: { appleIcon: true, appleStartup: true } },
});
```
