# Development

```sh
pnpm test       # node:test, fixture in tmp/. Requires 100% coverage, always (lines, branches, functions; browser-only code: `node:coverage disable`)
pnpm typecheck
pnpm lint       # oxlint + ESLint Stylistic (--fix: lint:fix), on commit via lefthook (once: pnpm exec lefthook install)
pnpm lint:docs  # local links + #anchors in markdown, via lychee (once: brew install lychee); CI also checks external URLs
pnpm fallow     # dead code, duplication, complexity (https://fallow.tools)
pnpm demo       # watch mode on demo/, to see the CLI output (demo/README.md)
```

## Issues, PRs, commits (agents)

The repo is public. Never mention private things in issues, PRs, commits, changesets or docs: client/project names (→ "WordPress site A"), private skills or scripts, internal hosts, local paths.

## Docs

A change to options, plugins, hooks or recipes updates, in the same commit:

- `docs/**/*.md` (`README.md` for the quick start and plugin list)
- the index in `AGENTS.md` (lists every doc, option, hook and recipe; `test/docs.test.ts` fails if one is missing)
- a changeset (below)

## Changesets

Every user-facing change gets one: `pnpm changeset`, or a file in `.changeset/`. Releases run via CI (version PR, then publish on merge).

- Write from the user's view and describe changed behavior as a change: "`emptyOutDir` now skips …", not "`emptyOutDir` skips …" or "Fix `emptyOutDir`"
- New features: `minor`, "New option `x` …", "New plugin `x()` …"
- Breaking changes (while on 0.x): `minor`, prefixed with "Breaking:", plus how to migrate (`old` → `new`)
- Fixes and small changes: `patch`
- Reference the related issue at the end of the summary line, if there is one: "… (#38)". `CHANGELOG.md` ships with the package, so consumers can check `grep '(#38)' node_modules/boring-bundler/CHANGELOG.md`
- Short, no trailing period. Details (e.g. migration steps) as a sub-list
- New behavior (options, plugins, hooks) gets a fenced `ts` example below the summary line, e.g.:

  ````md
  ---
  'boring-bundler': minor
  ---

  New option `hash`: a content hash in production entry file names (`main-….js`), for cache busting. Read the URLs to load from `outDir/manifest.json` on your server

  ```ts
  export default defineConfig({
    hash: true,
  });
  ```
  ````
- Dependency updates: added to Renovate PRs automatically (`.github/workflows/renovate-sync.yml`)
