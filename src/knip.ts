import { relative } from 'node:path';
import { getConfigPath, loadConfig } from './config.ts';
import { getPlugins } from './build.ts';

/** The parts of Knip's config `knipConfig()` sets, plus anything else Knip takes */
export type KnipConfig = {
  entry?: string | string[];
  ignoreDependencies?: (string | RegExp)[];
  compilers?: Record<string, ((text: string, path: string) => string | Promise<string>) | boolean>;
  [key: string]: unknown;
};

/** `@import`, `@plugin`, `@config`, `@reference` like Knip's Tailwind compiler, which a `css` compiler replaces */
const cssImport = /@(?:(?:import|config|plugin|reference)\s+['"]([^'"]+)['"]|import\s+url\(\s*['"]?([^'")\s]+)['"]?\s*\))/g;

/**
 * Get the CSS imports as JS imports, for Knip. Without Tailwind installed, Knip doesn't read `.css` at all
 */
export function getCssImports(text: string) {
  return [...text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(cssImport)]
    .map((match) => match[1] ?? match[2])
    .filter((specifier) => !/^(\/\/|[a-z][a-z\d+.-]*:)/i.test(specifier))
    .map((specifier) => `import '${specifier}';`)
    .join('\n');
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Merge `overrides` on top of `config`: arrays are concatenated, objects merged
 */
function merge(config: KnipConfig, overrides: KnipConfig): KnipConfig {
  const merged = { ...config };
  for (const [key, value] of Object.entries(overrides)) {
    const current = merged[key];
    if (Array.isArray(current)) merged[key] = [...current, ...[value].flat()];
    else if (isObject(current) && isObject(value)) merged[key] = { ...current, ...value };
    else merged[key] = value;
  }
  return merged;
}

/**
 * Knip config from `boring.config.ts` (production mode): its `input`, the config itself and the files from the plugins' `uses()` as entries,
 * the packages from `uses()` as used, a `.css` import scanner. For `knip.ts`
 */
export function knipConfig(overrides: KnipConfig = {}) {
  return async (): Promise<KnipConfig> => {
    const config = await loadConfig('production');
    const uses = getPlugins(config).map((plugin) => plugin.uses?.() ?? {});
    const packages = uses.flatMap(({ packages = [] }) => packages);
    const files = uses.flatMap(({ files = [] }) => files);
    return merge(
      {
        entry: [...new Set([relative(process.cwd(), getConfigPath()), ...[config.input].flat(), ...files])],
        ignoreDependencies: [...new Set(packages)],
        compilers: { css: getCssImports },
      },
      overrides,
    );
  };
}
