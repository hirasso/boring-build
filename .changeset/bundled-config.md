---
'boring-bundler': patch
---

`boring.config.ts` is now bundled with esbuild before loading: no `"type": "module"` needed (no more `MODULE_TYPELESS_PACKAGE_JSON` warning), full TypeScript (enums, …), and it can import local `.ts` helpers (#38)
