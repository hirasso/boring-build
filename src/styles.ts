import type * as esbuild from 'esbuild';
import postcss, { type AcceptedPlugin } from 'postcss';
import { browserslistToTargets, transform } from 'lightningcss';
import { readFileSync, statSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { BundlerPlugin, LightningcssOptions } from './index.ts';

/**
 * CSS pipeline, always on (not a user plugin): compile stylesheets with the plugins' `stylesheet` hooks, run the postcss plugins
 * (if any), then Lightning CSS (lowering, prefixes) on them and on plain .css. url() is resolved relative to the entry file.
 * `*.module.*`: CSS Modules
 */
export function styles({
  plugins,
  browsers,
  postcss: postcssPlugins = [],
  lightningcss = {},
}: {
  plugins: BundlerPlugin[];
  browsers: string[];
  postcss?: AcceptedPlugin[];
  lightningcss?: LightningcssOptions;
}): esbuild.Plugin {
  return {
    name: 'boring:styles',
    async setup(build) {
      /** esbuild only maps to the CSS it receives: the original sources need inline maps from here */
      const sourcemap = !!build.initialOptions.sourcemap;
      const allPostcssPlugins = [
        ...(await Promise.all(plugins.map(async (plugin) => plugin.postcss?.() ?? []))).flat(),
        ...postcssPlugins,
      ];
      const processor = allPostcssPlugins.length ? postcss(allPostcssPlugins) : undefined;
      const targets = browserslistToTargets(browsers);

      const outDir = resolve(build.initialOptions.outdir ?? '.');
      const isOutput = (path: string) => path === outDir || path.startsWith(`${outDir}${sep}`);

      const runPostcss = async (processor: postcss.Processor, css: string, path: string, map?: string) => {
        const result = await processor.process(css, {
          from: path,
          to: path,
          map: sourcemap && { prev: map ?? false, inline: false, annotation: false, sourcesContent: true },
        });
        /**
         * Tailwind's `@source` files: esbuild then rebuilds on template changes, new files included.
         * Not the build output (Tailwind scans it unless gitignored): each rebuild would trigger the next
         */
        const watchFiles = result.messages
          .filter((message) => message.type === 'dependency' && !isOutput(message.file))
          .map((message) => message.file as string);
        const watchDirs = result.messages
          .filter((message) => message.type === 'dir-dependency' && !isOutput(message.dir))
          .map((message) => message.dir as string);
        return { css: result.css, map: result.map?.toString(), watchFiles, watchDirs };
      };

      const process = async (
        css: string,
        path: string,
        map?: string,
        watchFiles: string[] = [],
      ): Promise<esbuild.OnLoadResult & { watchFiles: string[] }> => {
        const watchDirs: string[] = [];
        if (processor) {
          const result = await runPostcss(processor, css, path, map);
          ({ css, map } = result);
          watchFiles.push(...result.watchFiles);
          watchDirs.push(...result.watchDirs);
        }

        const result = transform({
          targets,
          ...lightningcss,
          filename: path,
          projectRoot: dirname(path),
          code: Buffer.from(css),
          sourceMap: sourcemap,
          inputSourceMap: map,
        });
        let contents = result.code.toString();
        if (result.map) contents += `\n/*# sourceMappingURL=data:application/json;base64,${Buffer.from(result.map).toString('base64')} */\n`;
        /** `:global`/`:local` are esbuild's (CSS Modules), unknown to Lightning CSS */
        const warnings = result.warnings
          .filter(({ value }) => !['global', 'local'].includes((value as { value?: unknown } | undefined)?.value as string))
          .map(({ message, loc }) => ({ text: message, location: { file: path, line: loc.line, column: loc.column - 1 } }));

        const loader = /\.module\.[^./]+$/.test(path) ? 'local-css' : 'css';
        return { contents, loader, resolveDir: dirname(path), watchFiles, watchDirs, warnings };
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

      build.onLoad({ filter: /\.css$/ }, (args) => load(args.path, () => process(readFileSync(args.path, 'utf8'), args.path)));

      for (const { stylesheet } of plugins) {
        if (!stylesheet) continue;
        build.onLoad({ filter: stylesheet.filter }, (args) =>
          load(args.path, async () => {
            const { css, map, watchFiles } = await stylesheet.compile(args.path, { sourcemap });
            return process(css, args.path, typeof map === 'object' ? JSON.stringify(map) : map, watchFiles);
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
