import { createHash } from 'node:crypto';
import { extname } from 'node:path';
import type { PluginBuild } from 'esbuild';

/**
 * Get a short content hash, for file names and `?v=` query strings
 */
export function getContentHash(contents: string | Uint8Array) {
  return createHash('md5').update(contents).digest('hex').slice(0, 8);
}

/** production build with `hash`: file names get content hashes */
export function isHashed(build: PluginBuild) {
  return String(build.initialOptions.entryNames).includes('[hash]');
}

/**
 * Get `file` with the content hash before its extension: `logo.svg` → `logo-<hash>.svg`
 */
export function getHashedName(file: string, contents: string | Uint8Array) {
  const ext = extname(file);
  return `${file.slice(0, file.length - ext.length)}-${getContentHash(contents)}${ext}`;
}
