# boring-bundler

esbuild-based bundler for sites whose HTML comes from a server (WordPress, Laravel, …): fixed-name bundles, live reload with CSS injection, LAN proxy. CLI `boring`, config `boring.config.ts`.

Read the matching doc before writing config. Don't guess options: if it's not documented, it doesn't exist.

- [README.md](README.md): install, CLI, config, all options, plugin list
- [docs/recipes.md](docs/recipes.md): host vs. container (DDEV/Docker), classic scripts (`iife`), config as a function, environment variables
- [docs/plugins/tailwindcss.md](docs/plugins/tailwindcss.md)
- [docs/plugins/sass.md](docs/plugins/sass.md)
- [docs/plugins/lan.md](docs/plugins/lan.md): access from phones/LAN
- [docs/plugins/copy.md](docs/plugins/copy.md): copy static files
- [docs/plugins/favicons.md](docs/plugins/favicons.md)
- [docs/plugins/custom-plugins.md](docs/plugins/custom-plugins.md): esbuild plugins and bundler hooks

Types: `dist/index.d.ts`.

Working on boring-bundler itself: [DEVELOPMENT.md](DEVELOPMENT.md) (repo only, not in the npm package).
