import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fetchTokenTransport } from '../../src';
import { startGoogleTokenStub, type GoogleTokenStub } from '../support/google-token-stub';

const startPlainTextServer = async (): Promise<{ url: string; server: Server }> => {
  const server = createServer((_request, response) => {
    response.writeHead(502, { 'content-type': 'text/html' });
    response.end('<html>Bad gateway</html>');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${String(port)}/token`, server };
};

describe('fetchTokenTransport', () => {
  let stub: GoogleTokenStub;

  beforeEach(async () => {
    stub = await startGoogleTokenStub();
  });

  afterEach(async () => {
    await stub.close();
  });

  it('posts the form and answers the status and body', async () => {
    stub.respondWith({ status: 400, body: { error: 'invalid_grant' } });

    const response = await fetchTokenTransport().postForm(stub.url, {
      grant_type: 'refresh_token',
      refresh_token: 'refresh-1',
    });

    expect(response).toEqual({ status: 400, body: { error: 'invalid_grant' } });
    expect(stub.requests.map((request) => Object.fromEntries(request))).toEqual([
      { grant_type: 'refresh_token', refresh_token: 'refresh-1' },
    ]);
  });

  it('answers a null body for a non JSON reply', async () => {
    const plain = await startPlainTextServer();

    try {
      const response = await fetchTokenTransport().postForm(plain.url, { grant_type: 'x' });

      expect(response).toEqual({ status: 502, body: null });
    } finally {
      await new Promise<void>((resolve) =>
        plain.server.close(() => {
          resolve();
        }),
      );
    }
  });
});
