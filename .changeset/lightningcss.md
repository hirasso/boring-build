---
'boring-bundler': minor
---

Breaking: CSS is now transpiled with Lightning CSS instead of `postcss-preset-env` (faster, same `.browserslistrc`). postcss only runs if there are postcss plugins

- `css.presetEnv` → `lightningcss` (Lightning CSS transform options)
- `css.postcss` → `postcss`
