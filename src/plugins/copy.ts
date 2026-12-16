import { copyFileSync, globSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import type { BoringPlugin } from '../index.ts';
import { getBase } from '../paths.ts';

export type CopyTarget = {
  /** file, folder (copies its contents) or glob, e.g. `node_modules/lazysizes/**\/*.js` */
  src: string;
  /** folder in `outDir` */
  dest: string;
};

/** Get the package in a path like `node_modules/@scope/pkg/dist/*.js` */
const getPackage = (src: string) => src.match(/(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/*?[\]{}]+)/)?.[1];

/** Get a glob for `src`: a folder's contents, else `src` itself */
const getGlob = (src: string) => (getBase(src) === src ? `${src}/**` : src);

/**
 * Copy files to `outDir`, once per run. Paths below the glob's base are kept
 */
export function copy(targets: CopyTarget[]): BoringPlugin {
  return {
    name: 'boring:copy',
    uses: () => ({
      packages: [...new Set(targets.flatMap(({ src }) => getPackage(src) ?? []))],
      files: targets.flatMap(({ src }) => (getPackage(src) ? [] : getGlob(src))),
    }),
    setup(build) {
      const outDir = build.initialOptions.outdir ?? '.';
      for (const { src, dest } of targets) {
        const base = getBase(src);
        const files = globSync(getGlob(src));
        if (!files.length) throw new Error(`copy(): nothing found for ${src}`);
        for (const file of files) {
          if (!statSync(file).isFile()) continue;
          const target = join(outDir, dest, relative(base, file));
          mkdirSync(dirname(target), { recursive: true });
          copyFileSync(file, target);
        }
      }
    },
  };
}
