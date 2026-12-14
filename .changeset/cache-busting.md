---
'boring-bundler': minor
---

New option `cacheBusting: 'query' | 'filename'` writes `outDir/manifest.json` (entry name → file to load). `'query'` appends a content hash (`main.js?v=…`), `'filename'` hashes entry file names in production builds, for CDNs that ignore query strings
