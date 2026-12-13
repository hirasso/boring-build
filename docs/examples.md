# Examples

## On the host

Herd, MAMP, Valet, … The site and the bundler run on the same machine.

```js
import { defineConfig, tailwindcss, lan } from 'boring-bundler';

export default defineConfig({
  input: ['src/js/*.ts', 'src/css/[!_]*.css'],
  outDir: 'public/build',
  refresh: 'templates/**/*.php',
  url: 'https://my-site.test',
  plugins: [
    tailwindcss(),
    /** the plain-http server for `url`. Herd: `http://localhost:60`, MAMP: its Apache port, e.g. `http://localhost:8888` */
    lan({ proxy: 'http://localhost:60' }),
  ],
});
```

## Inside a container

DDEV, devcontainers, Docker, … The bundler runs inside the container, the browser on the host.

- The page connects to `<url protocol + host>:<reloadPort>`: use a fixed `reloadPort` and expose it (DDEV: `web_extra_exposed_ports` in `.ddev/config.yaml`, devcontainers: `forwardPorts`)
- The container sees neither the host's LAN IP nor its mapped port: pass in [`accessUrl`](plugins/lan.md#accessurl), e.g. `http://192.168.1.5:32771`

```js
import { defineConfig, sass, lan } from 'boring-bundler';

export default defineConfig({
  input: 'src/*.{ts,scss}',
  outDir: 'public/build',
  refresh: 'templates/**/*.php',
  url: process.env.DDEV_PRIMARY_URL,
  reloadPort: 35729,
  plugins: [sass(), lan({ accessUrl: process.env.LAN_URL })],
});
```

## Classic scripts

For pages that load the bundles without `type="module"`.

```js
import { defineConfig, sass } from 'boring-bundler';

export default defineConfig({
  input: ['src/js/*.js', 'src/css/[!_]*.scss'],
  outDir: 'public/build',
  format: 'iife',
  refresh: 'templates/**/*.php',
  plugins: [sass()],
});
```

## Config as a function

`defineConfig` also takes a function. `command`: `serve` (watch mode) or `build`, `mode`: `development` or `production`.

```js
import { defineConfig, favicons } from 'boring-bundler';

export default defineConfig(({ command }) => ({
  input: 'src/*.ts',
  outDir: 'public/build',
  esbuild: { drop: command === 'build' ? ['console'] : [] },
  plugins: [command === 'build' && favicons({ src: 'src/icon.svg', name: 'My Site' })],
}));
```

## Environment variables

`.env`, `.env.local`, `.env.[mode]` and `.env.[mode].local` in the cwd are loaded into `process.env` before the config, like in Vite. Later files win, variables already set win over all.

```sh
# .env.local
SITE_URL=https://my-site.test
```

```js
import { defineConfig } from 'boring-bundler';

export default defineConfig({
  input: 'src/*.ts',
  outDir: 'public/build',
  url: process.env.SITE_URL,
});
```
