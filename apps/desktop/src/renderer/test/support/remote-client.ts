import type { MailClient } from '@relay/client';
import { afterEach, beforeEach, expect } from 'vitest';
import { HttpApi } from '../../src/data/remote/HttpApi';
import { RendererTokenSession } from '../../src/data/remote/RendererTokenSession';
import { createRemoteMailClient } from '../../src/data/remote/RemoteMailClient';
import { MemoryTokenStore } from '../../src/data/remote/TokenStore';
import { type ContractServer, startContractServer } from './contract-server';
import { tokens } from './fixtures';

export interface RemoteClientHarness {
  readonly server: () => ContractServer;
  readonly connect: () => MailClient;
}

export const useRemoteClient = (): RemoteClientHarness => {
  const state: { server: ContractServer | null; client: MailClient | null } = {
    server: null,
    client: null,
  };
  const store = new MemoryTokenStore();
  const server = (): ContractServer => {
    const current = state.server;
    expect(current).not.toBeNull();
    return current as ContractServer;
  };

  beforeEach(async () => {
    state.server = await startContractServer();
    await store.save(tokens('access-1'));
  });

  afterEach(async () => {
    state.client?.dispose();
    state.client = null;
    await state.server?.close();
    state.server = null;
  });

  return {
    server,
    connect: () => {
      const { url } = server();
      const client = createRemoteMailClient({
        http: new HttpApi({
          baseUrl: url,
          session: new RendererTokenSession({ baseUrl: url, tokens: store }),
        }),
        reconnectDelayMs: 20,
      });
      state.client = client;
      return client;
    },
  };
};
