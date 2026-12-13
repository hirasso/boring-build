---
'@hirasso/esbuild-bundler': minor
---

Breaking: Sass is now a plugin, `sass(options)`, taking sass' compile options (e.g. `quietDeps`, `silenceDeprecations`). Add `plugins: [sass()]` to keep compiling `.scss` files; without it they stop the build with a hint. Also compiles `.sass` files. New bundler hook `stylesheet` for other stylesheet languages
