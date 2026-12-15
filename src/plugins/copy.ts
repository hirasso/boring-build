import { copyFileSync, globSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import type { BoringPlugin } from '../index.ts';
import { getHashedName, isHashed } from '../hash.ts';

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

/**
 * Copy files to `outDir`, once per run. Paths below the glob's base are kept. With `hash`: hashed names, listed in the manifest
 */
export function copy(targets: CopyTarget[]): BoringPlugin {
  /** path in `outDir` → copied file */
  let copied: Record<string, string> = {};
  return {
    name: 'boring:copy',
    setup(build) {
      const outDir = build.initialOptions.outdir ?? '.';
      const hashed = isHashed(build);
      copied = {};
      for (const { src, dest } of targets) {
        const base = getBase(src);
        const files = globSync(base === src ? `${src}/**` : src);
        if (!files.length) throw new Error(`copy(): nothing found for ${src}`);
        for (const file of files) {
          if (!statSync(file).isFile()) continue;
          const name = join(dest, relative(base, file));
          const target = hashed ? getHashedName(name, readFileSync(file)) : name;
          mkdirSync(dirname(join(outDir, target)), { recursive: true });
          copyFileSync(file, join(outDir, target));
          copied[name] = target;
        }
      }
    },
    manifest: () => copied,
  };
}
