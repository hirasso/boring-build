import http from 'node:http';
import type { AddressInfo } from 'node:net';

/** pages served by a dev server (e.g. the `lan()` proxy) connect here */
export const reloadPath = '/__boring/reload';

/**
 * Start the live reload server: browsers connect via server-sent events
 * @param port 0: random free one
 */
export async function startReloadServer(port: number) {
  const clients = new Set<http.ServerResponse>();

  /** serve the live reload stream to a browser */
  const addClient = (req: http.IncomingMessage, res: http.ServerResponse) => {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Access-Control-Allow-Origin': '*', // pi-lens-ignore: cors-wildcard -- pages on any origin connect; no credentials, no data
    });
    res.flushHeaders();
    clients.add(res);
    req.on('close', () => clients.delete(res));
  };

  const server = http.createServer(addClient);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, () => resolve(undefined));
  });

  return {
    port: (server.address() as AddressInfo).port,
    addClient,
    /** reload all browsers, or inject the given stylesheets */
    notify(cssFiles?: string[]) {
      const [event, data] = cssFiles ? ['css', JSON.stringify(cssFiles)] : ['reload', ''];
      for (const res of clients) res.write(`event: ${event}\ndata: ${data}\n\n`);
    },
    close() {
      for (const res of clients) res.end();
      server.close();
    },
  };
}

/**
 * Get the live reload client as a script, for the dev build's banner
 * @param siteHost set if a proxy serves the site: there, connect same-origin
 */
export function getClientScript(url: string, siteHost: string | undefined) {
  return `(${String(liveReloadClient)})(...${JSON.stringify([url, siteHost, reloadPath])});`;
}

/* node:coverage disable */
/**
 * Runs in the browser. With `splitting` the banner lands in every chunk: one client per page only
 */
function liveReloadClient(url: string, siteHost: string | undefined, proxyPath: string) {
  const w: Window & { __boringLiveReload?: boolean } = window;
  if (w.__boringLiveReload) return;
  w.__boringLiveReload = true;
  const events = new EventSource(siteHost && location.host !== siteHost ? proxyPath : url);
  events.addEventListener('reload', () => location.reload());
  events.addEventListener('css', (event) => {
    const files: string[] = JSON.parse(event.data);
    const links = document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]');
    for (const link of links) {
      const url = new URL(link.href);
      if (!files.some((file) => url.pathname.endsWith(`/${file}`))) continue;
      url.searchParams.set('v', String(Date.now()));
      // swap after the new stylesheet has loaded to avoid a flash of unstyled content
      const clone = link.cloneNode() as HTMLLinkElement;
      clone.href = url.href;
      clone.onload = () => link.remove();
      link.after(clone);
    }
  });
}
/* node:coverage enable */
