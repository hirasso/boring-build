import * as esbuild from 'esbuild';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';
import type { Mode, UserConfig } from './index.ts';

/** `serve`: watch mode, `build`: production build */
export type ConfigEnv = { command: 'serve' | 'build'; mode: Mode };
export type UserConfigExport = UserConfig | ((env: ConfigEnv) => UserConfig | Promise<UserConfig>);

/**
 * Type helper for `boring.config.{ts,mts}`
 */
export function defineConfig<T extends UserConfigExport>(config: T): T {
  return config;
}

export const configFiles = ['boring.config.ts', 'boring.config.mts'];

/**
 * Load `.env`, `.env.local`, `.env.[mode]`, `.env.[mode].local` from the cwd into `process.env`, later files win.
 * Variables already set win, like in Vite
 */
function loadEnvFiles(mode: Mode) {
  const files = ['.env', '.env.local', `.env.${mode}`, `.env.${mode}.local`].filter((file) => existsSync(file));
  const env = Object.assign({}, ...files.map((file) => parseEnv(readFileSync(file, 'utf8'))));
  for (const [key, value] of Object.entries<string>(env)) {
    process.env[key] ??= value;
  }
}

const importMetaVars = { url: '__boring_import_meta_url', dirname: '__boring_import_meta_dirname', filename: '__boring_import_meta_filename' };

/**
 * Get a dir for the bundled config: `.cache/boring` in the nearest `node_modules` (packages still resolve from there),
 * else the config's own dir
 */
function getTempDir(configDir: string): string {
  for (let dir = configDir; dir !== dirname(dir); dir = dirname(dir)) {
    if (!existsSync(join(dir, 'node_modules'))) continue;
    const tempDir = join(dir, 'node_modules/.cache/boring');
    try {
      mkdirSync(tempDir, { recursive: true });
      return tempDir;
    } catch {
      break;
    }
  }
  return configDir;
}

/**
 * Bundle the config file (and local imports) to a temp `.mjs` and import that, like Vite.
 * No `"type": "module"` needed, full TypeScript. `import.meta.{url,dirname,filename}` keep pointing to the source files
 */
async function importConfigFile(path: string): Promise<UserConfigExport> {
  const result = await esbuild.build({
    entryPoints: [path],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm',
    target: `node${process.versions.node}`,
    packages: 'external',
    logLevel: 'silent',
    define: Object.fromEntries(Object.entries(importMetaVars).map(([key, name]) => [`import.meta.${key}`, name])),
    plugins: [
      {
        name: 'boring-config-import-meta',
        setup(build) {
          build.onLoad({ filter: /\.[cm]?[jt]s$/ }, ({ path }) => {
            const values = { url: pathToFileURL(path).href, dirname: dirname(path), filename: path };
            const consts = Object.entries(importMetaVars).map(([key, name]) => `const ${name} = ${JSON.stringify(values[key as keyof typeof values])};`);
            return { contents: `${consts.join('')}${readFileSync(path, 'utf8')}`, loader: 'ts' };
          });
        },
      },
    ],
  });
  const tmp = join(getTempDir(dirname(path)), `${basename(path)}.timestamp-${Date.now()}-${Math.random().toString(16).slice(2)}.mjs`);
  writeFileSync(tmp, result.outputFiles[0].text);
  try {
    return (await import(pathToFileURL(tmp).href)).default;
  } finally {
    rmSync(tmp, { force: true });
  }
}

/**
 * Get the absolute path of the config file (default: first of `configFiles` in the cwd)
 */
export function getConfigPath(file?: string): string {
  if (file && !['.ts', '.mts'].includes(extname(file))) throw new Error(`Config file must be .ts or .mts: ${file}`);
  const path = file ? resolve(file) : configFiles.map((name) => resolve(name)).find((path) => existsSync(path));
  if (!path || !existsSync(path)) throw new Error(`No config file found (${file ?? configFiles.join(', ')})`);
  return path;
}

/**
 * Load the `.env` files and the config file (default: first of `configFiles` in the cwd), resolve it for `mode`
 */
export async function loadConfig(mode: Mode, file?: string): Promise<UserConfig> {
  loadEnvFiles(mode);
  const path = getConfigPath(file);
  const config = await importConfigFile(path);
  const command = mode === 'production' ? 'build' : 'serve';
  return typeof config === 'function' ? config({ command, mode }) : config;
}
