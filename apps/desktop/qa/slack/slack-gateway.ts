import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { type AddressInfo, connect } from 'node:net';
import type { Duplex } from 'node:stream';
import { readBody, sendJson, type SlackStub } from '@relay/config/test-infra';

export interface SlackGateway {
  readonly port: number;
  close(): Promise<void>;
}

const FORWARDED = ['content-type', 'x-oauth-scopes', 'retry-after'] as const;
const SOCKET_HOST = /^wss-(\d+)\.slack\.com$/;

const ownerOf = (stubs: readonly SlackStub[], authorization: string): number =>
  stubs.findIndex(({ self }) =>
    [self.userToken, self.appToken].some((token) => authorization === `Bearer ${token}`),
  );

const withSlackSocketHost = (body: Buffer, stub: SlackStub, index: number): Buffer =>
  Buffer.from(
    body
      .toString('utf8')
      .replace(
        `ws://127.0.0.1:${String(stub.socket.port)}`,
        `wss://wss-${String(index)}.slack.com`,
      ),
  );

const forward = async (
  stubs: readonly SlackStub[],
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> => {
  const body = await readBody(request);
  const authorization = request.headers.authorization ?? '';
  const index = ownerOf(stubs, authorization);
  const stub = stubs[index];
  if (stub === undefined) {
    sendJson(response, 200, { ok: false, error: 'invalid_auth' });
    return;
  }
  const answer = await fetch(`${stub.url}${request.url ?? '/'}`, {
    method: request.method ?? 'GET',
    headers: {
      authorization,
      'content-type': request.headers['content-type'] ?? 'application/octet-stream',
    },
    ...(request.method === 'POST' ? { body } : {}),
  });
  const headers = FORWARDED.flatMap((name) => {
    const value = answer.headers.get(name);
    return value === null ? [] : [[name, value] as const];
  });
  const payload = Buffer.from(await answer.arrayBuffer());
  response.writeHead(answer.status, Object.fromEntries(headers));
  response.end(withSlackSocketHost(payload, stub, index));
};

const joinSocket = (
  stubs: readonly SlackStub[],
  request: IncomingMessage,
  client: Duplex,
  head: Buffer,
): void => {
  const index = Number(SOCKET_HOST.exec(request.headers.host ?? '')?.[1] ?? -1);
  const stub = stubs[index];
  if (stub === undefined) {
    client.destroy();
    return;
  }
  const upstream = connect(stub.socket.port, '127.0.0.1');
  const headers = request.rawHeaders.flatMap((value, position, all) =>
    position % 2 === 0 ? [`${value}: ${all[position + 1] ?? ''}`] : [],
  );
  upstream.write(`GET ${request.url ?? '/'} HTTP/1.1\r\n${headers.join('\r\n')}\r\n\r\n`);
  upstream.write(head);
  client.pipe(upstream).pipe(client);
  const drop = (): void => {
    client.destroy();
    upstream.destroy();
  };
  [client, upstream].forEach((side) => side.on('error', drop).on('close', drop));
};

export const startSlackGateway = async (stubs: readonly SlackStub[]): Promise<SlackGateway> => {
  const server = createServer((request, response) => {
    forward(stubs, request, response).catch(() => {
      response.destroy();
    });
  });
  server.on('upgrade', (request, client, head) => {
    joinSocket(stubs, request, client, head);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    port: (server.address() as AddressInfo).port,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(() => {
          resolve();
        });
      }),
  };
};
