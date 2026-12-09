import { DeferredQueue, type MailClient, remindPresets } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import { createToastStore, type OutgoingMail, replySession } from '@relay/client/mobile';
import {
  afterDelivery,
  ClientProvider,
  queryKeys,
  repliedThread,
  useMailActions,
} from '@relay/client/react';
import type { FolderView, SendBody, ThreadAction, ThreadSummary } from '@relay/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, vi } from 'vitest';
import { deliverMail } from './deliver-mail';

export const UNDO_MS = 5_000;
const REPLY_TEXT = 'Pozriem sa na to zajtra';

export interface ReplyWorldOptions {
  readonly now: () => Date;
  readonly intercept?: (action: ThreadAction) => Promise<void>;
  readonly wrap?: (client: MailClient) => MailClient;
}

const opened: MailClient[] = [];

export const closeReplyWorlds = (): void => {
  vi.useRealTimers();
  opened.splice(0).forEach((client) => {
    client.dispose();
  });
};

export const advance = (ms: number): Promise<void> =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

export const replyWorld = ({
  now,
  intercept = () => Promise.resolve(),
  wrap = (client) => client,
}: ReplyWorldOptions) => {
  const sent: SendBody[] = [];
  const base = createDemoMailClient({
    now,
    outbox: (body) => {
      sent.push(body);
      return Promise.resolve();
    },
  });
  opened.push(base);
  const calls: ThreadAction['type'][] = [];
  const client = wrap({
    ...base,
    applyThreadAction: async (threadId, action) => {
      calls.push(action.type);
      await intercept(action);
      return base.applyThreadAction(threadId, action);
    },
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const toasts = createToastStore();
  const queue = new DeferredQueue();
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <ClientProvider client={client}>{children}</ClientProvider>
    </QueryClientProvider>
  );
  const { result } = renderHook(() => useMailActions({ toasts, now, busy: () => false }), {
    wrapper,
  });

  const firstThread = async (
    view: FolderView,
    accept: (thread: ThreadSummary) => boolean,
  ): Promise<ThreadSummary> => {
    const thread = (await base.listThreads({ view })).items.find(accept);
    expect(thread).toBeDefined();
    return thread as ThreadSummary;
  };

  const stored = async (thread: ThreadSummary): Promise<ThreadSummary> =>
    structuredClone((await base.getThread(thread.id)).thread);

  const tomorrowMorning = (): Date => {
    const preset = remindPresets(now()).find(({ label }) => label === 'Zajtra ráno');
    expect(preset).toBeDefined();
    return preset?.date ?? now();
  };

  const undo = (thread: ThreadSummary): void => {
    const card = toasts.toasts().find(({ key, action }) => key === thread.id && action !== null);
    expect(card).toBeDefined();
    act(() => {
      toasts.runAction(card?.id ?? 0);
    });
  };

  const sendReply = async (thread: ThreadSummary): Promise<void> => {
    const detail = await base.getThread(thread.id);
    queryClient.setQueryData(queryKeys.thread(thread.id), detail);
    const session = replySession(detail, await base.listAccounts());
    const mail: OutgoingMail = {
      session: { ...session, content: { ...session.content, body: REPLY_TEXT } },
      thread: { threadId: thread.id, origin: 'mail' },
    };
    const replied = repliedThread(queryClient, client, thread.id);
    vi.useFakeTimers();
    queue.enqueue(UNDO_MS, async () => {
      await afterDelivery(client, queryClient, await deliverMail(client, mail, null), replied);
    });
  };

  return {
    sent,
    types: (): ThreadAction['type'][] => [...calls],
    inboxThread: () => firstThread('inbox', ({ unread }) => !unread),
    remindedThread: () => firstThread('reminders', ({ state }) => state === 'reminder'),
    stored,
    sendReply,
    undo,
    remindTomorrow: (thread: ThreadSummary): void => {
      act(() => {
        result.current.remind(thread, tomorrowMorning());
      });
    },
    returnToInbox: (thread: ThreadSummary): void => {
      act(() => {
        result.current.returnToInbox(thread);
      });
    },
  };
};
