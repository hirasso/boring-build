import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FaviconOptions } from 'favilib';
import type { BundlerPlugin } from '../index.ts';
import { importPeer } from '../peer.ts';

export type FaviconsOptions = {
  /** source image, e.g. an svg */
  src: string;
  name: string;
  /** default: `name` */
  shortName?: string;
  /** folder in `outDir` (default `favicons`) */
  dest?: string;
  /** another folder for `favicon.ico`, e.g. the web root */
  ico?: string;
  /** passed to favilib */
  favilib?: Partial<Omit<FaviconOptions, 'name' | 'short_name'>>;
};

/**
 * Favicons and a webmanifest via favilib, once per run, in parallel with the first build
 */
export function favicons(options: FaviconsOptions): BundlerPlugin {
  return {
    name: 'bundler:favicons',
    setup(build) {
      const outDir = build.initialOptions.outdir ?? '.';
      /** settled right away: a rejection before onEnd would crash the process */
      let done: Promise<unknown> | undefined = writeFavicons(options, outDir).then(
        () => undefined,
        (error: unknown) => error,
      );
      build.onEnd(async () => {
        const error = await done;
        done = undefined;
        if (error) throw error;
      });
    },
  };
}

async function writeFavicons({ src, name, shortName, dest = 'favicons', ico, favilib = {} }: FaviconsOptions, outDir: string) {
  const { default: generate } = await importPeer<typeof import('favilib')>('favilib', 'favicons()');
  const { images, files } = await generate(src, {
    name_localized: undefined,
    short_name_localized: undefined,
    manifestRelativePaths: true,
    ...favilib,
    name,
    short_name: shortName ?? name,
  });
  const dir = join(outDir, dest);
  mkdirSync(dir, { recursive: true });
  for (const file of [...images, ...files]) {
    writeFileSync(join(dir, file.name), file.contents);
    if (ico && file.name === 'favicon.ico') {
      mkdirSync(ico, { recursive: true });
      writeFileSync(join(ico, file.name), file.contents);
    }
  }
}
