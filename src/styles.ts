import type * as esbuild from 'esbuild';
import postcss, { type ProcessOptions } from 'postcss';
import postcssPresetEnv from 'postcss-preset-env';
import { readFileSync, statSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { BundlerPlugin, CssOptions } from './index.ts';

/**
 * CSS pipeline, always on (not a user plugin): compile stylesheets with the plugins' `stylesheet` hooks, run the plugins' postcss plugins
 * and postcss-preset-env on them and on plain .css. url() is resolved relative to the entry file. `*.module.*`: CSS Modules
 */
export function styles({ plugins, css = {} }: { plugins: BundlerPlugin[]; css?: CssOptions }): esbuild.Plugin {
  return {
    name: 'bundler:styles',
    async setup(build) {
      /** esbuild only maps to the CSS it receives: the original sources need inline maps from here */
      const sourcemap = !!build.initialOptions.sourcemap;
      const processor = postcss([
        ...(await Promise.all(plugins.map(async (plugin) => plugin.postcss?.() ?? []))).flat(),
        ...(css.postcss ?? []),
        postcssPresetEnv(css.presetEnv),
      ]);

      const outDir = resolve(build.initialOptions.outdir ?? '.');
      const isOutput = (path: string) => path === outDir || path.startsWith(`${outDir}${sep}`);

      const process = async (
        css: string,
        path: string,
        map: ProcessOptions['map'],
        watchFiles: string[] = [],
      ): Promise<esbuild.OnLoadResult & { watchFiles: string[] }> => {
        const result = await processor.process(css, { from: path, to: path, map });
        /**
         * Tailwind's `@source` files: esbuild then rebuilds on template changes, new files included.
         * Not the build output (Tailwind scans it unless gitignored): each rebuild would trigger the next
         */
        const watchDirs = [];
        for (const message of result.messages) {
          if (message.type === 'dependency' && !isOutput(message.file)) watchFiles.push(message.file);
          if (message.type === 'dir-dependency' && !isOutput(message.dir)) watchDirs.push(message.dir);
        }
        const loader = /\.module\.[^./]+$/.test(path) ? 'local-css' : 'css';
        return { contents: result.css, loader, resolveDir: dirname(path), watchFiles, watchDirs };
      };

      /**
       * esbuild snapshots watched files only after onLoad returns: a change while loading would be lost.
       * Load again if one changed in the meantime
       */
      const load = async (path: string, getResult: () => ReturnType<typeof process>) => {
        for (let attempt = 1; ; attempt++) {
          /** Linux mtimes come from a coarse clock, up to one 10ms tick behind Date.now() */
          const start = Date.now() - 10;
          try {
            const result = await getResult();
            const files = [path, ...result.watchFiles];
            const isStale = files.some((file) => (statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? 0) >= start);
            if (!isStale || attempt === 3) return result;
          } catch (error) {
            /** sass errors: watch the broken file, else fixing a partial wouldn't rebuild */
            const url: unknown = (error as { span?: { url?: unknown } }).span?.url;
            const watchFiles = url instanceof URL && url.protocol === 'file:' ? [fileURLToPath(url)] : [];
            return { errors: [{ text: error instanceof Error ? error.message : String(error) }], watchFiles };
          }
        }
      };

      build.onLoad({ filter: /\.css$/ }, (args) =>
        load(args.path, () => {
          const map = sourcemap && { inline: true, sourcesContent: true };
          return process(readFileSync(args.path, 'utf8'), args.path, map);
        }),
      );

      for (const { stylesheet } of plugins) {
        if (!stylesheet) continue;
        build.onLoad({ filter: stylesheet.filter }, (args) =>
          load(args.path, async () => {
            const { css, map, watchFiles } = await stylesheet.compile(args.path, { sourcemap });
            return process(css, args.path, map ? { prev: map, inline: true } : false, watchFiles);
          }),
        );
      }

      /** reached only if no plugin compiled the file */
      build.onLoad({ filter: /\.s[ac]ss$/ }, () => ({
        errors: [{ text: 'Sass files need the sass() plugin: `plugins: [sass()]`' }],
      }));
    },
  };
}
