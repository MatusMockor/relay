import { type DemoServerSearchOptions, type DemoState, demoIds } from '@relay/client/demo';
import { MessageIdSchema, type ServerSearchRequest, ThreadIdSchema } from '@relay/shared';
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

export const localRowLabels = (): string[] => {
  const server = new Set(serverRowLabels());
  return rowLabels().filter((label) => !server.has(label));
};

export const indexOfRow = (subject: string): number =>
  rowLabels().findIndex((label) => label.includes(subject));

export interface GatedServer {
  readonly options: DemoServerSearchOptions;
  readonly requests: readonly ServerSearchRequest[];
  readonly answered: () => number;
  readonly holding: () => boolean;
  readonly hold: (matches: (request: ServerSearchRequest) => boolean) => void;
  readonly release: () => void;
}

export const gatedServer = (delayMs = 50): GatedServer => {
  const requests: ServerSearchRequest[] = [];
  const counts = { answered: 0, held: 0 };
  const gate = {
    matches: (_request: ServerSearchRequest): boolean => false,
    opened: Promise.resolve(),
    open: (): void => undefined,
  };
  return {
    options: {
      delayMs,
      status: () => {
        counts.answered += 1;
        return 'ok';
      },
      gate: (request) => {
        requests.push(request);
        if (!gate.matches(request)) {
          return undefined;
        }
        counts.held += 1;
        return gate.opened;
      },
    },
    requests,
    answered: () => counts.answered,
    holding: () => counts.held > 0,
    hold: (matches) => {
      counts.held = 0;
      gate.matches = matches;
      gate.opened = new Promise<void>((resolve) => {
        gate.open = resolve;
      });
    },
    release: () => {
      gate.matches = () => false;
      gate.open();
    },
  };
};
