import * as esbuild from 'esbuild';
import { existsSync, readdirSync, readFileSync, rmSync, watch as watchFs, type FSWatcher } from 'node:fs';
import { basename, join, matchesGlob, resolve, sep } from 'node:path';
import { styleText } from 'node:util';
import { emptyOutDir, getBuildOptions, getPlugins } from './build.ts';
import { getContentHash } from './hash.ts';
import { getBase, isInside } from './paths.ts';
import { getClientScript, startReloadServer } from './reload.ts';
import type { DevServer, UserConfig } from './index.ts';

/** never descended into by `refresh` watchers */
const ignoredDirs = ['node_modules', 'vendor', '.git'];

/**
 * Watch the files matching `patterns`, outside of `ignoredDirs` and `outDir`.
 * Only the glob bases, and ignored folders not even at start: on Linux, Node walks every subfolder
 */
function watchGlobs(patterns: string[], outDir: string, onChange: (file: string) => void) {
  const isSkipped = (path: string) =>
    path.split(sep).some((segment) => ignoredDirs.includes(segment)) || (outDir !== process.cwd() && isInside(path, outDir));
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
  /** content hashes of the last build's output files */
  const outputHashes = new Map<string, string>();
  /** outputs of the last build, incl. maps */
  let previousOutputs = new Set<string>();
  /** a `refresh` rebuild is running: it reloads when done */
  let refreshing = false;
  let isFirstBuild = true;
  const { promise: firstBuild, resolve: onFirstBuild } = Promise.withResolvers();

  /** esbuild's `[watch]` lines are replaced by ours, at the default log level */
  let isLogging = false;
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
        const hash = getContentHash(readFileSync(file));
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
        const wasFirstBuild = isFirstBuild;
        isFirstBuild = false;
        onFirstBuild(undefined);
        const duration = styleText('dim', `${Math.round(performance.now() - startTime)}ms`);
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
        if (changed.length) reloadServer.notify(isCssOnly ? changed : undefined);
      });
    },
  };

  const options = getBuildOptions(config, 'development', [reloadPlugin]);
  if (options.logLevel === 'info') {
    isLogging = true;
    options.logLevel = 'warning';
  }

  const reloadServer = await startReloadServer(config.reloadPort ?? 0);
  const siteUrl = config.url ? new URL(config.url) : undefined;
  const reloadUrl =
    siteUrl && config.reloadPort
      ? `${siteUrl.protocol}//${siteUrl.hostname}:${reloadServer.port}`
      : `http://localhost:${reloadServer.port}`;
  if (config.url) console.log(`\n⚡ Watching     ${styleText('cyan', config.url)}`);

  const devServers: DevServer[] = [];
  const stopServers = () => {
    for (const devServer of devServers) devServer.stop();
    reloadServer.close();
  };

  let ctx: esbuild.BuildContext;
  try {
    for (const plugin of getPlugins(config)) {
      if (plugin.devServer) devServers.push(await plugin.devServer({ url: config.url, addReloadClient: reloadServer.addClient }));
    }
    const siteHost = devServers.length ? siteUrl?.host : undefined;
    options.banner = { ...options.banner, js: getClientScript(reloadUrl, siteHost) };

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
  const refreshWatchers = watchGlobs([config.refresh ?? []].flat(), resolve(config.outDir), (file) => {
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
      reloadServer.notify();
    }, 100);
  });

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
