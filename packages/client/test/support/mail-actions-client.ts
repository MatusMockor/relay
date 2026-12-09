import type { MailClient } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import type { ThreadActionInput } from '@relay/client/react';
import type { ThreadAction, ThreadId } from '@relay/shared';
import { type Mutation, QueryClient } from '@tanstack/react-query';
import { waitFor } from '@testing-library/react';
import { expect } from 'vitest';

type ActionType = ThreadAction['type'];

export interface RecordedAction {
  readonly threadId: ThreadId;
  readonly action: ThreadAction;
}

export interface ActionClientOptions {
  readonly now?: () => Date;
  readonly intercept?: (action: ThreadAction) => Promise<void>;
}

export interface Hold {
  readonly released: Promise<void>;
  readonly release: () => void;
}

const clients: MailClient[] = [];

export const actionClient = ({
  now = () => new Date(),
  intercept = () => Promise.resolve(),
}: ActionClientOptions = {}) => {
  const base = createDemoMailClient({ now });
  clients.push(base);
  const calls: RecordedAction[] = [];
  const client: MailClient = {
    ...base,
    applyThreadAction: async (threadId, action) => {
      calls.push({ threadId, action });
      await intercept(action);
      return base.applyThreadAction(threadId, action);
    },
  };
  return { base, client, calls, types: () => calls.map(({ action }) => action.type) };
};

export const disposeActionClients = (): void => {
  clients.splice(0).forEach((client) => {
    client.dispose();
  });
};

export const failingOn =
  (type: ActionType, message: string) =>
  (action: ThreadAction): Promise<void> =>
    action.type === type ? Promise.reject(new Error(message)) : Promise.resolve();

export const hold = (): Hold => {
  const gate = { open: (): void => undefined };
  const released = new Promise<void>((resolve) => {
    gate.open = resolve;
  });
  return {
    released,
    release: () => {
      gate.open();
    },
  };
};

export const testQueryClient = (): QueryClient =>
  new QueryClient({
    defaultOptions: {
      queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: false, networkMode: 'always' },
      mutations: { networkMode: 'always' },
    },
  });

const typeOf = ({ state }: Mutation): ActionType =>
  (state.variables as ThreadActionInput).action.type;

const submittedTypes = (queryClient: QueryClient): ActionType[] =>
  queryClient.getMutationCache().getAll().map(typeOf);

export const expectFinished = async (
  queryClient: QueryClient,
  types: readonly ActionType[],
): Promise<void> => {
  await waitFor(() => {
    expect(submittedTypes(queryClient)).toEqual(types);
    expect(queryClient.isMutating()).toBe(0);
  });
  expect(submittedTypes(queryClient)).toEqual(types);
};

export const recordMutations = (queryClient: QueryClient): (() => string[]) => {
  const events: { readonly step: string; readonly mutation: Mutation }[] = [];
  queryClient.getMutationCache().subscribe((event) => {
    if (event.type === 'added') {
      events.push({ step: 'submitted', mutation: event.mutation as Mutation });
    }
    if (event.type === 'updated' && ['success', 'error'].includes(event.action.type)) {
      events.push({ step: 'finished', mutation: event.mutation as Mutation });
    }
  });
  return () => events.map(({ step, mutation }) => `${step} ${typeOf(mutation)}`);
};
