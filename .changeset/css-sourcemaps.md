---
'@hirasso/esbuild-bundler': patch
---

CSS source maps follow esbuild's `sourcemap` option instead of the mode: `esbuild: { sourcemap: true }` in production now maps CSS to the original `.scss`/`.css` sources
