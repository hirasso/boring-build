import type * as esbuild from 'esbuild';
import postcss, { type AcceptedPlugin } from 'postcss';
import { browserslistToTargets, transform } from 'lightningcss';
import { readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { BoringPlugin, LightningcssOptions } from './index.ts';
import { isInside } from './paths.ts';

/** CSS to transform. `map`: source map of `css` */
type CssInput = { css: string; path: string; maps: boolean; map?: string };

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
  plugins: BoringPlugin[];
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
      const isOutput = (path: string) => isInside(path, outDir);

      const runPostcss = processor && (async ({ css, path, maps, map }: CssInput) => {
        const result = await processor.process(css, {
          from: path,
          to: path,
          map: maps && { prev: map ?? false, inline: false, annotation: false, sourcesContent: true },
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
      });

      /**
       * Run postcss (if there are plugins), then Lightning CSS
       * @param importedFiles files the stylesheet compiler read, rebuild on change
       */
      const transformCss = async (
        input: CssInput,
        importedFiles: string[] = [],
      ): Promise<esbuild.OnLoadResult & { watchFiles: string[] }> => {
        const { path, maps } = input;
        let { css, map } = input;
        const watchFiles = [...importedFiles];
        const watchDirs: string[] = [];
        if (runPostcss) {
          const result = await runPostcss(input);
          ({ css, map } = result);
          watchFiles.push(...result.watchFiles);
          watchDirs.push(...result.watchDirs);
        }

        /** Lightning CSS positions point into the CSS it got: map them back to the source */
        const getLocation = ({ line, column }: { line: number; column: number }): esbuild.PartialMessage['location'] => {
          const origin = map && new postcss.Input(css, { from: path, map: { prev: map } }).origin(line, column);
          if (!origin) return getFileLocation(path, line, column, css);
          return getFileLocation(origin.file ?? origin.url, origin.line, origin.column, origin.source);
        };

        let result: ReturnType<typeof transform>;
        try {
          result = transform({
            targets,
            ...lightningcss,
            filename: path,
            projectRoot: dirname(path),
            code: Buffer.from(css),
            sourceMap: maps,
            inputSourceMap: map,
          });
        } catch (error) {
          const { loc } = error as { loc?: { line: number; column: number } };
          if (!loc) throw error;
          return { errors: [{ text: (error as Error).message, location: getLocation(loc) }], watchFiles, watchDirs };
        }
        let contents = result.code.toString();
        if (result.map) contents += `\n/*# sourceMappingURL=data:application/json;base64,${Buffer.from(result.map).toString('base64')} */\n`;
        /** `:global`/`:local` are esbuild's (CSS Modules), unknown to Lightning CSS */
        const warnings = result.warnings
          .filter(({ value }) => !['global', 'local'].includes((value as { value?: unknown } | undefined)?.value as string))
          .map(({ message, loc }) => ({ text: message, location: getLocation(loc) }));

        const loader = /\.module\.[^./]+$/.test(path) ? 'local-css' : 'css';
        return { contents, loader, resolveDir: dirname(path), watchFiles, watchDirs, warnings };
      };

      type GetResult = (maps: boolean) => ReturnType<typeof transformCss>;

      /** without maps, messages point into compiled CSS: compile again with maps (only then, maps cost time) */
      const getMappedResult = async (getResult: GetResult) => {
        const result = await getResult(sourcemap);
        if (sourcemap || !(result.errors?.length || result.warnings?.length)) return result;
        const { errors, warnings } = await getResult(true);
        return { ...result, errors, warnings };
      };

      /**
       * esbuild snapshots watched files only after onLoad returns: a change while loading would be lost.
       * Load again if one changed in the meantime
       */
      const load = async (path: string, getResult: GetResult) => {
        for (let attempt = 1; ; attempt++) {
          /** Linux mtimes come from a coarse clock, up to one 10ms tick behind Date.now() */
          const start = Date.now() - 10;
          try {
            const result = await getMappedResult(getResult);
            const files = [path, ...result.watchFiles];
            const isStale = files.some((file) => (statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? 0) >= start);
            if (!isStale || attempt === 3) return result;
          } catch (error) {
            return { errors: [getErrorMessage(error)], watchFiles: getErrorWatchFiles(error) };
          }
        }
      };

      build.onLoad({ filter: /\.css$/ }, (args) =>
        load(args.path, (maps) => transformCss({ css: readFileSync(args.path, 'utf8'), path: args.path, maps })),
      );

      for (const { stylesheet } of plugins) {
        if (!stylesheet) continue;
        build.onLoad({ filter: stylesheet.filter }, (args) =>
          load(args.path, async (maps) => {
            const { css, map, watchFiles } = await stylesheet.compile(args.path, { sourcemap: maps });
            return transformCss({ css, path: args.path, maps, map: typeof map === 'object' ? JSON.stringify(map) : map }, watchFiles);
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

/** esbuild location from 1-based line and column, with the line's text for the code frame */
function getFileLocation(file: string, line: number, column: number, source?: string): esbuild.PartialMessage['location'] {
  return { file, line, column: column - 1, lineText: source?.split('\n')[line - 1] };
}

/** sass and PostCSS errors: their message and position, without the position repeated in the text */
function getErrorMessage(error: unknown): esbuild.PartialMessage {
  const sassMessage = getSassMessage(error);
  if (sassMessage) return sassMessage;
  if (error instanceof postcss.CssSyntaxError && error.file && error.line && error.column) {
    return { text: error.reason, location: getFileLocation(error.file, error.line, error.column, error.source) };
  }
  return { text: error instanceof Error ? error.message : String(error) };
}

function getSassMessage(error: unknown): esbuild.PartialMessage | undefined {
  const { sassMessage, sassStack, span } = error as { sassMessage?: string; sassStack: string; span?: SassSpan };
  if (!sassMessage || !span?.url) return;
  const { line, column } = span.start;
  const file = span.url.protocol === 'file:' ? fileURLToPath(span.url) : span.url.href;
  const location = { file, line: line + 1, column, lineText: span.context?.split('\n')[0] };
  return { text: sassMessage, location, notes: [{ text: sassStack.trim() }] };
}

/** sass errors: watch the broken file, else fixing a partial wouldn't rebuild */
function getErrorWatchFiles(error: unknown) {
  const url = (error as { span?: SassSpan }).span?.url;
  return url instanceof URL && url.protocol === 'file:' ? [fileURLToPath(url)] : [];
}

type SassSpan = { url?: URL; start: { line: number; column: number }; context?: string };
