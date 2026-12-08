import type { ServerSearchRequest, ServerSearchStatus, ThreadSummary } from '@relay/shared';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MailClient } from '../MailClient';
import { useClient } from './client-context';

export const SERVER_SEARCH_DEBOUNCE_MS = 300;

export type ServerSearchState =
  | { readonly status: 'idle' }
  | { readonly status: 'pending'; readonly key: string }
  | {
      readonly status: ServerSearchStatus;
      readonly key: string;
      readonly threads: readonly ThreadSummary[];
    }
  | { readonly status: 'failed'; readonly key: string };

export interface ServerSearchRequestInput {
  readonly key: string;
  readonly enabled: boolean;
  readonly online: boolean;
  readonly request: (requestId: string) => ServerSearchRequest;
  readonly debounceMs: number;
  readonly retry: number;
}

interface Answer {
  readonly key: string;
  readonly retry: number;
  readonly state: ServerSearchState;
}

const IDLE: ServerSearchState = { status: 'idle' };
const unsupportedClients = new WeakSet<MailClient>();

let requestCounter = 0;

const nextRequestId = (): string => {
  requestCounter += 1;
  return `search-${String(requestCounter)}`;
};

export const useServerSearchRequest = (input: ServerSearchRequestInput): ServerSearchState => {
  const client = useClient();
  const { key, enabled, online, debounceMs, retry } = input;
  const [answer, setAnswer] = useState<Answer | null>(null);
  const requestRef = useRef(input.request);
  useLayoutEffect(() => {
    requestRef.current = input.request;
  });
  const active = enabled && online && !unsupportedClients.has(client);
  useEffect(() => {
    if (!active) {
      return;
    }
    let live = true;
    const requestId = nextRequestId();
    const settle = (state: ServerSearchState): void => {
      setAnswer({ key, retry, state });
    };
    const timer = setTimeout(() => {
      client.searchServer(requestRef.current(requestId)).then(
        (response) => {
          if (!live || response.requestId !== requestId) {
            return;
          }
          if (response.status === 'unsupported') {
            unsupportedClients.add(client);
          }
          settle({ status: response.status, key, threads: response.hits.map((hit) => hit.thread) });
        },
        () => {
          if (live) {
            settle({ status: 'failed', key });
          }
        },
      );
    }, debounceMs);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [active, client, debounceMs, key, retry]);
  if (!enabled) {
    return IDLE;
  }
  if (unsupportedClients.has(client)) {
    return { status: 'unsupported', key, threads: [] };
  }
  if (!online) {
    return { status: 'offline', key, threads: [] };
  }
  if (answer === null || answer.key !== key || answer.retry !== retry) {
    return { status: 'pending', key };
  }
  return answer.state;
};
