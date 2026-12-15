/** node globals (`process`) in config files without installing @types/node; TS 6 defaults `types` to [] */
/// <reference types="node" preserve="true" />
import * as esbuild from 'esbuild';
import type { AcceptedPlugin } from 'postcss';
import type { TransformOptions } from 'lightningcss';
import browserslist from 'browserslist';
import { resolveToEsbuildTarget } from 'esbuild-plugin-browserslist';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { parseEnv, styleText } from 'node:util';
import { basename, dirname, extname, isAbsolute, join, matchesGlob, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { getContentHash, isHashed } from './hash.ts';
import {
  existsSync,
  globSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  watch as watchFs,
  type FSWatcher,
} from 'node:fs';
import { getBase } from './plugins/copy.ts';
import { reloadPath } from './plugins/lan.ts';
import { styles } from './styles.ts';

export { copy } from './plugins/copy.ts';
export type { CopyTarget } from './plugins/copy.ts';
export { favicons } from './plugins/favicons.ts';
export type { FaviconsOptions } from './plugins/favicons.ts';
export { lan } from './plugins/lan.ts';
export type { LanOptions } from './plugins/lan.ts';
export { sass } from './plugins/sass.ts';
export type { SassOptions } from './plugins/sass.ts';
export { tailwindcss } from './plugins/tailwindcss.ts';

export type Mode = 'development' | 'production';

/** A server started in watch mode, besides the live reload server */
export type DevServer = {
  stop: () => void;
};

export type DevServerEnv = {
  url?: string;
  /** serve the live reload stream (pages it serves connect to `/__boring/reload`) */
  addReloadClient: (req: http.IncomingMessage, res: http.ServerResponse) => void;
};

/** An esbuild plugin (`setup` runs once per run), optionally with bundler hooks */
export type BoringPlugin = {
  name: string;
  setup?: (build: esbuild.PluginBuild) => void | Promise<void>;
  /** postcss plugins, run before the config's `postcss` ones */
  postcss?: () => AcceptedPlugin[] | Promise<AcceptedPlugin[]>;
  /** compile stylesheets matching `filter` to CSS, before postcss and Lightning CSS */
  stylesheet?: {
    filter: RegExp;
    compile: (path: string, options: { sourcemap: boolean }) => Promise<CompiledStylesheet>;
  };
  /** a proxy for `url` */
  devServer?: (env: DevServerEnv) => Promise<DevServer>;
  /** with `hash`: files to list in `manifest.json`, name → file, both relative to `outDir`. Called after every build */
  manifest?: () => Record<string, string> | Promise<Record<string, string>>;
};

export type CompiledStylesheet = {
  css: string;
  /** source map of `css`, if `sourcemap` is on */
  map?: string | object;
  /** imported files, rebuild on change */
  watchFiles: string[];
};

/** Like Vite's: falsy values are skipped, arrays flattened */
export type PluginOption = BoringPlugin | false | null | undefined | PluginOption[];

export type UserConfig = {
  /** entry files or glob patterns, e.g. `resources/js/*.{js,ts}` */
  input: string | string[];
  outDir: string;
  /** wipe `outDir` before building (default true, only inside the project) */
  emptyOutDir?: boolean;
  /** default `esm`, `iife` for classic scripts */
  format?: 'esm' | 'iife';
  /** shared + dynamic-import chunks, default: on for `esm` */
  splitting?: boolean;
  /** content hash in production entry file names, the URLs to load are in `manifest.json`. Default: `false` (you handle it) */
  hash?: boolean;
  /** globs whose changes reload the browser, e.g. `**\/*.php` */
  refresh?: string | string[];
  /** site URL: printed on start, proxied by `lan()` */
  url?: string;
  /** live reload server port (default: random free one). With `url`: reached at `<url host>:<reloadPort>` */
  reloadPort?: number;
  /** `tailwindcss()`, `lan()`, `copy()`, `favicons()`, esbuild plugins (e.g. project build steps) */
  plugins?: PluginOption[];
  /** extra esbuild options, merged last */
  esbuild?: esbuild.BuildOptions;
  /** postcss plugins, run after the bundler plugins' ones, before Lightning CSS */
  postcss?: AcceptedPlugin[];
  lightningcss?: LightningcssOptions;
};

/** Lightning CSS transform options the bundler doesn't set itself. `targets` default: from browserslist */
export type LightningcssOptions = Pick<
  TransformOptions<never>,
  'targets' | 'include' | 'exclude' | 'drafts' | 'nonStandard' | 'pseudoClasses' | 'errorRecovery'
>;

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

/**
 * Get the plugins without falsy values and nested arrays
 */
function getPlugins({ plugins = [] }: { plugins?: PluginOption[] }): BoringPlugin[] {
  return plugins.flatMap((plugin) => (Array.isArray(plugin) ? getPlugins({ plugins: plugin }) : plugin || []));
}

const importMetaVars = { url: '__boring_import_meta_url', dirname: '__boring_import_meta_dirname', filename: '__boring_import_meta_filename' };

/**
 * Bundle the config file (and local imports) to a temp `.mjs` next to it and import that, like Vite.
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
  const tmp = `${path}.timestamp-${Date.now()}-${Math.random().toString(16).slice(2)}.mjs`;
  writeFileSync(tmp, result.outputFiles[0].text);
  try {
    return (await import(pathToFileURL(tmp).href)).default;
  } finally {
    rmSync(tmp, { force: true });
  }
}

/**
 * Load the `.env` files and the config file (default: first of `configFiles` in the cwd), resolve it for `mode`
 */
export async function loadConfig(mode: Mode, file?: string): Promise<UserConfig> {
  loadEnvFiles(mode);
  if (file && !['.ts', '.mts'].includes(extname(file))) throw new Error(`Config file must be .ts or .mts: ${file}`);
  const path = file ? resolve(file) : configFiles.map((name) => resolve(name)).find((path) => existsSync(path));
  if (!path || !existsSync(path)) throw new Error(`No config file found (${file ?? configFiles.join(', ')})`);
  const config = await importConfigFile(path);
  const command = mode === 'production' ? 'build' : 'serve';
  return typeof config === 'function' ? config({ command, mode }) : config;
}

/* node:coverage disable */
/**
 * Runs in the browser (injected as a banner in dev builds)
 * With `splitting` the banner lands in every chunk: one client per page only
 * @param siteHost set if a proxy serves the site: there, connect same-origin
 */
function liveReloadClient(url: string, siteHost: string | undefined, proxyPath: string) {
  const w: Window & { __boringLiveReload?: boolean } = window;
  if (w.__boringLiveReload) return;
  w.__boringLiveReload = true;
  const events = new EventSource(siteHost && location.host !== siteHost ? proxyPath : url);
  events.addEventListener('reload', () => location.reload());
  events.addEventListener('css', (event) => {
    const files: string[] = JSON.parse(event.data);
    const links = document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]');
    for (const link of links) {
      const url = new URL(link.href);
      if (!files.some((file) => url.pathname.endsWith(`/${file}`))) continue;
      url.searchParams.set('v', String(Date.now()));
      // swap after the new stylesheet has loaded to avoid a flash of unstyled content
      const clone = link.cloneNode() as HTMLLinkElement;
      clone.href = url.href;
      clone.onload = () => link.remove();
      link.after(clone);
    }
  });
}
/* node:coverage enable */

/**
 * Get the esbuild options for a config
 * @param internalPlugins appended after the user's plugins
 */
export function getBuildOptions(
  config: UserConfig,
  mode: Mode,
  internalPlugins: esbuild.Plugin[] = [],
): esbuild.BuildOptions {
  const isProduction = mode === 'production';
  const { format = 'esm', splitting = format === 'esm', hash = false, esbuild: extra = {} } = config;
  if (splitting && format !== 'esm') throw new Error('`splitting` needs `format: "esm"`');
  const plugins = getPlugins(config);
  const browsers = browserslist();

  const entryPoints = [config.input].flat().flatMap((pattern) => globSync(pattern));
  if (!entryPoints.length) throw new Error(`No entry files found for ${JSON.stringify(config.input)}`);

  const options = {
    entryPoints,
    absWorkingDir: process.cwd(),
    outdir: config.outDir,
    bundle: true,
    format,
    splitting,
    /** flat output, also for entries from different folders. Fixed names in dev: CSS injection matches them */
    entryNames: hash && isProduction ? '[name]-[hash]' : '[name]',
    chunkNames: '[name]-[hash]',
    target: resolveToEsbuildTarget(browsers, { printUnknownTargets: false }),
    minify: isProduction,
    sourcemap: !isProduction,
    /** esbuild has no default loaders for assets */
    loader: Object.fromEntries(
      ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.svg', '.ico', '.eot', '.ttf', '.otf', '.woff', '.woff2', '.mp4', '.webm'].map(
        (ext) => [ext, 'file'] as const,
      ),
    ),
    assetNames: '[name].[hash]',
    /** `development`/`production` export conditions. esbuild drops `module` once custom conditions are set */
    conditions: [mode, 'module'],
    define: {
      'process.env.NODE_ENV': JSON.stringify(mode),
      'import.meta.env.MODE': JSON.stringify(mode),
      'import.meta.env.DEV': String(!isProduction),
      'import.meta.env.PROD': String(isProduction),
    },
    plugins: [
      styles({ plugins, browsers, postcss: config.postcss, lightningcss: config.lightningcss }),
      /** esbuild rejects unknown keys like the bundler hooks */
      ...plugins.flatMap(({ name, setup }) => (setup ? [{ name, setup }] : [])),
      /** before the reload plugin: the manifest must be up to date when browsers reload */
      ...(hash ? [manifestPlugin(config.outDir, entryPoints, plugins)] : []),
      hintsPlugin(),
      ...internalPlugins,
    ],
    logLevel: 'info',
  } satisfies esbuild.BuildOptions;
  return {
    ...options,
    ...extra,
    loader: { ...options.loader, ...extra.loader },
    define: { ...options.define, ...extra.define },
    plugins: [...options.plugins, ...(extra.plugins ?? [])],
  };
}

/**
 * Hints for common migration errors, printed after esbuild's messages (`onEnd` runs after it logs).
 * Not `onResolve`: a JS resolver on every import slows down every build
 */
function hintsPlugin(): esbuild.Plugin {
  return {
    name: 'boring:hints',
    setup(build) {
      build.onEnd(({ errors }) => {
        if (build.initialOptions.logLevel === 'silent') return;
        const hints = [getTargetsHint(errors), ...errors.map(getExtensionHint)].filter(Boolean);
        for (const hint of new Set(hints)) console.error(`${styleText('yellow', 'Hint:')} ${hint}\n`);
      });
    },
  };
}

/** esbuild's "configured target environment" errors don't say the targets come from browserslist */
function getTargetsHint(errors: esbuild.Message[]) {
  const targets = new Set(errors.flatMap(({ text }) => text.match(/configured target environment \((.+?)\)/)?.[1] ?? []));
  if (!targets.size) return;
  return `the target environment comes from browserslist (\`.browserslistrc\` or "browserslist" in package.json, check with \`npx browserslist\`). Raise the oldest versions in it: ${[...targets].join(', ')}`;
}

/** `import './scss/foo'`: esbuild only tries `.tsx .ts .jsx .js .css .json`, Vite/webpack setups often more */
function getExtensionHint({ text, location }: esbuild.Message) {
  const path = text.match(/^Could not resolve "(\.{1,2}\/[^"]+)"$/)?.[1];
  if (!path || !location) return;
  const dir = resolve(dirname(location.file), dirname(path));
  const name = basename(path);
  const files = existsSync(dir) ? readdirSync(dir).filter((file) => [`${name}.`, `_${name}.`].some((prefix) => file.startsWith(prefix))) : [];
  if (!files.length) return;
  return `add the extension: ${files.map((file) => `"${dirname(path)}/${file}"`).join(' or ')} ("${path}" in ${location.file})`;
}

/**
 * Write `manifest.json` to `outDir`: entry name (`main.js`, `main.css`) → file, then the plugins' files. `?v=<content hash>` for fixed names
 */
function manifestPlugin(outDir: string, entryFiles: string[], plugins: BoringPlugin[]): esbuild.Plugin {
  /** dynamic-import chunks have an `entryPoint` too */
  const entryPoints = new Set(entryFiles.map((file) => resolve(file)));
  return {
    name: 'boring:manifest',
    setup(build) {
      build.initialOptions.metafile = true;
      const hashed = isHashed(build);
      /** `file` relative to `outDir` */
      const getFile = (file: string) =>
        hashed ? file : `${file}?v=${getContentHash(readFileSync(join(outDir, file)))}`;

      build.onEnd(async (result) => {
        if (!result.metafile) return;
        const pluginFiles = await Promise.all(plugins.map(async (plugin) => (await plugin.manifest?.()) ?? {}));
        const manifest: Record<string, string> = {};
        for (const [output, { entryPoint, cssBundle }] of Object.entries(result.metafile.outputs)) {
          if (!entryPoint || !entryPoints.has(resolve(entryPoint))) continue;
          const name = basename(entryPoint, extname(entryPoint));
          manifest[`${name}${extname(output)}`] = getFile(basename(output));
          if (cssBundle) manifest[`${name}.css`] = getFile(basename(cssBundle));
        }
        for (const [name, file] of pluginFiles.flatMap((files) => Object.entries(files))) manifest[name] = getFile(file);
        writeFileSync(join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
      });
    },
  };
}

/** `path` is below `dir` (not `dir` itself) */
function isInside(dir: string, path: string) {
  const rel = relative(dir, path);
  return !!rel && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

/**
 * Wipe `outDir` if `emptyOutDir` allows it (never the project root, anything outside it or a folder with entry files)
 */
function emptyOutDir(config: UserConfig) {
  if (config.emptyOutDir === false) return;
  const outDir = resolve(config.outDir);
  const entryPoints = [config.input].flat().flatMap((pattern) => globSync(pattern));
  const skip = (reason: string) =>
    console.warn(`Not emptying ${config.outDir}: ${reason}. Set \`emptyOutDir: false\` to silence this`);

  if (!isInside(process.cwd(), outDir)) return skip('outside of the project');
  if (entryPoints.some((file) => isInside(outDir, resolve(file)))) return skip('it contains entry files');
  rmSync(outDir, { recursive: true, force: true });
}

/**
 * Build once, minified
 */
export async function build(config: UserConfig) {
  emptyOutDir(config);
  return esbuild.build(getBuildOptions(config, 'production'));
}

/**
 * Start the live reload server
 * @param port 0: random free one
 */
async function startReloadServer(port: number, addReloadClient: DevServerEnv['addReloadClient']) {
  const server = http.createServer(addReloadClient);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, () => resolve(undefined));
  });
  return server;
}

/** never descended into by `refresh` watchers */
const ignoredDirs = ['node_modules', 'vendor', '.git'];

/**
 * Watch the files matching `patterns`, outside of `ignoredDirs` and `outDir`.
 * Only the glob bases, and ignored folders not even at start: on Linux, Node walks every subfolder
 */
function watchGlobs(patterns: string[], outDir: string, onChange: (file: string) => void) {
  const isInside = (path: string, dir: string) => !relative(dir, path).startsWith('..');
  const isSkipped = (path: string) =>
    path.split(sep).some((segment) => ignoredDirs.includes(segment)) || (outDir !== '' && isInside(path, outDir));
  /** folders: a file's base is its folder */
  const bases = [...new Set(patterns.map((pattern) => getBase(pattern) || '.'))]
    .filter((base) => existsSync(base))
    .filter((base, _i, all) => !all.some((other) => other !== base && isInside(base, other)));

  const watchers: FSWatcher[] = [];
  const add = (path: string, recursive: boolean) =>
    watchers.push(
      watchFs(path, { recursive }, (_event, file) => {
        const changed = file && join(path, file);
        if (changed && !isSkipped(changed) && patterns.some((pattern) => matchesGlob(changed, pattern))) onChange(changed);
      }),
    );
  /** subfolders one by one: else a recursive watcher would walk into the ignored ones */
  for (const base of bases) {
    add(base, false);
    for (const entry of readdirSync(base, { withFileTypes: true })) {
      const path = join(base, entry.name);
      if (entry.isDirectory() && !isSkipped(path)) add(path, true);
    }
  }
  return watchers;
}

/**
 * Get the icon and message for a successful watch build
 */
function getBuildLog(changed: string[], duration: string, isFirstBuild: boolean, isCssOnly: boolean) {
  if (isFirstBuild) return [styleText('green', '✓'), `built in ${duration}, watching for changes…`] as const;
  if (!changed.length) return [styleText('dim', '✓'), `no changes ${duration}`] as const;
  const action = styleText('dim', `(${isCssOnly ? 'css injected' : 'reload'})`);
  return [styleText('green', '✓'), `${changed.join(', ')} ${duration} ${action}`] as const;
}

/**
 * Watch mode: dev builds, live reload (CSS injection if only stylesheets changed), dev servers from plugins
 */
export async function watch(config: UserConfig) {
  const clients = new Set<http.ServerResponse>();
  const addReloadClient: DevServerEnv['addReloadClient'] = (req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Access-Control-Allow-Origin': '*', // pi-lens-ignore: cors-wildcard -- pages on any origin connect; no credentials, no data
    });
    res.flushHeaders();
    clients.add(res);
    req.on('close', () => clients.delete(res));
  };

  /**
   * Reload all browsers, or inject the given stylesheets
   */
  const notifyBrowsers = (cssFiles?: string[]) => {
    const [event, data] = cssFiles ? ['css', JSON.stringify(cssFiles)] : ['reload', ''];
    for (const res of clients) res.write(`event: ${event}\ndata: ${data}\n\n`);
  };

  /** content hashes of the last build's output files */
  const outputHashes = new Map<string, string>();
  /** outputs of the last build, incl. maps */
  let previousOutputs = new Set<string>();
  /** a `refresh` rebuild is running: it reloads when done */
  let refreshing = false;
  const { promise: firstBuild, resolve: onFirstBuild } = Promise.withResolvers();

  /** esbuild's `[watch]` lines are replaced by ours, at the default log level */
  let isLogging = false;
  let isFirstBuild = true;
  let startTime = 0;
  const log = (icon: string, message: string) => {
    if (!isLogging) return;
    const time = new Date().toLocaleTimeString('en-GB');
    console.log(`${styleText('dim', time)} ${icon} ${message}`);
  };

  /** non-map outputs whose content changed since the last build */
  const getChangedOutputs = (metafile: esbuild.Metafile) =>
    Object.keys(metafile.outputs)
      .filter((file) => !file.endsWith('.map'))
      .filter((file) => {
        const hash = createHash('md5').update(readFileSync(file)).digest('hex');
        const isChanged = outputHashes.get(file) !== hash;
        outputHashes.set(file, hash);
        return isChanged;
      });

  /** delete outputs the last build wrote but this one didn't, e.g. chunks with an old hash */
  const removeStaleOutputs = (metafile: esbuild.Metafile) => {
    const outputs = new Set(Object.keys(metafile.outputs));
    for (const file of previousOutputs.difference(outputs)) {
      rmSync(file, { force: true });
      outputHashes.delete(file);
    }
    previousOutputs = outputs;
  };

  const reloadPlugin: esbuild.Plugin = {
    name: 'boring:reload',
    setup(build) {
      build.initialOptions.metafile = true;
      build.onStart(() => {
        startTime = performance.now();
      });
      build.onEnd((result) => {
        onFirstBuild(undefined);
        const duration = styleText('dim', `${Math.round(performance.now() - startTime)}ms`);
        const wasFirstBuild = isFirstBuild;
        isFirstBuild = false;
        if (wasFirstBuild && isLogging) console.log();
        if (result.errors.length || !result.metafile) {
          log(styleText('red', '✘'), `build failed ${duration}`);
          return;
        }
        removeStaleOutputs(result.metafile);
        const changed = getChangedOutputs(result.metafile).map((file) => basename(file));
        const isCssOnly = changed.every((file) => file.endsWith('.css'));
        /** `refresh` rebuilds: the watcher logs and reloads */
        if (refreshing) return;
        log(...getBuildLog(changed, duration, wasFirstBuild, isCssOnly));
        if (changed.length) notifyBrowsers(isCssOnly ? changed : undefined);
      });
    },
  };

  const options = getBuildOptions(config, 'development', [reloadPlugin]);
  if (options.logLevel === 'info') {
    isLogging = true;
    options.logLevel = 'warning';
  }

  const reloadServer = await startReloadServer(config.reloadPort ?? 0, addReloadClient);
  const port = (reloadServer.address() as AddressInfo).port;
  const siteUrl = config.url ? new URL(config.url) : undefined;
  const reloadUrl =
    siteUrl && config.reloadPort ? `${siteUrl.protocol}//${siteUrl.hostname}:${port}` : `http://localhost:${port}`;
  if (config.url) console.log(`\n⚡ Watching     ${styleText('cyan', config.url)}`);

  const devServers: DevServer[] = [];
  const stopServers = () => {
    for (const devServer of devServers) devServer.stop();
    for (const res of clients) res.end();
    reloadServer.close();
  };

  let ctx: esbuild.BuildContext;
  try {
    for (const plugin of getPlugins(config)) {
      if (plugin.devServer) devServers.push(await plugin.devServer({ url: config.url, addReloadClient }));
    }
    const clientArgs = [reloadUrl, devServers.length ? siteUrl?.host : undefined, reloadPath];
    options.banner = { ...options.banner, js: `(${String(liveReloadClient)})(...${JSON.stringify(clientArgs)});` };

    emptyOutDir(config);
    ctx = await esbuild.context(options);
  } catch (error) {
    /** else the process keeps running */
    stopServers();
    throw error;
  }
  await ctx.watch();
  await firstBuild;

  /** `refresh` globs: rebuild first (Tailwind may scan the changed file), then reload */
  let timeout: NodeJS.Timeout | undefined;
  const refreshWatchers = watchGlobs(
    [config.refresh ?? []].flat(),
    relative(process.cwd(), resolve(config.outDir)),
    (file) => {
      clearTimeout(timeout);
      timeout = setTimeout(async () => {
        refreshing = true;
        try {
          await ctx.rebuild();
        } catch {
          /** errors are logged by esbuild */
        } finally {
          refreshing = false;
        }
        log(styleText('cyan', '↻'), `${file} ${styleText('dim', '(reload)')}`);
        notifyBrowsers();
      }, 100);
    },
  );

  return {
    reloadUrl,
    /** Stop watching, close all servers */
    async stop() {
      for (const watcher of refreshWatchers) watcher.close();
      await ctx.dispose();
      stopServers();
    },
  };
}
