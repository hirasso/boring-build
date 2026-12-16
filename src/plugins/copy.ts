import { copyFileSync, globSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import type { BoringPlugin } from '../index.ts';

export type CopyTarget = {
  /** file, folder (copies its contents) or glob, e.g. `node_modules/lazysizes/**\/*.js` */
  src: string;
  /** folder in `outDir` */
  dest: string;
};

/**
 * Get the folder that copied paths are relative to: the folder itself, a file's folder or a glob's static part
 */
export function getBase(src: string) {
  if (statSync(src, { throwIfNoEntry: false })?.isDirectory()) return src;
  const segments = src.split('/');
  const index = segments.findIndex((segment) => /[*?[\]{}]/.test(segment));
  return index === -1 ? dirname(src) : segments.slice(0, index).join('/');
}

/** Get the package in a path like `node_modules/@scope/pkg/dist/*.js` */
const getPackage = (src: string) => src.match(/(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/*?[\]{}]+)/)?.[1];

/**
 * Copy files to `outDir`, once per run. Paths below the glob's base are kept
 */
export function copy(targets: CopyTarget[]): BoringPlugin {
  return {
    name: 'boring:copy',
    dependencies: [...new Set(targets.flatMap(({ src }) => getPackage(src) ?? []))],
    setup(build) {
      const outDir = build.initialOptions.outdir ?? '.';
      for (const { src, dest } of targets) {
        const base = getBase(src);
        const files = globSync(base === src ? `${src}/**` : src);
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
