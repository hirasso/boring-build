import { statSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';

/**
 * `path` is `dir` or below it (relative paths: from the cwd)
 */
export function isInside(path: string, dir: string) {
  const rel = relative(resolve(dir), resolve(path));
  return rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

/**
 * Get the folder that a file, folder or glob's matches are relative to: the folder itself, a file's folder or a glob's static part
 */
export function getBase(src: string) {
  if (statSync(src, { throwIfNoEntry: false })?.isDirectory()) return src;
  const segments = src.split('/');
  const index = segments.findIndex((segment) => /[*?[\]{}]/.test(segment));
  return index === -1 ? dirname(src) : segments.slice(0, index).join('/');
}
