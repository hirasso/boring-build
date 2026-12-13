---
'@hirasso/esbuild-bundler': minor
---

Breaking: `lanAccess()` is now `lan()`. Options: `proxyTarget` → `proxy`; `lanIp` and `publicPort` → one `accessUrl` (e.g. `http://192.168.1.5:32771`, default: detected LAN IP + `port`)
