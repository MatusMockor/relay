import type { ThreadListParams } from '@relay/client';
import type { DemoState, DemoThreadListOptions } from '@relay/client/demo';
import { MessageIdSchema, ThreadIdSchema } from '@relay/shared';
import { fireEvent, screen } from '@testing-library/react-native';
import { z } from 'zod';

export const SEARCH_FIELD = 'Hľadať v pošte';
export const SEARCH_HINT = 'Hľadaj podľa odosielateľa alebo predmetu.';
export const SEARCHING = 'Hľadám...';
export const NOTHING_FOUND = 'Nič sme nenašli';
export const SEARCH_DELAY_MS = 200;

const ListDataSchema = z.object({ data: z.array(z.unknown()) });

export const openSearchTab = async (): Promise<void> => {
  await fireEvent.press(await screen.findByRole('button', { name: 'Hľadať' }));
  await screen.findByLabelText(SEARCH_FIELD);
};

export const typeSearch = async (text: string): Promise<void> => {
  await fireEvent.changeText(screen.getByLabelText(SEARCH_FIELD), text);
};

export const listedThreads = (): number =>
  ListDataSchema.parse(screen.getByTestId('thread-list').props).data.length;

const ListIdsSchema = z.object({ data: z.array(z.object({ id: z.string() })) });

export const distinctListedThreads = (): number =>
  new Set(ListIdsSchema.parse(screen.getByTestId('thread-list').props).data.map(({ id }) => id))
    .size;

export const isLocalSearch = (params: ThreadListParams): boolean =>
  params.everywhere === true && params.q !== undefined;

export interface GatedLists {
  readonly threadList: DemoThreadListOptions;
  readonly calls: readonly ThreadListParams[];
  readonly requested: () => boolean;
  readonly release: () => void;
}

export const gatedLists = (
  held: (params: ThreadListParams) => boolean = () => false,
): GatedLists => {
  const calls: ThreadListParams[] = [];
  const gate = { released: false, requested: false, open: (): void => undefined };
  const opened = new Promise<void>((resolve) => {
    gate.open = resolve;
  });
  return {
    threadList: {
      gate: (params) => {
        calls.push(params);
        if (gate.released || !held(params)) {
          return undefined;
        }
        gate.requested = true;
        return opened;
      },
    },
    calls,
    requested: () => gate.requested,
    release: () => {
      gate.released = true;
      gate.open();
    },
  };
};

export const BULK_SUBJECT = 'Hromadná zásielka';

export const addBulkThreads = (state: DemoState, count: number): void => {
  const [source] = [...state.threads.values()];
  expect(source).toBeDefined();
  if (source === undefined) {
    return;
  }
  const newest = Date.parse(source.summary.lastMessageAt);
  Array.from({ length: count }, (_, index) => index + 1).forEach((number) => {
    const threadId = ThreadIdSchema.parse(`${source.summary.id}-bulk-${number}`);
    const at = new Date(newest - number * 60_000).toISOString();
    state.threads.set(threadId, {
      ...source,
      summary: {
        ...source.summary,
        id: threadId,
        subject: `${BULK_SUBJECT} ${number}`,
        state: 'inbox',
        lastMessageAt: at,
      },
      messages: source.messages.map((message) => ({
        ...message,
        id: MessageIdSchema.parse(`${message.id}-bulk-${number}`),
        threadId,
        subject: `${BULK_SUBJECT} ${number}`,
      })),
    });
  });
};
