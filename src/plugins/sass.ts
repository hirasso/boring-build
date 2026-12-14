import { dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { BundlerPlugin } from '../index.ts';
import { importPeer } from '../peer.ts';

/** sass' compile options, minus the ones the bundler sets */
export type SassOptions = Omit<import('sass').Options<'sync'>, 'sourceMap' | 'sourceMapIncludeSources'>;

/**
 * Compile `.scss`/`.sass` files with dart-sass (loaded on the first one). `loadPaths` are added to `node_modules`
 */
export function sass(options: SassOptions = {}): BundlerPlugin {
  return {
    name: 'boring:sass',
    stylesheet: {
      filter: /\.s[ac]ss$/,
      async compile(path, { sourcemap }) {
        const { compile } = await importPeer<typeof import('sass')>('sass', 'sass()');
        const result = compile(path, {
          ...options,
          loadPaths: ['node_modules', ...(options.loadPaths ?? [])],
          sourceMap: sourcemap,
          sourceMapIncludeSources: true,
        });
        /** Lightning CSS mangles `file:` URLs in sources */
        const getSource = (source: string) =>
          source.startsWith('file:') ? relative(dirname(path), fileURLToPath(source)) : source;
        return {
          css: result.css,
          map: result.sourceMap && { ...result.sourceMap, sources: result.sourceMap.sources.map(getSource) },
          watchFiles: result.loadedUrls.filter((url) => url.protocol === 'file:').map((url) => fileURLToPath(url)),
        };
      },
    },
  };
}
