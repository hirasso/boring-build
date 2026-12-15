import { execFileSync, execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { styleText } from 'node:util';

/**
 * Get the install command for dev dependencies, for the project's package manager
 */
function getInstallCommand(packages: string[]) {
  let manager: string | undefined;
  try {
    manager = JSON.parse(readFileSync('package.json', 'utf8')).packageManager?.split('@')[0];
  } catch {
    /** no package.json */
  }
  manager ??= [
    ['pnpm', 'pnpm-lock.yaml'],
    ['yarn', 'yarn.lock'],
    ['bun', 'bun.lock'],
    ['bun', 'bun.lockb'],
  ].find(([, lockfile]) => existsSync(lockfile))?.[0];
  const commands: Record<string, string> = { pnpm: 'pnpm add -D', yarn: 'yarn add -D', bun: 'bun add -d' };
  const add = commands[manager ?? ''] ?? 'npm install -D';
  /** else pnpm stops on build scripts: sass' unused optional @parcel/watcher, favilib's sharp */
  const builds = { sass: "'!@parcel/watcher'", favilib: 'sharp' };
  const flags =
    manager === 'pnpm'
      ? Object.entries(builds)
          .filter(([name]) => packages.includes(name))
          .map(([, build]) => ` --allow-build=${build}`)
          .join('')
      : '';
  return `${add} ${packages.join(' ')}${flags}`;
}

/**
 * Ask a yes/no question, default yes. Only in an interactive terminal outside CI
 */
async function confirm(question: string) {
  if (!process.stdin.isTTY || !process.stdout.isTTY || process.env.CI) return false;
  /** terminal: false keeps Ctrl+C a real SIGINT */
  const readline = createInterface({ input: process.stdin, output: process.stdout, terminal: false });
  try {
    return /^(y|yes)?$/i.test((await readline.question(`${question} ${styleText('dim', '[Y/n]')} `)).trim());
  } finally {
    readline.close();
  }
}

async function importOrInstall<T>(name: string, plugin: string, packages: string[]): Promise<T> {
  try {
    return await import(name);
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException;
    if (code !== 'ERR_MODULE_NOT_FOUND' || !message.includes(`'${name}'`)) throw error;
    const command = getInstallCommand(packages);
    const getRequires = (style: (url: string) => string) =>
      `The ${plugin} plugin requires ${packages.map((p) => `${p} (${style(`https://www.npmjs.com/package/${p}`)})`).join(' and ')}`;
    if (!(await confirm(`\n📦 ${getRequires((url) => styleText('cyan', url))}\n   Install now? ${command}`))) {
      throw new Error(`${getRequires((url) => url)}. Install: ${command}`, { cause: error });
    }
    execSync(command, { stdio: 'inherit' });
    /** this process cached the failed lookup: resolve in a fresh one */
    const script = `process.stdout.write(import.meta.resolve(${JSON.stringify(name)}))`;
    return await import(execFileSync(process.execPath, ['--input-type=module', '--eval', script], { encoding: 'utf8' }));
  }
}

/** one prompt per package, even if several files need it at once */
const imports = new Map<string, Promise<any>>();

/**
 * Import an optional peer dependency. If it's missing: offer to install it (interactive terminal), else fail with an install hint
 * @param plugin what needs it, e.g. `tailwindcss()`
 * @param packages what to install (default: `name`)
 */
export function importPeer<T = any>(name: string, plugin: string, packages = [name]): Promise<T> {
  let promise = imports.get(name);
  if (!promise) {
    promise = importOrInstall<T>(name, plugin, packages);
    imports.set(name, promise);
    /** declined or failed: ask again next time */
    promise.catch(() => imports.delete(name));
  }
  return promise;
}
