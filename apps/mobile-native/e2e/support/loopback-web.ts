import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { z } from 'zod';
import { type Rgb, solidPng } from './png.ts';

export const LOOPBACK_WEB_PORT = 8095;
const LOOPBACK_HOSTS = ['127.0.0.1', '::1'] as const;
const CONTROL_PREFIX = '/__';
const PAGE_TITLE = 'Relay E2E stránka';
const MAX_DELAY_MS = 5_000;

export interface LoggedRequest {
  readonly method: string;
  readonly host: string;
  readonly path: string;
}

export interface LoopbackWeb {
  readonly url: string;
  readonly requests: readonly LoggedRequest[];
  close(): Promise<void>;
}

export interface ControlAnswer {
  readonly json: unknown;
}

export type ControlAction = () => Promise<ControlAnswer | null>;

const DelaySchema = z.coerce.number().int().min(0).max(MAX_DELAY_MS).catch(0);

const IMAGE_SIZES: readonly (readonly [RegExp, number, number, Rgb])[] = [
  [/pixel/, 1, 1, { red: 255, green: 255, blue: 255 }],
  [/equal-/, 600, 400, { red: 255, green: 149, blue: 0 }],
  [/hero/, 600, 300, { red: 175, green: 82, blue: 222 }],
  [/./, 64, 64, { red: 142, green: 142, blue: 147 }],
];

const imageOf = (path: string): Buffer => {
  const [, width, height, color] = IMAGE_SIZES.find(([pattern]) => pattern.test(path)) ?? [];
  return solidPng(width ?? 1, height ?? 1, color ?? { red: 0, green: 0, blue: 0 });
};

const pageOf = (path: string): string =>
  `<!doctype html><html><head><meta name="viewport" content="width=device-width"><title>${PAGE_TITLE}</title></head><body><h1>${PAGE_TITLE}</h1><p>${path}</p></body></html>`;

const serve = (path: string, response: ServerResponse): void => {
  if (/\.(?:png|gif)$/.test(path)) {
    response.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' });
    response.end(imageOf(path));
    return;
  }
  if (path.endsWith('.woff2')) {
    response.writeHead(200, { 'content-type': 'font/woff2', 'cache-control': 'no-store' });
    response.end(Buffer.alloc(64));
    return;
  }
  response.writeHead(200, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
  });
  response.end(pageOf(path));
};

const countOf = (requests: readonly LoggedRequest[], url: URL): number => {
  const prefix = url.searchParams.get('prefix') ?? '/';
  return requests.filter((request) => request.path.startsWith(prefix)).length;
};

const control = async (
  url: URL,
  requests: readonly LoggedRequest[],
  actions: Readonly<Record<string, ControlAction>>,
  response: ServerResponse,
): Promise<void> => {
  if (url.pathname === '/__requests') {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ count: countOf(requests, url) }));
    return;
  }
  const action = actions[url.pathname.slice(CONTROL_PREFIX.length)];
  if (action === undefined) {
    response.writeHead(404).end();
    return;
  }
  const answer = await action();
  if (answer === null) {
    response.writeHead(204).end();
    return;
  }
  response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  response.end(JSON.stringify(answer.json));
};

const listen = (server: Server, host: string, port: number): Promise<void> =>
  new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.off('error', reject);
      resolve();
    });
  });

const closeServer = (server: Server): Promise<void> =>
  new Promise((resolve) => {
    server.closeAllConnections();
    server.close(() => {
      resolve();
    });
  });

const listenAll = async (servers: readonly Server[], port: number): Promise<void> => {
  const results = await Promise.allSettled(
    servers.map((server, index) => listen(server, LOOPBACK_HOSTS[index] ?? '', port)),
  );
  const failure = results.find((result) => result.status === 'rejected');
  if (failure === undefined) {
    return;
  }
  await Promise.all(servers.filter((server) => server.listening).map(closeServer));
  throw failure.reason;
};

export const startLoopbackWeb = async (
  actions: Readonly<Record<string, ControlAction>>,
  port = LOOPBACK_WEB_PORT,
): Promise<LoopbackWeb> => {
  const requests: LoggedRequest[] = [];
  const handle = (incoming: IncomingMessage, response: ServerResponse): void => {
    const url = new URL(incoming.url ?? '/', 'http://loopback');
    if (url.pathname.startsWith(CONTROL_PREFIX)) {
      void control(url, requests, actions, response).catch(() => response.writeHead(500).end());
      return;
    }
    const host = incoming.headers.host ?? '';
    requests.push({ method: incoming.method ?? 'GET', host, path: url.pathname });
    console.log(`[e2e] web ${incoming.method ?? 'GET'} ${host}${url.pathname}`);
    setTimeout(
      () => {
        serve(url.pathname, response);
      },
      DelaySchema.parse(url.searchParams.get('delay')),
    );
  };
  const servers = LOOPBACK_HOSTS.map(() => createServer(handle));
  await listenAll(servers, port);
  return {
    url: `http://127.0.0.1:${String(port)}`,
    requests,
    close: async () => {
      await Promise.all(servers.map(closeServer));
    },
  };
};
