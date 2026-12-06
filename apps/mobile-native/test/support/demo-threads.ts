import type { MailClient } from '@relay/client';
import { buildDemoState, createDemoMailClient, type DemoState } from '@relay/client/demo';
import type { Message, ThreadId } from '@relay/shared';

export const NEWSLETTER_SUBJECT = 'Obed v piatok?';
export const LONG_THREAD_SUBJECT = 'Code review: refaktor platobnej brány';

export const REMOTE_IMAGE_HTML =
  '<p>Ahoj, posielame novinky.</p><img src="https://tracker.example/pixel.png" width="1" height="1" alt=""><p><a href="https://a.example/clanok">Čítať</a></p>';

export type MessagePatch = Partial<Omit<Message, 'id' | 'threadId' | 'accountId'>>;

const recordOf = (state: DemoState, subject: string) =>
  [...state.threads.values()].find((record) => record.summary.subject === subject);

export const patchLastMessage = (state: DemoState, subject: string, patch: MessagePatch): void => {
  const record = recordOf(state, subject);
  expect(record).toBeDefined();
  if (record === undefined) {
    return;
  }
  const lastIndex = record.messages.length - 1;
  record.messages = record.messages.map((message, index) =>
    index === lastIndex ? { ...message, ...patch } : message,
  );
};

type DemoOptions = Omit<NonNullable<Parameters<typeof createDemoMailClient>[0]>, 'state'>;

export const demoClientWith = (
  edit: (state: DemoState) => void = () => undefined,
  options: DemoOptions = {},
): MailClient => {
  const state = buildDemoState(new Date());
  edit(state);
  return createDemoMailClient({ ...options, state });
};

export const threadIdOf = async (client: MailClient, subject: string): Promise<ThreadId | null> => {
  const { items } = await client.listThreads({ view: 'inbox', limit: 200 });
  return items.find((thread) => thread.subject === subject)?.id ?? null;
};

export const lastMessageOf = async (
  client: MailClient,
  subject: string,
): Promise<Message | undefined> => {
  const threadId = await threadIdOf(client, subject);
  expect(threadId).not.toBeNull();
  if (threadId === null) {
    return undefined;
  }
  return (await client.getThread(threadId)).messages.at(-1);
};
