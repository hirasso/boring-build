import type { BundlerPlugin } from '../index.ts';
import { importPeer } from '../peer.ts';

/**
 * Tailwind v4 via `@tailwindcss/postcss`. `@source` templates are watched: new classes rebuild the CSS
 */
export function tailwindcss(): BundlerPlugin {
  return {
    name: 'bundler:tailwindcss',
    async postcss() {
      const packages = ['@tailwindcss/postcss', 'tailwindcss'];
      return [(await importPeer('@tailwindcss/postcss', 'tailwindcss()', packages)).default()];
    },
  };
}
