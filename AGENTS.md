# boring-bundler

esbuild-based bundler for sites whose HTML comes from a server (WordPress, Laravel, …): fixed-name bundles, live reload with CSS injection, LAN proxy. CLI `boring`, config `boring.config.ts`.

Read the matching doc before writing config. Don't guess options: if it's not documented, it doesn't exist.

## Options

- [README.md](README.md)
  - Install, Usage (CLI), Config
  - Options: `input`, `outDir`, `emptyOutDir`, `format`, `splitting`, `hash`, `refresh`, `url`, `reloadPort`, `plugins`, `esbuild`, `postcss`, `lightningcss`
  - Plugins (list), Notes

## Recipes

- [docs/recipes.md](docs/recipes.md)
  - On the host: Herd, MAMP, Valet
  - Inside a container: DDEV, devcontainers, Docker (`reloadPort`, exposed ports, `accessUrl`)
  - Classic scripts: `format: 'iife'`, no `type="module"`
  - Config as a function: `command` / `mode`
  - Environment variables: `.env*` loading

## Plugins

- [docs/plugins/tailwindcss.md](docs/plugins/tailwindcss.md): Tailwind CSS
- [docs/plugins/sass.md](docs/plugins/sass.md): Sass/SCSS, options
- [docs/plugins/lan.md](docs/plugins/lan.md): access from phones/LAN, options `proxy`, `port`, `accessUrl`
- [docs/plugins/copy.md](docs/plugins/copy.md): copy static files, options `src`, `dest`
- [docs/plugins/favicons.md](docs/plugins/favicons.md): options `src`, `name`, `shortName`, `dest`, `copyIcoTo`, `favilib`
- [docs/plugins/custom-plugins.md](docs/plugins/custom-plugins.md): esbuild plugins, bundler hooks `postcss()`, `stylesheet`, `devServer()`, `manifest()`

## Types

`dist/index.d.ts`

## Development

Working on boring-bundler itself: [DEVELOPMENT.md](DEVELOPMENT.md) (repo only, not in the npm package).
