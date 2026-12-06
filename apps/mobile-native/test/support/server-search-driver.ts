import { type DemoState, demoIds } from '@relay/client/demo';
import { MessageIdSchema, ThreadIdSchema } from '@relay/shared';
import { screen, within } from '@testing-library/react-native';
import { z } from 'zod';

export const SERVER_TITLE = 'Staršia pošta na serveri';
export const SERVER_PENDING = 'Hľadám na serveri...';
export const SERVER_FAILED = 'Hľadanie na serveri zlyhalo.';
export const LOCAL_FAILED = 'Hľadanie zlyhalo';
export const LOCAL_RETRY = 'Skúsiť znova hľadať v telefóne';
export const SERVER_WAIT = { timeout: 4_000, interval: 50 };

export interface ArchivedThread {
  readonly id: string;
  readonly account: 'efa' | 'fl';
  readonly subject: string;
}

export const addArchivedThread = (state: DemoState, thread: ArchivedThread): void => {
  const [source] = [...state.archive.values()];
  expect(source).toBeDefined();
  if (source === undefined) {
    return;
  }
  const threadId = ThreadIdSchema.parse(thread.id);
  const accountId = demoIds.account(thread.account);
  state.archive.set(thread.id, {
    ...source,
    summary: { ...source.summary, id: threadId, accountId, subject: thread.subject },
    messages: source.messages.map((message, index) => ({
      ...message,
      id: MessageIdSchema.parse(`${thread.id}-${String(index)}`),
      threadId,
      accountId,
      subject: thread.subject,
    })),
  });
};

export const archiveLocalThread = (state: DemoState, subject: string): void => {
  const record = [...state.threads.values()].find(({ summary }) => summary.subject === subject);
  expect(record).toBeDefined();
  if (record === undefined) {
    return;
  }
  state.archive.set(record.summary.id, {
    ...record,
    summary: { ...record.summary },
    messages: [...record.messages],
  });
};

export const markUnread = (state: DemoState, subject: string): void => {
  const record = [...state.threads.values()].find(({ summary }) => summary.subject === subject);
  expect(record).toBeDefined();
  if (record === undefined) {
    return;
  }
  record.summary = { ...record.summary, unread: true };
  record.messages = record.messages.map((message) => ({
    ...message,
    flags: { ...message.flags, seen: false },
  }));
};

export const serverSection = () => screen.queryByTestId('server-results');

const LabelSchema = z.object({ accessibilityLabel: z.string() });

export const serverRowLabels = (): string[] => {
  const section = serverSection();
  if (section === null) {
    return [];
  }
  return within(section)
    .queryAllByTestId('thread-row')
    .map((row) => LabelSchema.parse(row.props).accessibilityLabel);
};

export const rowLabels = (): string[] =>
  screen
    .queryAllByTestId('thread-row')
    .map((row) => LabelSchema.parse(row.props).accessibilityLabel);

export const indexOfRow = (subject: string): number =>
  rowLabels().findIndex((label) => label.includes(subject));
