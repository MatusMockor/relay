import type { MailClient } from '@relay/client';
import {
  buildDemoState,
  createDemoMailClient,
  type DemoServerSearchOptions,
} from '@relay/client/demo';
import { createLocalMailClient } from '@relay/client/local';
import {
  ClientProvider,
  SERVER_SEARCH_DEBOUNCE_MS,
  type ServerSearchState,
  useServerSearchRequest,
} from '@relay/client/react';
import type { RelayBridge, ServerSearchHit, ServerSearchRequest } from '@relay/shared';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';

export const SERVER_DELAY_MS = 100;

export interface SearchProps {
  readonly query: string;
  readonly enabled?: boolean;
  readonly online?: boolean;
  readonly retry?: number;
}

const clients: MailClient[] = [];

export const demoClient = (serverSearch: DemoServerSearchOptions = {}) => {
  const searches: ServerSearchRequest[] = [];
  const client = createDemoMailClient({
    serverSearch: {
      delayMs: SERVER_DELAY_MS,
      ...serverSearch,
      gate: (request) => {
        searches.push(request);
        return serverSearch.gate?.(request);
      },
    },
  });
  clients.push(client);
  return { client, searches };
};

export const localClient = (bridge: RelayBridge): MailClient => {
  const client = createLocalMailClient(bridge);
  clients.push(client);
  return client;
};

export const disposeClients = (): void => {
  clients.splice(0).forEach((client) => {
    client.dispose();
  });
};

export const searchFor = (client: MailClient, initial: SearchProps) => {
  const built: string[] = [];
  const seen: ServerSearchState[] = [];
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <ClientProvider client={client}>{children}</ClientProvider>
  );
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const hook = renderHook(
    (props: SearchProps) => {
      const state = useServerSearchRequest({
        key: props.query,
        enabled: props.enabled ?? true,
        online: props.online ?? true,
        request: (requestId): ServerSearchRequest => {
          built.push(requestId);
          return { requestId, q: props.query };
        },
        debounceMs: SERVER_SEARCH_DEBOUNCE_MS,
        retry: props.retry ?? 0,
      });
      seen.push(state);
      return state;
    },
    { initialProps: initial, wrapper },
  );
  return { hook, built, seen };
};

export const advance = async (ms: number): Promise<void> => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

export const threadIds = (state: ServerSearchState): readonly string[] =>
  'threads' in state ? state.threads.map((thread) => thread.id) : [];

export const archiveHit = (): ServerSearchHit | undefined => {
  const record = [...buildDemoState(new Date()).archive.values()][0];
  const message = record?.messages.at(-1);
  if (record === undefined || message === undefined) {
    return undefined;
  }
  return { thread: record.summary, messageId: message.id, date: message.date };
};
